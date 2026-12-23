/** Role-scoped transport. API is authoritative; no mutation is silently replayed. */
export type ConnectedRole = 'admin'|'partner'|'rider'|'customer';
export type ServerState = Record<string, unknown>;
type Result = {state:ServerState;result:unknown};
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
  constructor(readonly role:ConnectedRole,readonly enabled:boolean,private base='/api/v1') {
    this.tokenKey='swad_connected_'+role;
    this.base=base.replace(/\/$/,'');
  }
  get busy(){return this.pending>0;}
  get apiBase(){return this.base;}
  get signedIn(){return !!sessionStorage.getItem(this.tokenKey);}
  get selectedRestaurant(){return this.selection;}
  setHandlers(apply:(s:ServerState,initial:boolean)=>void,reset:()=>void,report:(message:string,error:boolean)=>void,authChanged:()=>void) {
    this.applying=apply;this.logoutLocal=reset;this.report=report;this.authChanged=authChanged;
  }
  async request<T>(path:string,body?:unknown):Promise<T>{
    const token=sessionStorage.getItem(this.tokenKey);
    const headers:Record<string,string>={Accept:'application/json'};
    if(token)headers.Authorization='Bearer '+token;
    if(body!==undefined)headers['Content-Type']='application/json';
    const r=await fetch(this.base+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});
    const data=await r.json().catch(()=>null);
    if(!r.ok){
      if(r.status===401&&token&&!path.startsWith('/auth/login')&&!path.startsWith('/auth/register'))this.clear();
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
    await this.refresh(true);
  }
  clear(notify=true){
    this.generation++;this.initial=true;this.selection=undefined;sessionStorage.removeItem(this.tokenKey);sessionStorage.removeItem("swad_push_"+this.role);if(this.role==="customer")sessionStorage.removeItem("swad_checkout_retry");
    this.logoutLocal();if(notify)this.authChanged();
  }
  async signOut(){
    try{if(this.signedIn)await this.request('/auth/logout',{});}
    catch{/* Local access is cleared even if server is unreachable. */}
    finally{this.clear();}
  }
  async refresh(force=false){
    if(!this.signedIn||(!force&&(this.busy||this.refreshing)))return;
    const g=this.generation;const selected=this.selection;const revision=this.mutation;this.refreshing=true;
    try{
      const state=await this.request<ServerState>('/'+this.role+'/state'+(selected?'?restaurant_id='+selected:''));
      if(g===this.generation&&this.signedIn&&(!this.busy||force)&&selected===this.selection&&revision===this.mutation)this.apply(state);
    }finally{this.refreshing=false;}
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
      const r=await this.request<Result>('/'+this.role+'/actions/'+action,{args,restaurant_id:selected});
      if(g===this.generation&&this.signedIn){this.apply(r.state);this.report('Saved to SwadConnect',false);}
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
