import type { ReactNode } from 'react';
import { ResponsiveTable } from '@swad/ui';

/** Keep one set of rows and actions. Let their container decide between a table
 * and labelled record cards; smaller panels can reflow even on desktop. */
export function Table({head,children,compact=false}:{head:string[];children:ReactNode;compact?:boolean}) {
  return <div className={`admin-table${compact?' admin-table--compact':''}`}><ResponsiveTable head={head.map(label=>label||'Actions')} children={children}/></div>;
}
