/** Role-scoped transport. API is authoritative; no mutation is silently replayed. */
export type ConnectedRole = 'admin'|'partner'|'rider'|'customer';
export type ServerState = Record<string, unknown>;
type Result = {state:ServerState|null;result:unknown;restaurantId?:number|null};
export class ConnectedClient {
  private tokenKey:string;
  private selection:number|undefined;
  private generation=0;
  private mutation=0;
  private queue:Promise<unknown>=Promise.resolve();
  private pending=0;
  private refreshing=false;
  private applying:(s:ServerState,initial:boolean)=>void=()=>{};
  private logoutLocal:()=>void=()=>{};
  private report:(message:string,error:boolean)=>void=()=>{};
  private authChanged:()=>void=()=>{};
  private initial=true;
  private view=typeof window!=='undefined'?window.location.pathname:'/';
  private refreshTicket=0;
  private viewContext:(initial:boolean)=>Record<string,string> = ()=>({});
  get viewPath(){return this.view;}
  setView(path:string){if(this.view!==path){this.view=path;this.refreshTicket++;this.refreshing=false;}}
  setViewContext(fn:(initial:boolean)=>Record<string,string>){this.viewContext=fn;}
  private socket:WebSocket|undefined;
  private realtimeRunning=false;
  private live=false;
  private reconnectTimer:number|undefined;
  private reconnectDelay=1000;
  private listeners=new Set<(event:string)=>void>();
  get realtimeConnected(){return this.live;}
  subscribeEvents(listener:(event:string)=>void){this.listeners.add(listener);return ()=>{this.listeners.delete(listener);};}
  private dispatch(event:string){for(const listener of this.listeners)listener(event);}
  startRealtime(){this.realtimeRunning=true;this.openSocket();return ()=>{this.realtimeRunning=false;this.closeSocket();};}
  private closeSocket(){
    if(this.reconnectTimer!==undefined)window.clearTimeout(this.reconnectTimer);
    this.reconnectTimer=undefined;this.live=false;
    const ws=this.socket;this.socket=undefined;if(ws)ws.close();
  }
  private openSocket(){
    if(!this.realtimeRunning||!this.signedIn||this.socket||this.reconnectTimer!==undefined)return;
    if(typeof WebSocket==='undefined')return;
    const token=sessionStorage.getItem(this.tokenKey);
    let url:URL;
    try{url=new URL(this.base+'/events/ws',window.location.href);url.protocol=url.protocol==='https:'?'wss:':'ws:';}
    catch{return;}
    let ws:WebSocket;
    try{ws=new WebSocket(url);}catch{return;}
    this.socket=ws;
    const same=()=>this.socket===ws&&token===sessionStorage.getItem(this.tokenKey);
    ws.onopen=()=>{if(same())ws.send(JSON.stringify({type:'auth',token,role:this.role}));else ws.close();};
    ws.onmessage=(msg)=>{
      if(!same())return;
      try{
        const event=JSON.parse(msg.data).type;
        if(event==='ready'){this.live=true;this.reconnectDelay=1000;this.dispatch('state_changed');}
        else if(event==='fallback'){this.live=false;this.dispatch('state_changed');}
        else if(event==='state_changed'||event==='tracking_changed')this.dispatch(event);
      }catch{/* Ignore invalid frames; periodic refresh remains available. */}
    };
    ws.onclose=()=>{
      if(this.socket!==ws)return;
      this.socket=undefined;this.live=false;
      if(this.realtimeRunning&&this.signedIn){
        const delay=this.reconnectDelay*(.75+Math.random()*.5);
        this.reconnectTimer=window.setTimeout(()=>{this.reconnectTimer=undefined;this.openSocket();},delay);
        this.reconnectDelay=Math.min(30000,this.reconnectDelay*2);
      }
    };
    ws.onerror=()=>ws.close();
  }
  constructor(readonly role:ConnectedRole,readonly enabled:boolean,private base='/api/v1') {
    this.tokenKey='swad_connected_'+role;
    this.base=base.replace(/\/$/,'');
  }
  get busy(){return this.pending>0;}
  get apiBase(){return this.base;}
  /** Backend-owned photo paths follow the configured API origin, including a separate host. */
  mediaSource(src?:string):string|undefined {
    return src?.startsWith('/api/v1/catalogue-images/') || src?.startsWith('/api/v1/food/')
      ? this.base+src.slice('/api/v1'.length) : src;
  }
  get signedIn(){return !!sessionStorage.getItem(this.tokenKey);}
  get selectedRestaurant(){return this.selection;}
  setHandlers(apply:(s:ServerState,initial:boolean)=>void,reset:()=>void,report:(message:string,error:boolean)=>void,authChanged:()=>void) {
    this.applying=apply;this.logoutLocal=reset;this.report=report;this.authChanged=authChanged;
  }
  async request<T>(path:string,body?:unknown,signal?:AbortSignal):Promise<T>{
    const token=sessionStorage.getItem(this.tokenKey);
    const headers:Record<string,string>={Accept:'application/json'};
    if(token)headers.Authorization='Bearer '+token;
    if(body!==undefined)headers['Content-Type']='application/json';
    const r=await fetch(this.base+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',signal});
    const data=await r.json().catch(()=>null);
    if(!r.ok){
      if(r.status===401&&token&&token===sessionStorage.getItem(this.tokenKey)&&!path.startsWith('/auth/login')&&!path.startsWith('/auth/register'))this.clear();
      const detail=data?.detail;
      throw new Error(typeof detail==='string'?detail:Array.isArray(detail)?detail.map((d:{msg:string})=>d.msg).join('; '):'Server request failed ('+r.status+')');
    }
    return data as T;
  }
  private apply(s:ServerState){
    if(typeof s.restaurantId==='number')this.selection=s.restaurantId;
    this.applying(s,this.initial);
    this.initial=false;
  }
  async authenticate(form:{email:string;password:string;name?:string;restaurant_name?:string},register:boolean){
    const data=await this.request<{access_token:string}>('/auth/'+(register?'register':'login'),{...form,role:this.role});
    await this.acceptSession(data.access_token);
  }
  async acceptSession(token:string){
    this.clear(false);
    sessionStorage.setItem(this.tokenKey,token);
    this.authChanged();
    this.openSocket();
    await this.refresh(true);
  }
  clear(notify=true){
    this.closeSocket();this.reconnectDelay=1000;
    this.generation++;this.refreshTicket++;this.refreshing=false;this.initial=true;this.selection=undefined;sessionStorage.removeItem(this.tokenKey);sessionStorage.removeItem("swad_push_"+this.role);if(this.role==="customer")sessionStorage.removeItem("swad_checkout_retry");
    this.logoutLocal();if(notify)this.authChanged();
  }
  async signOut(){
    try{if(this.signedIn)await this.request('/auth/logout',{});}
    catch{/* Local access is cleared even if server is unreachable. */}
    finally{this.clear();}
  }
  async refresh(force=false,useSavedLocation=false){
    if(!this.signedIn||(!force&&(this.busy||this.refreshing)))return;
    const g=this.generation;const selected=this.selection;const revision=this.mutation;
    const path=this.view;const ticket=++this.refreshTicket;this.refreshing=true;
    const params=new URLSearchParams({path,...this.viewContext(this.initial||useSavedLocation)});
    if(selected)params.set('restaurant_id',String(selected));
    try{
      const state=await this.request<ServerState>('/'+this.role+'/view?'+params);
      if(ticket===this.refreshTicket&&g===this.generation&&this.signedIn&&(!this.busy||force)&&selected===this.selection&&revision===this.mutation&&path===this.view){
        this.apply(state);this.dispatch('view_refreshed');
      }
    }finally{if(ticket===this.refreshTicket)this.refreshing=false;}
  }
  async chooseRestaurant(id:number){
    if(this.busy)return;
    const before=this.selection;
    this.selection=id;this.initial=true;
    try{await this.refresh(true);}
    catch(e){this.selection=before;this.report(String(e),true);throw e;}
  }
  command(action:string,args:unknown[]=[]):Promise<unknown>{
    const g=this.generation;const selected=this.selection;
    this.pending++;this.mutation++;this.report('Saving to SwadConnect…',false);
    const execute=async()=>{
      if(g!==this.generation||!this.signedIn)throw new Error('Session changed. Sign in again.');
      const r=await this.request<Result>('/'+this.role+'/actions/'+action,{args,restaurant_id:selected,return_state:false});
      if(g===this.generation&&this.signedIn){
        if(typeof r.restaurantId==='number'&&this.role==='partner')this.selection=r.restaurantId;
        try{await this.refresh(true,action==='addAddress'||action==='selectAddress');this.report('Saved to SwadConnect',false);}
        catch{this.report('Saved to SwadConnect — view refresh pending. Do not submit again.',true);}
        this.dispatch('state_changed');
      }
      return r.result;
    };
    const task=this.queue.then(execute).catch(e=>{if(g===this.generation)this.report(e instanceof Error?e.message:'Request failed',true);throw e;}).finally(()=>{this.pending--;});
    this.queue=task.catch(()=>{});
    return task;
  }
  /** For legacy void store methods. Every failure is shown by the connection banner. */
  send(action:string,...args:unknown[]):void{void this.command(action,args).catch(()=>{});}
  /** The original store has synchronous message-returning controls. */
  submit(action:string,...args:unknown[]):string{this.send(action,...args);return 'Request submitted';}
}
