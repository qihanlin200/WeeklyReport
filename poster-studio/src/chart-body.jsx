import React from 'react';
import {Chart} from './parts';
export function ChartBody({html,charts}){
 const holder=document.createElement('div');holder.innerHTML=html;
 function render(node,key){
  if(node.nodeType===3)return node.textContent;
  if(node.nodeType!==1)return null;
  const chartId=node.getAttribute('data-chart-id');
  if(chartId){const chart=charts.find(c=>c.id===chartId);return chart?<div key={key} data-chart-id={chart.id}><Chart chart={chart}/></div>:null}
  const props={key};
  for(const attr of node.attributes){
   if(attr.name==='class')props.className=attr.value;
   else if(attr.name==='style'){const style={};for(const k of node.style)style[k.replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=node.style.getPropertyValue(k);props.style=style}
   else if(['href','src','alt','data-row','data-cell-background','data-report-style','colspan','rowspan'].includes(attr.name))props[{colspan:'colSpan',rowspan:'rowSpan'}[attr.name]||attr.name]=attr.value;
  }
  const tag=node.tagName.toLowerCase();
  if(['br','img','hr'].includes(tag))return React.createElement(tag,props);
  return React.createElement(tag,props,...[...node.childNodes].map((n,i)=>render(n,i)));
 }
 return <>{[...holder.childNodes].map((n,i)=>render(n,i))}{charts.filter(c=>c.placement!=='inline'&&!holder.querySelector('[data-chart-id="'+c.id+'"]')).map(c=><Chart key={c.id} chart={c}/>)}</>;
}
