/** Installable mobile QA builds from the existing React workspaces. */
import {spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync} from 'node:fs';
import {resolve, dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const apps={customer:['Swad Customer','com.swadconnect.customer'],partner:['Swad Partner','com.swadconnect.partner'],rider:['Swad Rider','com.swadconnect.rider'],admin:['Swad Admin','com.swadconnect.admin']};
const [command,role='all',platformOrMode='android',argMode='preview',argUrl]=process.argv.slice(2);
const allowed=['prepare','android','open'];
if(!allowed.includes(command)||role!=='all'&&!Object.hasOwn(apps,role)){
 console.error('Usage: npm run mobile:android -- [customer|partner|rider|admin|all] [preview|usb|emulator|https] [https API URL]\n       npm run mobile:prepare -- customer ios preview\n       npm run mobile:open -- customer android');process.exit(2);
}
const roles=role==='all'?Object.keys(apps):[role];
const platform=command==='android'?'android':platformOrMode;
const mode=command==='android'?(process.argv[4]||'preview'):argMode;
const url=command==='android'?process.argv[5]:argUrl;
if(!['android','ios'].includes(platform))throw Error('Use android or ios.');
if(!['preview','usb','emulator','https'].includes(mode))throw Error('Unknown mode.');
if(platform==='ios'&&['usb','emulator'].includes(mode))throw Error('Android-only local transport. Use preview or a trusted HTTPS API on iOS.');
if(platform==='ios'&&process.platform!=='darwin'&&command!=='open')throw Error('iOS preparation/build requires macOS and Xcode. See docs/mobile-apps.md.');
let api='/api/v1';
if(mode==='usb')api='http://127.0.0.1:8000/api/v1';
else if(mode==='emulator')api='http://10.0.2.2:8000/api/v1';
else if(mode==='https'){
 const u=new URL(url||process.env.SWAD_MOBILE_API_URL||'');
 if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname.replace(/\/$/,'')!=='/api/v1')throw Error('Supply a trusted HTTPS API URL ending /api/v1, with no credentials.');
 api=u.href.replace(/\/$/,'');
}
const local=mode==='usb'||mode==='emulator';
const npm=process.platform==='win32'?'npm.cmd':'npm';
const run=(cmd,args,cwd,env=process.env)=>{
 console.log('>',cmd,args.join(' '),'('+cwd+')');
 const r=spawnSync(cmd,args,{cwd,env,stdio:'inherit',shell:process.platform==='win32'&&/\.(cmd|bat)$/i.test(cmd)});
 if(r.error)throw r.error;
 if(r.status!==0)throw Error(cmd+' exited '+r.status);
};
function cap(cwd,args){
 const req=createRequire(join(cwd,'package.json'));
 const pkg=req.resolve('@capacitor/cli/package.json');
 run(process.execPath,[join(dirname(pkg),'bin','capacitor'),...args],cwd);
}
function config(cwd,r){
 const [name,id]=apps[r];
 const value={appId:id,appName:name,webDir:'dist',server:{hostname:'localhost',androidScheme:local?'http':'https',iosScheme:'capacitor',cleartext:local},android:{adjustMarginsForEdgeToEdge:'auto',allowMixedContent:false},plugins:{App:{}}};
 writeFileSync(join(cwd,'capacitor.config.json'),JSON.stringify(value,null,2)+'\n');
}
function configureAndroid(cwd){
 const p=join(cwd,'android','app','src','main','AndroidManifest.xml');
 let s=readFileSync(p,'utf8');
 if(!s.includes('android.permission.ACCESS_FINE_LOCATION'))s=s.replace('</manifest>','    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />\n    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />\n</manifest>');
 writeFileSync(p,s);
 // Cleartext is allowed only for the local debug transport and never enabled in main/release manifest.
 const d=join(cwd,'android','app','src','debug');mkdirSync(d,{recursive:true});
 writeFileSync(join(d,'AndroidManifest.xml'),'<manifest xmlns:android="http://schemas.android.com/apk/res/android"><application android:usesCleartextTraffic="'+String(local)+'" /></manifest>\n');
 if(local){
   // Guard against accidentally shipping a release build with HTTP API data.
   const gradle=join(cwd,'android','app','build.gradle');let g=readFileSync(gradle,'utf8');
   if(!g.includes('SWAD_LOCAL_DEBUG_GUARD'))g+='\n// SWAD_LOCAL_DEBUG_GUARD\nif (file("src/debug/AndroidManifest.xml").text.contains(\'usesCleartextTraffic="true"\')) {\n    tasks.configureEach { task ->\n        if (task.name.toLowerCase().contains("release")) { task.doFirst { throw new GradleException("Local HTTP mobile QA build: prepare https or preview before building a release") } }\n    }\n}\n';
   writeFileSync(gradle,g);
 }
}
function configureIOS(cwd){
 const plist=join(cwd,'ios','App','App','Info.plist');
 if(!existsSync(plist))throw Error('iOS Info.plist not found');
 let p=readFileSync(plist,'utf8');
 if(!p.includes('NSLocationWhenInUseUsageDescription'))p=p.replace('</dict>','  <key>NSLocationWhenInUseUsageDescription</key>\n  <string>SwadConnect uses your location when you set a delivery address, confirm a restaurant pin, or choose to share location during a delivery.</string>\n  <key>NSLocationAlwaysAndWhenInUseUsageDescription</key>\n  <string>Location is used for requested delivery functions while SwadConnect is open. Background location is not enabled.</string>\n</dict>');
 writeFileSync(plist,p);
}
for(const r of roles){
 const cwd=join(root,'apps',r);
 if(command==='open'){if(!existsSync(join(cwd,platform)))throw Error('Prepare the native project first.');cap(cwd,['open',platform]);continue;}
 config(cwd,r);
 const env={...process.env,VITE_USE_MOCKS:mode==='preview'?'true':'false',VITE_API_URL:api,...(mode==='preview'?{VITE_GOOGLE_MAPS_API_KEY:''}:{})};
 run(npm,['run','build'],cwd,env);
 if(!existsSync(join(cwd,platform)))cap(cwd,['add',platform,...(platform==='ios'?['--packagemanager','SPM']:[])]);
 if(platform==='android')configureAndroid(cwd);else configureIOS(cwd);
 cap(cwd,['sync',platform]);
 if(command==='android'){
   const gradleDir=join(cwd,'android');const gradle=process.env.SWAD_GRADLE_EXECUTABLE||(process.platform==='win32'?join(gradleDir,'gradlew.bat'):join(gradleDir,'gradlew'));
   run(gradle,['assembleDebug','--console=plain'],gradleDir);
   const apk=join(gradleDir,'app','build','outputs','apk','debug','app-debug.apk');
   if(!existsSync(apk))throw Error('APK missing: '+apk);
   const out=join(root,'mobile-output',mode);mkdirSync(out,{recursive:true});copyFileSync(apk,join(out,'SwadConnect-'+r+'-'+mode+'-debug.apk'));
   console.log('APK ready:',join(out,'SwadConnect-'+r+'-'+mode+'-debug.apk'));
 }
}
