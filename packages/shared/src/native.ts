import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Geolocation } from '@capacitor/geolocation';

export const isNativeMobile=()=>Capacitor.isNativePlatform();
export function installNativeMobile(){
  if(!isNativeMobile())return;
  document.documentElement.dataset.nativePlatform=Capacitor.getPlatform();
  // Keep system font scaling and the existing in-app display preferences.
  if(Capacitor.getPlatform()==='android'){
    void App.addListener('backButton',({canGoBack})=>{
      if(canGoBack)window.history.back();
      else if(window.location.pathname!=='/')window.location.replace('/');
      else void App.exitApp();
    }).catch(()=>{});
  }
}

type DevicePosition={coords:{latitude:number;longitude:number;accuracy:number}};
type LocationOptions={enableHighAccuracy?:boolean;timeout?:number;maximumAge?:number};
export const canUseDeviceLocation=()=>isNativeMobile()||!!navigator.geolocation&&window.isSecureContext;
function readable(error:unknown){
  const code=(error as {code?:string|number})?.code;
  const message=(error as {message?:string})?.message??'Could not access GPS.';
  return {code:code===1||code==='OS-PLUG-GLOC-0003'||/permission|denied/i.test(message)?1:code===3||/timeout/i.test(message)?3:2,message};
}
export async function currentDevicePosition(options:LocationOptions):Promise<DevicePosition>{
  if(isNativeMobile()){
    try{
      const permission=await Geolocation.requestPermissions({permissions:['location']});
      if(permission.location==='denied'&&permission.coarseLocation==='denied')throw {code:1,message:'Location permission denied.'};
      return await Geolocation.getCurrentPosition(options);
    }catch(error){throw readable(error);}
  }
  if(!canUseDeviceLocation())throw {code:1,message:'Location needs permission and a secure context.'};
  return new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,options));
}
export async function watchDevicePosition(onPosition:(p:DevicePosition)=>void,onError:(e:{code:number;message:string})=>void,options:LocationOptions):Promise<()=>void>{
  if(isNativeMobile()){
    try{
      const permission=await Geolocation.requestPermissions({permissions:['location']});
      if(permission.location==='denied'&&permission.coarseLocation==='denied')throw {code:1,message:'Location permission denied.'};
      const id=await Geolocation.watchPosition(options,(p,error)=>{
        if(p)onPosition(p); else if(error)onError(readable(error));
      });
      return ()=>{void Geolocation.clearWatch({id}).catch(()=>{});};
    }catch(error){onError(readable(error));return ()=>{};}
  }
  if(!canUseDeviceLocation()){onError({code:1,message:'Location unavailable.'});return ()=>{};}
  const id=navigator.geolocation.watchPosition(onPosition,onError,options);
  return ()=>navigator.geolocation.clearWatch(id);
}
