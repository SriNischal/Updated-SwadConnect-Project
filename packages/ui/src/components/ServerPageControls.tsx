import type { PageControls } from '../hooks/useServerPage';
export function ServerPageControls({page,noun='records',count}:{page:PageControls;noun?:string;count:number}){
 if(!page.enabled)return null;
 return <div className="sc-feature-actions" style={{display:'flex',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:'.5rem',padding:'.65rem 0'}}>
   <span className="m" role="status">{page.loading?'Loading '+noun+'…':page.error?'Unable to load '+noun:'Page '+page.number+' · '+count+' '+noun}</span>
   {page.error&&<div role="alert" style={{width:'100%',overflowWrap:'anywhere'}}>{page.error} <button className="btn alt sm" onClick={page.retry}>Retry</button></div>}
   <div className="seg" style={{flexWrap:'wrap',gap:'.35rem'}}><button className="btn alt sm" disabled={page.loading||!page.hasPrevious} onClick={page.previous}>Previous</button><button className="btn alt sm" disabled={page.loading||!page.hasNext} onClick={page.next}>Next page</button></div>
 </div>;
}
