import { useEffect, useState } from 'react';
import type { ConnectedClient } from '@swad/shared';

export type ServerPage<T>={items:T[];hasMore:boolean;nextCursor:string|null;counts?:Record<string,number>};
type State<T>={key:string;page:ServerPage<T>|null;loading:boolean;error:string};
export type PageControls={enabled:boolean;number:number;loading:boolean;error:string;hasNext:boolean;hasPrevious:boolean;next:()=>void;previous:()=>void;retry:()=>void};

/** One bounded server page. Filter/scope changes reset the cursor, and stale
 * responses are aborted. Reconcile only after the shared focused view refresh. */
export function useServerPage<T>(client:ConnectedClient,path:string,filters:Record<string,string|number|undefined|null>={},enabled=client.enabled){
 const params=new URLSearchParams();
 for(const [k,v] of Object.entries(filters))if(v!==undefined&&v!==null)params.set(k,String(v));
 if(!params.has('limit'))params.set('limit','25');
 const key=path+'?'+params.toString();
 const [navigation,setNavigation]=useState<{key:string;cursors:(string|null)[]}>({key,cursors:[null]});
 const cursors=navigation.key===key?navigation.cursors:[null];
 const cursor=cursors[cursors.length-1];
 const [version,setVersion]=useState(0);
 const [state,setState]=useState<State<T>>({key:'',page:null,loading:true,error:''});
 const requestKey=key+'&cursor='+encodeURIComponent(cursor??'');
 const refresh=()=>setVersion(v=>v+1);
 useEffect(()=>{if(!enabled)return;return client.subscribeEvents(e=>{if(e==='view_refreshed')refresh();});},[client,enabled]);
 useEffect(()=>{
   if(!enabled)return;
   const controller=new AbortController();
   setState(s=>({key:requestKey,page:s.key===requestKey?s.page:null,loading:true,error:''}));
   const timer=window.setTimeout(()=>{
     client.request<ServerPage<T>>(key+(cursor?'&cursor='+encodeURIComponent(cursor):''),undefined,controller.signal)
       .then(page=>{if(!controller.signal.aborted)setState({key:requestKey,page,loading:false,error:''});})
       .catch(e=>{if(!controller.signal.aborted)setState(s=>({key:requestKey,page:s.key===requestKey?s.page:null,loading:false,error:e instanceof Error?e.message:'Could not load records'}));});
   },120);
   return ()=>{controller.abort();clearTimeout(timer);};
 },[client,key,cursor,enabled,version,requestKey]);
 const page=state.key===requestKey?state.page:null;
 const loading=enabled&&(state.key!==requestKey||state.loading);
 const error=state.key===requestKey?state.error:'';
 const controls:PageControls={enabled,number:cursors.length,loading,error,hasNext:!!page?.nextCursor,hasPrevious:cursors.length>1,
   next:()=>{if(page?.nextCursor)setNavigation({key,cursors:[...cursors,page.nextCursor]});},
   previous:()=>setNavigation({key,cursors:cursors.slice(0,-1).length?cursors.slice(0,-1):[null]}),retry:refresh};
 return {items:page?.items??[],counts:page?.counts??{},controls};
}
