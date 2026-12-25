import { useEffect,useRef,useState } from 'react';
import { canUseDeviceLocation,watchDevicePosition,type ConnectedClient } from '@swad/shared';

export type Point={lat:number;lng:number};
type Tracking={orderId:number;status:string;stage:string;location:(Point&{accuracy:number;recordedAt:number})|null;pickup:Point|null;dropoff:Point|null;routeEnabled?:boolean};
type RouteData={distanceMeters:number|null;duration:string|null;polyline:string|null};
type MapsApi={importLibrary:(name:string)=>Promise<unknown>};
type MapsWindow=Window&{google?:{maps?:MapsApi};swadSharedMapsReady?:()=>void};
let mapsLoading:Promise<MapsApi>|undefined;
export function loadGoogleMaps(key?:string):Promise<MapsApi>{
 const w=window as MapsWindow;if(w.google?.maps?.importLibrary)return Promise.resolve(w.google.maps);
 if(!key)return Promise.reject(new Error('Google Maps browser key not configured'));
 if(mapsLoading)return mapsLoading;
 mapsLoading=new Promise((resolve,reject)=>{const script=document.createElement('script');
  const fail=()=>{clearTimeout(timer);delete w.swadSharedMapsReady;script.remove();mapsLoading=undefined;reject(new Error('Google Maps is unavailable. Check browser key configuration.'));};
  const timer=window.setTimeout(fail,15000);
  w.swadSharedMapsReady=()=>{clearTimeout(timer);delete w.swadSharedMapsReady;if(w.google?.maps?.importLibrary)resolve(w.google.maps);else fail();};
  script.async=true;script.src='https://maps.googleapis.com/maps/api/js?'+new URLSearchParams({key,v:'weekly',loading:'async',region:'IN',language:'en',callback:'swadSharedMapsReady'});script.onerror=fail;document.head.append(script);
 });
 return mapsLoading;
}
type MapInstance={fitBounds:(bounds:unknown)=>void;setCenter:(p:Point)=>void;setZoom:(z:number)=>void};
type Marker={setMap:(map:MapInstance|null)=>void};
type Polyline={setMap:(map:MapInstance|null)=>void};
type MapsNamespace={
 Map:new(el:HTMLElement,options:Record<string,unknown>)=>MapInstance;
 LatLngBounds:new()=>{extend:(p:Point)=>void};
 Marker:new(options:Record<string,unknown>)=>Marker;
 Polyline:new(options:Record<string,unknown>)=>Polyline;
};
type Geometry={encoding:{decodePath:(value:string)=>unknown}};

