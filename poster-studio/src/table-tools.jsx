import React,{useEffect,useRef,useState} from 'react';
import {views} from './table-insights';
import {reportPalettes} from './report-design';
import Quill from 'quill';
const Parchment=Quill.import('parchment');
// Quill represents left as the absence of an align class. Keep explicit source intent for automatic table layout.
Quill.register(new Parchment.Attributor('sourceAlign','data-source-align',{scope:Parchment.Scope.BLOCK,whitelist:['true']}),true);
Quill.register(new Parchment.Attributor('weeklyView','data-weekly-view',{
 scope:Parchment.Scope.BLOCK,whitelist:Object.keys(reportPalettes).flatMap(p=>Object.keys(views).map(v=>p+'-'+v))
}),true);
for(const name of ['width','height']){
 const attribute=new Parchment.StyleAttributor('cell-'+name,name,{scope:Parchment.Scope.BLOCK});
 Quill.register(attribute,true);
}
class CellBackground extends Parchment.Attributor{
 add(node,value){
  if(typeof value!=='string'||!/^#[0-9a-f]{6}$/i.test(value))return false;
  if(!super.add(node,value))return false;
  node.style.backgroundColor=value;return true;
 }
 remove(node){super.remove(node);node.style.removeProperty('background-color')}
}
Quill.register(new CellBackground('cell-background','data-cell-background',{scope:Parchment.Scope.BLOCK}),true);
export function syncTables(q){
 for(const table of q.root.querySelectorAll('table')){
  const cells=[...(table.rows[0]?.cells||[])];
  const widths=cells.map(c=>parseFloat(c.style.width));
  if(widths.length&&widths.every(Number.isFinite))table.style.width=widths.reduce((a,b)=>a+b,0)+'px';
 }
}
export function TableTools({q}){
 const [target,setTarget]=useState(null),[menu,setMenu]=useState(null),[grip,setGrip]=useState(null),[edges,setEdges]=useState([]);
 const [width,W]=useState(''),[height,H]=useState(''),[scope,S]=useState('cell'),[color,C]=useState('#e2f0ed');
 const root=useRef(),drag=useRef(),selected=useRef();
 function refresh(){
  const cell=selected.current;
  if(!cell?.isConnected){setGrip(null);setEdges([]);return}
  const table=cell.closest('table'),rect=table.getBoundingClientRect(),wrap=root.current.parentElement.getBoundingClientRect();
  const view=q.root.getBoundingClientRect(),top=Math.max(rect.top,view.top),bottom=Math.min(rect.bottom,view.bottom),left=Math.max(rect.left,view.left),right=Math.min(rect.right,view.right);
  const lines=[];
  if(bottom>top&&right>left){
   [...table.rows[0].cells].slice(0,-1).forEach((c,i)=>{const x=c.getBoundingClientRect().right;if(x>left&&x<right)lines.push({kind:'column',index:i,left:x-wrap.left-4,top:top-wrap.top,width:8,height:bottom-top})});
   [...table.rows].slice(0,-1).forEach((r,i)=>{const y=r.getBoundingClientRect().bottom;if(y>top&&y<bottom)lines.push({kind:'row',index:i,left:left-wrap.left,top:y-wrap.top-4,width:right-left,height:8})});
  }
  setEdges(lines);
  setGrip({left:rect.right-wrap.left-7,top:rect.bottom-wrap.top-7});
 }
 useEffect(()=>{
  if(!q)return;
  function pick(e){
   const cell=e.target.closest('td,th');if(cell?.closest('.ps-word-table'))return;
   if(!cell)return;
   selected.current=cell;setTarget(cell);refresh();
  }
  function context(e){
   const cell=e.target.closest('td,th');if(cell?.closest('.ps-word-table'))return;if(!cell)return;
   e.preventDefault();e.stopPropagation();pick(e);
   const blot=Quill.find(cell);q.setSelection(q.getIndex(blot),0,'silent');
   const wrap=root.current.parentElement.getBoundingClientRect();
   setMenu({left:Math.max(0,Math.min(e.clientX-wrap.left,wrap.width-245)),top:e.clientY-wrap.top});
   C(cell.getAttribute('data-cell-background')||'#e2f0ed');
   W(Math.round(cell.getBoundingClientRect().width));H(Math.round(cell.parentElement.getBoundingClientRect().height));
  }
  function dismiss(e){if(!root.current.contains(e.target))setMenu(null)}
  const observer=new ResizeObserver(refresh);observer.observe(q.root);
  const changed=()=>{syncTables(q);refresh()};
  q.root.addEventListener('pointerdown',pick);
  q.root.addEventListener('contextmenu',context,true);
  q.root.addEventListener('scroll',refresh);
  q.on('text-change',changed);
  document.addEventListener('pointerdown',dismiss,true);
  return()=>{observer.disconnect();q.root.removeEventListener('pointerdown',pick);q.root.removeEventListener('contextmenu',context,true);q.root.removeEventListener('scroll',refresh);q.off('text-change',changed);document.removeEventListener('pointerdown',dismiss,true)};
 },[q]);
 function formatCell(cell,name,value){
  const blot=Quill.find(cell);if(blot)q.formatLine(q.getIndex(blot),1,'cell-'+name,Math.round(value)+'px','user');
 }
 function action(name){
  if(!target?.isConnected)return;
  q.setSelection(q.getIndex(Quill.find(target)),0,'silent');
  q.getModule('table')[name]();syncTables(q);setMenu(null);refresh();
 }
 function background(value){
  if(!target?.isConnected)return;
  C(value||'#e2f0ed');
  const table=target.closest('table');
  const cells=scope==='table'?[...table.querySelectorAll('td,th')]:scope==='row'?[...target.parentElement.cells]:scope==='column'?[...table.rows].map(r=>r.cells[target.cellIndex]).filter(Boolean):[target];
  q.history.cutoff();
  for(const cell of cells){
   const blot=Quill.find(cell);
   if(blot)q.formatLine(q.getIndex(blot),1,'cell-background',value,'user');
  }
  q.history.cutoff();
 }
 function dimensions(){
  if(!target?.isConnected)return;
  if(!Number.isFinite(+width)||+width<24||+width>2000||!Number.isFinite(+height)||+height<20||+height>2000)return;
  const table=target.closest('table'),column=target.cellIndex;
  q.history.cutoff();
  for(const row of table.rows)if(row.cells[column])formatCell(row.cells[column],'width',+width);
  for(const cell of target.parentElement.cells)formatCell(cell,'height',+height);
  syncTables(q);q.history.cutoff();setMenu(null);refresh();
 }
 function edgeStart(e,edge){
  e.preventDefault();e.stopPropagation();setMenu(null);
  const table=selected.current?.closest('table');if(!table)return;
  drag.current={kind:edge.kind,index:edge.index,x:e.clientX,y:e.clientY,table,
   rows:[...table.rows].map(row=>[...row.cells].map(cell=>({cell,w:cell.getBoundingClientRect().width,h:cell.getBoundingClientRect().height})))};
  q.history.cutoff();e.currentTarget.setPointerCapture(e.pointerId);
 }
 function edgeMove(e){
  const d=drag.current;if(!d?.kind)return;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  if(d.kind==='column'){
   const widths=d.rows[0].map(c=>c.w),i=d.index;
   const change=clamp(e.clientX-d.x,24-widths[i],widths[i+1]-24);
   widths[i]+=change;widths[i+1]-=change;
   for(const row of d.rows)row.forEach(({cell},c)=>formatCell(cell,'width',widths[c]));
  }else{
   const row=d.rows[d.index],height=clamp(row[0].h+e.clientY-d.y,20,2000);
   for(const {cell} of row)formatCell(cell,'height',height);
  }
  syncTables(q);refresh();
 }
 function edgeEnd(e){edgeMove(e);drag.current=null;q.history.cutoff();refresh()}
 function start(e){
  if(!selected.current?.isConnected)return;
  e.preventDefault();e.stopPropagation();setMenu(null);
  const table=selected.current.closest('table'),rect=table.getBoundingClientRect();
  drag.current={table,x:e.clientX,y:e.clientY,w:rect.width,h:rect.height,
   rows:[...table.rows].map(row=>[...row.cells].map(cell=>({cell,w:cell.getBoundingClientRect().width,h:cell.getBoundingClientRect().height})))};
  e.currentTarget.setPointerCapture(e.pointerId);
 }
 function end(e){
  const d=drag.current;if(!d)return;drag.current=null;
  const sx=Math.max(d.rows[0].length*24,d.w+e.clientX-d.x)/d.w,sy=Math.max(d.rows.length*20,d.h+e.clientY-d.y)/d.h;
  q.history.cutoff();
  for(const row of d.rows)for(const {cell,w,h} of row){formatCell(cell,'width',Math.min(2000,w*sx));formatCell(cell,'height',Math.min(2000,h*sy))}
  syncTables(q);q.history.cutoff();refresh();
 }
 return <div ref={root} className="ps-table-tools">
 {edges.map(edge=><span key={edge.kind+edge.index} role="separator" aria-label={(edge.kind==='column'?'列':'行')+'分隔线 '+(edge.index+1)} aria-orientation={edge.kind==='column'?'vertical':'horizontal'} className={'ps-table-edge ps-table-edge-'+edge.kind} style={{left:edge.left,top:edge.top,width:edge.width,height:edge.height}} onPointerDown={e=>edgeStart(e,edge)} onPointerMove={edgeMove} onPointerUp={edgeEnd} onPointerCancel={()=>{drag.current=null;q.history.cutoff();refresh()}}/>)}
 {grip&&<span role="button" tabIndex={0} aria-label="缩放表格" className="ps-table-grip" style={grip} onPointerDown={start} onPointerMove={e=>{
  const d=drag.current;if(!d)return;
  d.table.style.width=Math.max(d.rows[0].length*24,d.w+e.clientX-d.x)+'px';
  refresh();
 }} onPointerUp={end} onPointerCancel={()=>{drag.current=null;syncTables(q);refresh()}}/>}
 {menu&&<div className="ps-table-context" style={menu} role="menu" onContextMenu={e=>e.preventDefault()}>
 {Object.entries({insertRowBelow:'在下方插入一行',insertColumnRight:'在右侧插入一列',deleteRow:'删除当前行',deleteColumn:'删除当前列',deleteTable:'删除表格'}).map(([a,n])=><button type="button" role="menuitem" key={a} onMouseDown={e=>e.preventDefault()} onClick={()=>action(a)}>{n}</button>)}
 <div className="ps-cell-background">
 <label>背景色范围<select aria-label="背景色范围" value={scope} onChange={e=>S(e.target.value)}><option value="cell">当前单元格</option><option value="row">当前行</option><option value="column">当前列</option><option value="table">整张表格</option></select></label>
 <div className="ps-cell-palette">{['#ffffff','#e2f0ed','#deebf7','#fff2cc','#fce4d6','#e4dfec','#d9e1f2','#d9e2d0'].map(c=><button type="button" key={c} aria-label={'背景色 '+c} title={c} style={{backgroundColor:c}} onClick={()=>background(c)}/>)}</div>
 <div className="ps-row"><label>自定义颜色<input aria-label="自定义背景色" type="color" value={color} onChange={e=>background(e.target.value)}/></label><button type="button" onClick={()=>background(false)}>清除背景色</button></div>
 </div>
 <div className="ps-cell-size" onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();dimensions()}}}><label>列宽<input aria-label="列宽" type="number" min="24" max="2000" value={width} onChange={e=>W(e.target.value)}/></label><label>行高<input aria-label="行高" type="number" min="20" max="2000" value={height} onChange={e=>H(e.target.value)}/></label></div>
 </div>}
 </div>
}
