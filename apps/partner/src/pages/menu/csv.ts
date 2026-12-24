import type { Dish } from '../../types';

/** Read quoted CSV values, including commas and line breaks inside fields. */
function readRows(text:string):string[][] {
  const rows:string[][]=[];
  let row:string[]=[], field='', quoted=false;
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(ch==='"'){
      if(quoted&&text[i+1]==='"'){field+='"';i++;}
      else quoted=!quoted;
    }else if(!quoted&&ch===','){row.push(field.trim());field='';}
    else if(!quoted&&(ch==='\n'||ch==='\r')){
      if(ch==='\r'&&text[i+1]==='\n')i++;
      row.push(field.trim());if(row.some(Boolean))rows.push(row);row=[];field='';
    }else field+=ch;
  }
  if(quoted)throw new Error('CSV contains an unfinished quoted field.');
  row.push(field.trim());if(row.some(Boolean))rows.push(row);
  return rows;
}

/** Original five columns remain supported. Optional image_url supplies a merchant image. */
export function parseMenuCsv(text: string): Omit<Dish, 'id'>[] {
  const rows=readRows(text.replace(/^\uFEFF/,''));
  if(!rows.length)return [];
  const [header,...data]=rows;
  const normalized=header.map(x=>x.toLowerCase().trim().replace(/[ -]+/g,'_'));
  function col(names:string[],fallback:number){const i=normalized.findIndex(x=>names.includes(x));return i<0?fallback:i;}
  const name=col(['name','dish_name','dish','item_name'],0);
  const price=col(['price','amount'],1);
  const prep=col(['prep','prep_time','prep_minutes'],2);
  const section=col(['section','category'],3);
  const veg=col(['veg','vegetarian','is_veg','diet'],4);
  const image=col(['image_url','photo_url','img','image','photo','img_url'], -1);
  const description=col(['description','desc'], -1);
  const protein=col(['protein','protein_g'], -1);
  return data.filter(c=>c[name]).map(c=>({
    n:c[name],price:+c[price]||0,prep:+c[prep]||15,sec:c[section]||'',
    veg:/^(y|yes|veg|vegetarian|true)$/i.test(c[veg]||''),best:false,on:true,
    ...(image>=0&&c[image]?{img:c[image]}:{}),
    ...(description>=0&&c[description]?{desc:c[description]}:{}),
    ...(protein>=0&&c[protein]?{protein:Number(c[protein])}:{}),
  }));
}
