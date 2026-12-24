import {CONNECTED,connected} from '../services/connected';
import type {Review} from '../types';
import {useServerPage,ServerPageControls} from '@swad/ui';
import { useState } from 'react';
import { Badge,Empty,Modal,useToast } from '@swad/ui';
import { usePartner } from '../store/usePartnerStore';
import { PartnerHeading,PartnerSection } from '../components/PartnerUI';
import { PartnerIcon } from '../components/PartnerIcon';
export default function Reviews(){
  const s=usePartner();const toast=useToast();const [replyTo,setReplyTo]=useState<number|null>(null);
  const [text,setText]=useState('');const [error,setError]=useState('');const [filter,setFilter]=useState('all');
  const remote=useServerPage<Review>(connected,"/partner/reviews/page",{restaurant_id:connected.selectedRestaurant,filter});
  const R=s.reviews;const count=(n:number)=>CONNECTED?(remote.counts[String(n)]??0):R.filter(r=>r.r===n).length;
  const total=CONNECTED?(remote.counts.all??0):R.length;
  const avg=total?([1,2,3,4,5].reduce((a,n)=>a+n*count(n),0)/total).toFixed(1):'—';
  const list=CONNECTED?remote.items:R.filter(r=>filter==='all'||(filter==='unreplied'?!r.reply:r.r===Number(filter))).slice().reverse();
  return <>
    <PartnerHeading title="Reviews" description="See customer feedback and reply to reviews."/>
    <section className="card partner-panel partner-review-summary">
      <div className="partner-rating"><span className="partner-rating-star"><PartnerIcon name="star"/></span><strong>{avg}</strong><span className="m">{total} reviews</span></div>
      <div className="partner-rating-bars">{[5,4,3,2,1].map(n=><div key={n}><span>{n} ★</span><progress max={Math.max(1,total)} value={count(n)} aria-label={`${n} star reviews`}/><b>{count(n)}</b></div>)}</div>
    </section>
    <section className="card partner-panel"><PartnerSection title="Customer feedback" actions={<Badge tone="mute">{list.length} reviews</Badge>}/>
      <label className="partner-review-filter"><span className="lab">Filter reviews</span><select value={filter} aria-label="Filter reviews" onChange={e=>setFilter(e.target.value)}><option value="all">All reviews</option><option value="unreplied">Not replied</option>{[5,4,3,2,1].map(n=><option key={n} value={n}>{n} stars</option>)}</select></label>
      {list.length?<div className="partner-review-list">{list.map(r=><article className="partner-review" key={r.oid}><div className="partner-review-top"><div><strong>{r.cust}</strong><p className="m">Order #{r.oid}</p></div><span className="partner-stars" aria-label={`${r.r} out of 5 stars`}>{'★'.repeat(r.r)}{'☆'.repeat(5-r.r)}</span></div><p>{r.t}</p>
        {r.reply?<div className="partner-review-reply"><b>Your reply</b><p>{r.reply}</p></div>:<button className="btn alt sm" onClick={()=>{setReplyTo(r.oid);setText('');setError('');}}>Reply</button>}
      </article>)}</div>:<Empty>{remote.controls.loading?'Loading reviews…':total?'No matching reviews.':'No reviews yet. They appear here after delivery.'}</Empty>}
      <ServerPageControls page={remote.controls} count={list.length} noun="reviews"/>
    </section>
    {replyTo!==null&&<Modal title="Reply to review" onClose={()=>setReplyTo(null)} actions={<button className="btn" onClick={()=>{if(!text.trim()){setError('Write a reply');return;}s.replyReview(replyTo,text.trim());setReplyTo(null);setText('');toast('Reply posted');}}>Post reply</button>}>
      <label className="lab" htmlFor="review-reply">Reply</label><textarea id="review-reply" rows={4} placeholder="Thank the customer or address their concern" value={text} aria-invalid={!!error} aria-describedby={error?'reply-error':undefined} onChange={e=>{setText(e.target.value);setError('');}}/>{error&&<p className="partner-field-error" role="alert" id="reply-error">{error}</p>}
    </Modal>}
  </>;
}
