import type { PreviewField } from './FeatureCenter';
export const choice=(key:string,label:string,options:string[],initial?:string):PreviewField=>({key,label,type:'select',options,initial,required:true});
export const textField=(key:string,label:string,placeholder?:string):PreviewField=>({key,label,placeholder,required:true});
export const numberField=(key:string,label:string,min:number,max:number,initial?:string,step=1):PreviewField=>({key,label,type:'number',min,max,initial,step,required:true});
export const dateField=(key:string,label:string,min?:string):PreviewField=>({key,label,type:'date',min,required:true});
export const timeField=(key:string,label:string,initial?:string):PreviewField=>({key,label,type:'time',initial,required:true});
export const checkField=(key:string,label:string,initial=false):PreviewField=>({key,label,type:'checkbox',initial:String(initial)});
export const noteField=(key:string,label:string,placeholder?:string):PreviewField=>({key,label,type:'textarea',placeholder});
export function localToday(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
