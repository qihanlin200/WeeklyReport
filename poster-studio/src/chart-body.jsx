import React from 'react';
import {DataView} from './data-view';
import {presentTable} from './table-design';
import {Chart} from './parts';
import {spaceNumberedItems} from './numbering';
import {trimReportEnd} from './report-design';
export function ChartBody({html,charts}){
 const holder=document.createElement('div');holder.innerHTML=html;trimReportEnd(holder);spaceNumberedItems(holder);
 function render(node,key){
  if(node.nodeType===3)return node.textContent;
  if(node.nodeType!==1)return null;
  const chartId=node.getAttribute('data-chart-id');
  if(chartId){const chart=charts.find(c=>c.id===chartId);return chart?<div key={key} data-chart-id={chart.id}><Chart chart={chart}/></div>:null}
  const plan=node.matches('table')&&node.rows.length?presentTable(node):null;
  const props={key};
  for(const attr of node.attributes){
   if(attr.name==='class')props.className=attr.value;
   else if(attr.name==='style'){const style={};for(const k of node.style)style[k.replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=node.style.getPropertyValue(k);props.style=style}
   else if(['href','src','alt','data-row','data-list','data-cell-background','data-report-style','colspan','rowspan','start','value'].includes(attr.name))props[{colspan:'colSpan',rowspan:'rowSpan'}[attr.name]||attr.name]=attr.value;
  }
  const tag=node.tagName.toLowerCase();
  if(['br','img','hr'].includes(tag))return React.createElement(tag,props);
  const element=React.createElement(tag,props,...[...node.childNodes].map((n,i)=>render(n,i)));
  return plan?<React.Fragment key={key}><DataView plan={plan}/>{element}</React.Fragment>:element;
 }
 return <>{[...holder.childNodes].map((n,i)=>render(n,i))}{charts.filter(c=>c.placement!=='inline'&&!holder.querySelector('[data-chart-id="'+c.id+'"]')).map(c=><Chart key={c.id} chart={c}/>)}</>;
}
