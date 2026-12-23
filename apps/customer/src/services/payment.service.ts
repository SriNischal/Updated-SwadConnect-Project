import { connected } from './connected';
import type { PaymentRecord } from '@swad/ui';
type GatewayResponse={razorpay_order_id:string;razorpay_payment_id:string;razorpay_signature:string};
type CheckoutOptions={key:string;amount:number;currency:string;order_id:string;name:string;description:string;handler:(r:GatewayResponse)=>void;modal:{ondismiss:()=>void}};
type CheckoutInstance={open:()=>void;on:(event:string,callback:()=>void)=>void};
type PaymentWindow=Window&{Razorpay?:new(o:CheckoutOptions)=>CheckoutInstance};
let loader:Promise<NonNullable<PaymentWindow['Razorpay']>>|undefined;
function loadCheckout(){
 const w=window as PaymentWindow;
 if(w.Razorpay)return Promise.resolve(w.Razorpay);
 if(!loader)loader=new Promise((resolve,reject)=>{
  const tag=document.createElement('script');tag.async=true;tag.src='https://checkout.razorpay.com/v1/checkout.js';
  const fail=()=>{clearTimeout(timer);tag.remove();loader=undefined;reject(new Error('Secure payment checkout could not load.'));};
  const timer=window.setTimeout(fail,15000);
  tag.onload=()=>{clearTimeout(timer);if(w.Razorpay)resolve(w.Razorpay);else fail();};tag.onerror=fail;document.head.append(tag);
 });
 return loader;
}
export async function payOnline(checkout:Record<string,unknown>):Promise<number>{
 // Load gateway UI first, so failed loading doesn't create a new provider order.
 const Razorpay=await loadCheckout();
 const p=await connected.request<PaymentRecord&{keyId:string}>('/customer/payments/intents',checkout);
 if(p.orderId&&p.status==='completed')return p.orderId;
 if(!p.gatewayOrderId||p.status!=='pending')throw new Error('Payment requires review. Check online payment history before trying again.');
 // Recover a captured payment even if a previous browser callback was lost.
 const existing=await connected.request<PaymentRecord>('/customer/payments/'+p.id+'/reconcile',{});
 if(existing.orderId&&existing.status==='completed')return existing.orderId;
 if(existing.status!=='pending')throw new Error('Payment requires review. Check payment history before paying again.');
 return new Promise<number>((resolve,reject)=>{
  let verifying=false,settled=false;
  const settleError=(message:string)=>{if(!settled){settled=true;reject(new Error(message));}};
  const instance=new Razorpay({key:p.keyId,amount:p.amount,currency:p.currency,order_id:p.gatewayOrderId!,name:'SwadConnect',description:'Food order',
   handler:r=>{if(settled||verifying)return;verifying=true;void connected.request<PaymentRecord>('/customer/payments/'+p.id+'/verify',r).then(result=>{if(result.status==='completed'&&result.orderId){settled=true;resolve(result.orderId);}else settleError('Payment captured but order requires review. Do not pay again.');}).catch(()=>settleError('Payment not yet confirmed. Check payment history before paying again.'));},
   modal:{ondismiss:()=>{if(!verifying)settleError('Checkout closed. Check payment history if money was debited.');}}});
  instance.open();
 });
}