function GoogleMap({browserKey,tracking,route}:{browserKey:string;tracking:Tracking;route:RouteData|null}){
 const root=useRef<HTMLDivElement>(null);
 const [error,setError]=useState('');
 const map=useRef<MapInstance|null>(null);
 useEffect(()=>{let disposed=false;const markers:Marker[]=[];let polyline:Polyline|null=null;
  const data=tracking;const points=[{point:data.pickup,title:'Restaurant'},{point:data.dropoff,title:'Delivery address'},{point:data.location,title:'Delivery rider'}].filter(x=>x.point) as {point:Point;title:string}[];
  if(!points.length)return;
  void(async()=>{try{
    const api=await loadGoogleMaps(browserKey);await api.importLibrary('maps');await api.importLibrary('marker');
    if(disposed||!root.current)return;
    const ns=(window as unknown as {google:{maps:MapsNamespace}}).google.maps;
    if(!map.current)map.current=new ns.Map(root.current,{center:points[0].point,zoom:13,streetViewControl:false,mapTypeControl:false,fullscreenControl:true});
    const box=new ns.LatLngBounds();
    for(const p of points){markers.push(new ns.Marker({map:map.current,position:p.point,title:p.title,label:p.title==='Delivery rider'?'R':p.title==='Restaurant'?'K':'D'}));box.extend(p.point);}
    if(points.length>1)map.current.fitBounds(box);else{map.current.setCenter(points[0].point);map.current.setZoom(14);}
    if(route?.polyline){const geometry=await api.importLibrary('geometry') as Geometry;if(!disposed&&map.current)polyline=new ns.Polyline({map:map.current,path:geometry.encoding.decodePath(route.polyline),strokeColor:'#c74a20',strokeOpacity:.9,strokeWeight:4});}
    setError('');
  }catch(e){if(!disposed)setError(e instanceof Error?e.message:'Map unavailable');}})();
  return()=>{disposed=true;markers.forEach(m=>m.setMap(null));polyline?.setMap(null);};
 },[browserKey,tracking.pickup?.lat,tracking.pickup?.lng,tracking.dropoff?.lat,tracking.dropoff?.lng,tracking.location?.lat,tracking.location?.lng,route?.polyline]); 
 return <><div ref={root} style={{width:'100%',minHeight:'15rem',height:'clamp(15rem,42vw,26rem)',borderRadius:'var(--radius)',overflow:'hidden',background:'var(--panel2)'}} aria-label="Map of kitchen, delivery address and shared rider location"/>{error&&<p role="alert" className="sc-feature-error">{error}</p>}</>;
}
export function LiveOrderTracking({client,orderId,browserKey}:{client:ConnectedClient;orderId:number;browserKey?:string}){
 const [data,setData]=useState<Tracking|null>(null);const [route,setRoute]=useState<RouteData|null>(null);const [error,setError]=useState('');const [routeError,setRouteError]=useState('');const lastRoute=useRef(0);
 useEffect(()=>{if(!client.enabled)return;let active=true,running=false;setData(null);setRoute(null);lastRoute.current=0;
  const tick=async()=>{if(running||!active)return;running=true;try{
   const t=await client.request<Tracking>('/tracking/'+orderId);if(!active)return;setData(t);setError('');
   if(!t.location){setRoute(null);setRouteError('');}
   else if(t.routeEnabled&&Date.now()-lastRoute.current>45000){lastRoute.current=Date.now();try{const r=await client.request<RouteData>('/tracking/'+orderId+'/route');if(active){setRoute(r);setRouteError('');}}catch(e){if(active){setRoute(null);setRouteError(e instanceof Error?e.message:'Route unavailable');}}}
  }catch(e){if(active){setData(null);setRoute(null);setError(e instanceof Error?e.message:'Tracking unavailable');}}finally{running=false;}};
  void tick();let lastTick=Date.now();
  const stop=client.subscribeEvents(event=>{if(event==='tracking_changed'||event==='state_changed'){lastTick=Date.now();void tick();}});
  const timer=window.setInterval(()=>{if(Date.now()-lastTick>=(client.role==='customer'&&client.realtimeConnected?15000:5000)){lastTick=Date.now();void tick();}},1000);
  return()=>{active=false;clearInterval(timer);stop();};
 },[client,orderId]);
 const closed=data&&['cancelled','rejected','delivered'].includes(data.status);
 return <section className="sc-feature-panel"><div className="head"><h2>Live delivery tracking</h2><span className="tag">{data?.location?'GPS shared':closed?'Delivery closed':'Waiting for location'}</span></div>
 {data?.location?<p className="m">Last location: {new Date(data.location.recordedAt).toLocaleTimeString()} · accuracy ±{Math.round(data.location.accuracy)} m</p>:<p className="m">{closed?'Location sharing has ended.':'The rider can choose to share GPS during an active delivery. No simulated position is shown.'}</p>}
 {browserKey&&data&&!closed&&(data.pickup||data.dropoff||data.location)?<GoogleMap browserKey={browserKey} tracking={data} route={route}/>:data&&!closed?<p className="m">{browserKey?'Waiting for mapped coordinates.':'Google Maps browser key not configured; order status and GPS freshness still work.'}</p>:null}
 {route&&<p><b>{route.distanceMeters!=null?(route.distanceMeters/1000).toFixed(1)+' km ':''}</b>{route.duration?' · about '+Math.ceil(Number(route.duration.replace('s',''))/60)+' min by road':''}</p>}
 {routeError&&<p className="m">{routeError}</p>}{error&&<p role="alert" className="sc-feature-error">{error}</p>}</section>;
}
export function RiderLocationShare({client,orderId,destination}:{client:ConnectedClient;orderId:number;destination:string}){
 const [sharing,setSharing]=useState(false);const [status,setStatus]=useState('');const [last,setLast]=useState<number|null>(null);
 const inFlight=useRef<Promise<unknown>|null>(null);
 useEffect(()=>{
  if(!sharing||!client.enabled)return;
  if(!canUseDeviceLocation()){setStatus('Location sharing requires HTTPS or localhost and GPS permission.');setSharing(false);return;}
  let active=true;let sent=0;
  let stopWatch:(()=>void)|undefined;
  void watchDevicePosition(p=>{
   if(!active||document.hidden||inFlight.current||Date.now()-sent<5000)return;
   sent=Date.now();const request=client.request<{accepted:boolean;recordedAt?:number}>('/rider/location',{order_id:orderId,lat:p.coords.latitude,lng:p.coords.longitude,accuracy:p.coords.accuracy});
   inFlight.current=request;void request.then(result=>{if(active&&result.accepted){setLast(result.recordedAt??Date.now());setStatus('Sharing location with the customer and operations.');}}).catch(e=>{if(active)setStatus(e instanceof Error?e.message:'Location update failed');}).finally(()=>{if(inFlight.current===request)inFlight.current=null;});
  },e=>{if(active){setStatus(e.code===1?'Location permission was denied.':'GPS unavailable; retry when you have a position.');if(e.code===1)setSharing(false);}}, {enableHighAccuracy:true,timeout:15000,maximumAge:5000}).then(stop=>{if(active)stopWatch=stop;else stop();});
  return()=>{active=false;stopWatch?.();void Promise.resolve(inFlight.current).catch(()=>{}).then(()=>client.request('/rider/location/'+orderId+'/stop',{})).catch(()=>{});};
 },[sharing,client,orderId]);
 return <section className="sc-feature-panel" style={{marginBottom:'var(--space)'}}><div className="head"><h2>Location sharing</h2><span className="tag">{sharing?'On':'Off'}</span></div><p className="m">Share your location only while completing this delivery. Keep the app open; background tracking is not guaranteed. Stop sharing whenever needed.</p><div className="sc-feature-actions"><button className="btn alt" onClick={()=>{setSharing(v=>!v);setStatus(sharing?'Location sharing stopped.':'Requesting location permission…');}}>{sharing?'Stop sharing':'Share live location'}</button>{destination&&<a className="btn alt" href={'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(destination)} target="_blank" rel="noreferrer">Open navigation</a>}</div>{status&&<p role="status">{status}</p>}{sharing&&last&&<small>Last sent at {new Date(last).toLocaleTimeString()}</small>}</section>;
}
