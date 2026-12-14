import {spaceNumberedItems} from './numbering';
import {riskBadges} from './risk-badges';
import {Polish} from './polish';
import {reportValues,applyReportStyle,removeReportStyle} from './report-design';
import {snapshotPolish} from './polish-client';
import {SnakeTimeline} from './timeline';
import {Hotspots} from './hotspots';
import {newsCardHTML} from './news-card';
import {TableTools,syncTables} from './table-tools';
import React,{useEffect,useRef,useState} from 'react';
import Quill from 'quill';
import icons from 'quill/ui/icons';
const fontFormat=Quill.import('attributors/style/font');
fontFormat.whitelist=['sans-serif','serif','monospace','PosterSerif'];
const sizeFormat=Quill.import('attributors/style/size');
sizeFormat.whitelist=['12px','14px','16px','18px','20px','24px','28px','32px'];
Quill.register(fontFormat,true);
Quill.register(sizeFormat,true);
const Parchment=Quill.import('parchment');
class ReportStyle extends Parchment.Attributor{add(node,value){if(!super.add(node,value))return false;return applyReportStyle(node,value)}remove(node){super.remove(node);removeReportStyle(node)}}
Quill.register(new ReportStyle('reportStyle','data-report-style',{scope:Parchment.Scope.BLOCK,whitelist:reportValues}),true);

const BlockEmbed=Quill.import('blots/block/embed');
class ChartAnchor extends BlockEmbed{
 static blotName='project-chart';
 static tagName='div';
 static className='ps-chart-anchor';
 static create(value){const node=super.create();node.setAttribute('data-chart-id',value);node.textContent='▤ 项目图表 · 在预览中查看，点击跳转到编辑';return node}
 static value(node){return node.getAttribute('data-chart-id')}
}
Quill.register(ChartAnchor);
class WordTable extends BlockEmbed{
 static blotName='word-table';static tagName='div';static className='ps-word-table';
 static create(value){const node=super.create();node.innerHTML=clean(value);return node}
 static value(node){return clean(node.innerHTML)}
}
Quill.register(WordTable);
class NewsCard extends BlockEmbed{
 static blotName='news-card';static tagName='div';static className='ps-news-card';
 static create(value){const node=super.create();node.setAttribute('data-news-card',JSON.stringify(value));node.setAttribute('title','双击编辑资讯');node.innerHTML=newsCardHTML(value);return node}
 static value(node){try{return JSON.parse(node.getAttribute('data-news-card'))}catch{return {title:node.textContent,agency:'',date:'',summary:'',change:'',impact:'',url:''}}}
}
Quill.register(NewsCard);

const SnowTheme=Quill.import('themes/snow');
class StudioTheme extends SnowTheme{
 buildPickers(selects,iconSet){super.buildPickers(Array.from(selects).filter(select=>!select.closest('.ps-native-formats')),iconSet)}
}
Quill.register('themes/studio',StudioTheme);
function HistoryArrow({redo=false}){
 return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" style={{transform:redo?'scaleX(-1)':undefined}} aria-hidden="true"><path d="M8 5 3 10l5 5M3 10h10a7 7 0 0 1 7 7"/></svg>
}
import {clean,id,validDate,readImage} from './model';
export const fonts={'系统黑体':'"PingFang SC","Microsoft YaHei","SimHei",sans-serif','系统宋体':'"Songti SC",SimSun,serif','DejaVu Serif':'PosterSerif,"Songti SC",serif','等宽':'Menlo,Consolas,monospace'};
function editorImages(delta){
 return delta.ops.flatMap(({insert})=>{
  if(insert?.image)return [insert.image];
  if(!insert?.['word-table'])return [];
  const table=document.createElement('div');
  table.innerHTML=insert['word-table'];
  return [...table.querySelectorAll('img[src]')].map(image=>image.getAttribute('src'));
 });
}
export function convertPolishForEditor(editor,html,selection){
 const converted=editor.clipboard.convert({html,text:''});
 const original=selection?editor.getContents(selection.index,selection.length):editor.getContents();
 if(JSON.stringify(editorImages(original))!==JSON.stringify(editorImages(converted)))throw Error('润色结果中的原图与当前正文不一致，已保留原稿');
 return converted;
}
export function RichEditor({section,change,addChart,hostApi,editChart,polishApi,onPolish,newsCache,theme}){
 const picker=useRef(),position=useRef(0),toolbar=useRef(),menuRoot=useRef(),selection=useRef({index:0,length:0});
 const [menu,setMenu]=useState(null),[news,setNews]=useState(null),[polish,setPolish]=useState(null),[undoPolishReady,setUndoPolishReady]=useState(false);
 const sectionLive=useRef(section),transactions=useRef([]),polishCallback=useRef(onPolish);polishCallback.current=onPolish;sectionLive.current=section;
 const [instance,setInstance]=useState(null);
 const [format,setFormat]=useState({});
 const [rows,setRows]=useState(3),[cols,setCols]=useState(3),[error,setError]=useState('');
 const host=useRef(),editor=useRef(),callback=useRef(change);callback.current=change;
 useEffect(()=>{
  const node=document.createElement('div');host.current.replaceChildren(node);
  const handlers={};
  for(const name of ['bold','italic','underline','strike','blockquote','code-block']){
   handlers[name]=function(){
    const q=this.quill,r=selection.current;
    q.setSelection(r.index,r.length,'silent');
    q.format(name,!q.getFormat(r)[name],'user');
   };
  }
  handlers.list=function(value){
   const q=this.quill,r=selection.current;
   q.setSelection(r.index,r.length,'silent');
   q.format('list',value&&q.getFormat(r).list!==value?value:false,'user');
  };
  const q=new Quill(node,{theme:'studio',modules:{table:true,toolbar:{container:toolbar.current,handlers}}});
  q.clipboard.addMatcher('IMG',(node,delta)=>{for(const op of delta.ops||[])if(op.insert?.image&&riskBadges.some(b=>b.src===op.insert.image))op.attributes={...op.attributes,width:'92',height:'32',alt:riskBadges.find(b=>b.src===op.insert.image).label};return delta});
  q.clipboard.dangerouslyPasteHTML(section.html);spaceNumberedItems(q.root);editor.current=q;transactions.current=[];setUndoPolishReady(false);
  const signature=()=>JSON.stringify(q.getContents());
  for(const action of ['undo','redo']){const original=q.history[action].bind(q.history);q.history[action]=()=>{const before=signature();const special=[...transactions.current].reverse().find(t=>t.before===t.after&&t.before===before&&(action==='undo'?!t.undone:t.undone));if(special){special.undone=action==='undo';polishCallback.current?.({html:clean(q.root.innerHTML),charts:structuredClone(action==='undo'?special.beforeCharts:special.afterCharts),heading:action==='undo'?special.beforeHeading:special.afterHeading});setUndoPolishReady(action==='redo');return}original();const after=signature();const tx=[...transactions.current].reverse().find(t=>action==='undo'?t.after===before:t.before===before);if(tx){const expected=action==='undo'?tx.before:tx.after;if(signature()!==expected)q.setContents(JSON.parse(expected),'silent');polishCallback.current?.({html:clean(q.root.innerHTML),charts:structuredClone(action==='undo'?tx.beforeCharts:tx.afterCharts),heading:action==='undo'?tx.beforeHeading:tx.afterHeading})}setUndoPolishReady(transactions.current.some(t=>t.after===signature()))}}syncTables(q);setInstance(q);setMenu(null);selection.current={index:0,length:0};
  const track=range=>{if(range){selection.current=range;setFormat(q.getFormat(range))}};q.on('selection-change',track);
  const update=()=>{spaceNumberedItems(q.root);setFormat(q.getFormat());callback.current(clean(q.root.querySelector("table,[data-chart-id],.ps-word-table,.ps-news-card,[data-report-style]")?q.root.innerHTML:q.getSemanticHTML()))};q.on('text-change',update);
  const outer=host.current;return()=>{q.off('text-change',update);q.off('selection-change',track);outer.replaceChildren();editor.current=null};
 },[section.id]);
 useEffect(()=>{
  const q=editor.current;if(!q)return;
  for(const anchor of q.root.querySelectorAll('[data-chart-id]')){
   if(!section.charts.some(c=>c.id===anchor.getAttribute('data-chart-id'))){
    const blot=Quill.find(anchor);q.deleteText(q.getIndex(blot),1,'api');
   }
  }
 },[section.charts.map(c=>c.id).join(',')]);
 async function insertImage(e){
  const file=e.target.files[0],q=editor.current;
  e.target.value='';
  if(!file)return;
  try{
   const src=await readImage(file);
   if(editor.current!==q)return;
   const index=Math.min(position.current,q.getLength()-1);
   q.insertEmbed(index,'image',src,'user');
   q.setSelection(index+1,0);setError('');
  }catch(e){setError(e.message)}
 }
 useEffect(()=>{
  function outside(e){
   if(!menuRoot.current?.contains(e.target))setMenu(null);
   const q=editor.current;
   if(!q)return;
   for(const p of q.theme.pickers||[]){
    if(!p.container.contains(e.target)){
     p.container.classList.remove('ql-expanded');
     p.label.setAttribute('aria-expanded','false');
     p.options.setAttribute('aria-hidden','true');
    }
   }
   if(!q.theme.tooltip?.root.contains(e.target))q.theme.tooltip?.hide();
  }
  document.addEventListener('pointerdown',outside,true);
  return()=>document.removeEventListener('pointerdown',outside,true);
 },[]);

 function restore(){const q=editor.current;if(!q)return;const range=selection.current;q.setSelection(Math.min(range.index,q.getLength()-1),range.length,'silent');return q}
 function tableAction(action){
  const q=restore(),table=q.getModule('table');
  q.focus();
  const [current]=table.getTable();
  setError('');
  if(action==='insertTable'){
   if(current)return setError('请先把光标移到表格外。');
   if(!Number.isInteger(+rows)||+rows<1||+rows>50||!Number.isInteger(+cols)||+cols<1||+cols>12)return setError('支持 1–50 行和 1–12 列');
   const range=q.getSelection(true);
   const [line,offset]=q.getLine(range.index);
   if(offset>0){
    q.insertText(range.index,'\n','user');
    q.setSelection(range.index+1,0);
   }
   table.insertTable(+rows,+cols);
  }else if(current)table[action]();
  else return setError('请先点选要操作的单元格。');
  callback.current(clean(q.root.innerHTML));setMenu(null);
 }
 function applyFormat(name,value){const q=restore();q.format(name,value,'user');setFormat(q.getFormat())}
 function imagePicker(){position.current=selection.current.index;picker.current.click();setMenu(null)}
 const menuIcon={图片:'▧',表格:'▦',链接:'↗',图标:'☺',图表:'▤'};
 function insertNews(_,report){const q=restore();let index=news?.index??q.getSelection(true).index;q.history.cutoff();if(news?.replace)q.deleteText(index,1,'user');for(const row of report.items){q.insertEmbed(index,'news-card',row,'user');index++}q.setSelection(Math.min(index,q.getLength()-1),0);callback.current(clean(q.root.innerHTML));q.history.cutoff()}
 return <><div key={section.id} ref={toolbar} className="ps-rich-toolbar" onMouseDownCapture={()=>{
  const q=editor.current;if(q?.hasFocus()){const range=q.getSelection();if(range)selection.current=range}
 }} onMouseDown={e=>{if(e.target.closest("button"))e.preventDefault()}}>
 <div className="ps-actions">
 <button type="button" className="ps-action ps-history" aria-label="撤销正文编辑" title="撤销" onMouseDown={e=>e.preventDefault()} onClick={()=>{restore().history.undo()}}><HistoryArrow/></button>
 <button type="button" className="ps-action ps-history" aria-label="重做正文编辑" title="重做" onMouseDown={e=>e.preventDefault()} onClick={()=>{restore().history.redo()}}><HistoryArrow redo/></button>
 <span className="ps-tool-divider"/>
 <span ref={menuRoot} className="ps-insert-menu">
 <button type="button" className="ps-insert-toggle" aria-label="插入" aria-haspopup="true" aria-expanded={!!menu} onMouseDown={e=>e.preventDefault()} onClick={()=>{setMenu(menu?null:'root');setError('')}}><span className="ps-plus">⊕</span>插入<span className="ps-chevron">⌄</span></button>
 {menu&&<div className="ps-insert-popover" onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setMenu(null);restore()}}}>
 <div className="ps-insert-types">{['图片','表格','链接','图标','图表'].map(n=><button type="button" key={n} aria-label={n} onMouseDown={e=>e.preventDefault()} onClick={()=>{
  if(n==='图片'){imagePicker()}
  else if(n==='链接'){const q=restore();q.theme.tooltip.edit('link');setMenu(null)}
  else {setMenu(n);setError('')}
 }}><span className="ps-menu-icon">{menuIcon[n]}</span><span>{n}</span>{!['链接','图片'].includes(n)&&<span className="ps-menu-arrow">›</span>}</button>)}</div>

 {menu==='表格'&&<div className="ps-insert-options">
 <div className="ps-table-size"><label>行<input aria-label="表格行数" type="number" min="1" max="50" value={rows} onChange={e=>setRows(e.target.value)}/></label><label>列<input aria-label="表格列数" type="number" min="1" max="12" value={cols} onChange={e=>setCols(e.target.value)}/></label><button type="button" onClick={()=>tableAction('insertTable')}>确认</button></div>

 </div>}
 {menu==='图标'&&<><div className="ps-risk-icon-menu">{riskBadges.map(badge=><button type="button" key={badge.key} aria-label={'插入'+badge.label} onMouseDown={e=>e.preventDefault()} onClick={()=>{const q=restore(),i=q.getSelection(true).index;q.insertEmbed(i,'image',badge.src,'user');q.formatText(i,1,{width:'92px',height:'32px'},'user');const node=q.root.querySelector('img[src="'+badge.src+'"]');if(node){node.alt=badge.label;node.style.width='92px';node.style.height='32px'}callback.current(clean(q.root.innerHTML));q.setSelection(i+1,0);setMenu(null)}}><img src={badge.src} alt={badge.label}/></button>)}</div><div className="ps-icon-grid">{['◆','●','✓','⚑','★','📌','📅','🏁','⚠️','💡','📈','🤝'].map(x=><button type="button" key={x} aria-label={'插入 '+x} onMouseDown={e=>e.preventDefault()} onClick={()=>{const q=restore(),i=q.getSelection(true).index;q.insertText(i,x,'user');q.setSelection(i+x.length,0);setMenu(null)}}>{x}</button>)}</div></>}
 {menu==='图表'&&<div className="ps-insert-options">{[['timeline','里程碑图'],['gantt','甘特图']].map(([type,name])=><button type="button" key={type} onClick={()=>{const c=addChart(type);const q=restore(),i=q.getSelection(true).index;q.insertEmbed(i,'project-chart',c.id,'user');const anchor=[...q.root.querySelectorAll('[data-chart-id]')].find(el=>el.getAttribute('data-chart-id')===c.id);const next=anchor?q.getIndex(Quill.find(anchor))+1:i+1;q.setSelection(Math.min(next,q.getLength()-1),0);setMenu(null)}}>{name}</button>)}</div>}
 {error&&<div className="ps-menu-error" role="alert">{error}</div>}
 </div>}
 </span><button type="button" className="ps-polish" aria-label="AI 润色" title="使用周报智能润色 skill" onClick={()=>{setMenu(null);setError('');setPolish(snapshotPolish(editor.current,section,selection.current,theme))}}>✦ AI 润色</button><button type="button" className="ps-ai-news-trigger" aria-label="AI 资讯" onClick={()=>{setMenu(null);setNews({})}}>✧ AI 资讯</button>{news&&<Hotspots key={section.id+(news.replace?':edit':':search')} autoOpen initialReport={news.report} initialState={news.replace?null:newsCache?.get(section.id)} onClose={state=>{if(!news.replace)newsCache?.set(section.id,state);setNews(null)}} host={hostApi} insert={insertNews}/>}{undoPolishReady&&<button type="button" className="ps-ai-news-trigger" onClick={()=>editor.current.history.undo()}>撤销本次润色</button>}{polish&&<Polish host={polishApi} snapshot={polish} onClose={()=>setPolish(null)} apply={(prepared,scope)=>{const q=editor.current;if(q!==polish.q||q.root.innerHTML!==polish.full||sectionLive.current.title!==polish.title||sectionLive.current.sub!==polish.sub)throw Error('正文已变更，请关闭预览并重新生成，避免覆盖新内容');const Delta=Quill.import('delta');const before=JSON.stringify(q.getContents());const converted=convertPolishForEditor(q,prepared.html,scope==='selection'?polish.selection:null);q.history.cutoff();if(scope==='selection')q.updateContents(new Delta().retain(polish.selection.index).delete(polish.selection.length).concat(converted),'user');else q.setContents(converted,'user');q.history.cutoff();const afterCharts=[...polish.charts,...prepared.charts];transactions.current.push({before,after:JSON.stringify(q.getContents()),beforeCharts:polish.charts,afterCharts,beforeHeading:{title:polish.title,sub:polish.sub},afterHeading:prepared.heading||{title:polish.title,sub:polish.sub}});if(transactions.current.length>20)transactions.current.shift();polishCallback.current?.({html:clean(q.root.innerHTML),charts:afterCharts,heading:prepared.heading});setUndoPolishReady(true)}}/>}</div>
 <div className="ps-formatbar">
 <span className="ps-native-formats">
 <select aria-label="正文字体" value={format.font||''} onChange={e=>applyFormat('font',e.target.value||false)}><option value="">系统黑体</option><option value="sans-serif">黑体</option><option value="serif">宋体</option><option value="PosterSerif">DejaVu Serif</option><option value="monospace">等宽</option></select>
 <select aria-label="正文字号" value={format.size||''} onChange={e=>applyFormat('size',e.target.value||false)}><option value="">字号</option>{[12,14,16,18,20,24,28,32].map(n=><option key={n} value={n+'px'}>{n}</option>)}</select>
 </span>
 <span className="ql-formats">{['bold','italic','underline','strike'].map(x=><button type="button" aria-label={{bold:'加粗',italic:'斜体',underline:'下划线',strike:'删除线'}[x]} title={x} className={'ql-'+x} key={x}/>)}</span>
 <span className="ql-formats"><select className="ql-color" aria-label="文字颜色"/><select className="ql-background" aria-label="文字高亮"/></span>
 <span className="ql-formats"><button type="button" className="ql-list" value="bullet" aria-label="项目符号"/><button type="button" className="ql-list" value="ordered" aria-label="编号列表"/><button type="button" className="ql-indent" value="-1" aria-label="减少缩进"/><button type="button" className="ql-indent" value="+1" aria-label="增加缩进"/></span>
 <span className="ql-formats"><select className="ql-align" aria-label="段落对齐"/><button type="button" className="ql-blockquote" aria-label="引用"/><button type="button" className="ql-code-block" aria-label="代码块"/><button type="button" className="ql-clean" aria-label="清除格式"/></span>
 </div></div><div className="ps-editor-wrap" onDoubleClick={e=>{const card=e.target.closest('[data-news-card]');if(card){const q=editor.current;setNews({index:q.getIndex(Quill.find(card)),replace:true,report:{start:JSON.parse(card.getAttribute('data-news-card')).date,end:JSON.parse(card.getAttribute('data-news-card')).date,items:[JSON.parse(card.getAttribute('data-news-card'))]}})}}} onClick={e=>{const anchor=e.target.closest('[data-chart-id]');if(anchor){e.preventDefault();editChart(anchor.getAttribute('data-chart-id'))}}}><div ref={host}/>{instance&&<TableTools key={section.id} q={instance}/>}</div>
 <input type="file" hidden style={{display:'none'}} accept="image/jpeg,image/png,image/webp,image/gif" ref={picker} onChange={insertImage}/>
 {error&&!menu&&<div role="alert">{error}</div>}</>;

}
export function Sheet({zone,layers,theme,selected,onSelect,onMove,onGesture}){
 const drag=useRef(null);let height=zone==='top'?350:210;
 function start(e,l,resize){if(e.button!==0)return;e.stopPropagation();e.preventDefault();e.currentTarget.closest(".ps-layer").focus({preventScroll:true});onSelect(zone,l.id);e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,l:{...l},resize,scale:e.currentTarget.closest('.ps-sheet').getBoundingClientRect().width/760}}
 function move(e){const d=drag.current;if(!d)return;const dx=Math.round((e.clientX-d.x)/d.scale),dy=Math.round((e.clientY-d.y)/d.scale),l=d.l;
 const clamp=(x,min,max)=>Math.min(Math.max(min,x),max);
 const patch=d.resize?{w:clamp(l.w+dx,20,760-l.x),h:clamp(l.h+dy,16,height-l.y)}:{x:clamp(l.x+dx,0,760-l.w),y:clamp(l.y+dy,0,height-l.h)};
 if(d.resize&&l.type==='text')patch.size=clamp(Math.round(l.size*patch.h/l.h),10,128);
 if(!d.recorded&&(dx||dy)){onGesture(zone,l.id);d.recorded=true}
 onMove(zone,l.id,patch)}
 return <div className={'ps-sheet ps-'+zone} style={{backgroundImage:'url('+theme[zone]+')'}}>{layers.map(l=><div tabIndex={-1} key={l.id} className={'ps-layer '+(selected===l.id?'ps-selected':'')} style={{left:l.x,top:l.y,width:l.w,height:l.h,color:l.color,fontSize:l.size,fontFamily:fonts[l.font],display:l.role==='imprint'?'grid':undefined,alignItems:l.role==='imprint'?'center':undefined,textAlign:['left','center','right'].includes(l.align)?l.align:'left'}} onPointerDown={e=>start(e,l,false)} onPointerMove={move} onPointerUp={()=>drag.current=null} onPointerCancel={()=>drag.current=null}>{l.type==='image'?<img alt="画布图像" draggable={false} src={l.src}/>:l.text}{selected===l.id&&<span className="ps-grip" data-html2canvas-ignore="true" onPointerDown={e=>start(e,l,true)}/>}</div>)}</div>
}
export function Chart({chart}){
 const rows=chart.rows, dates=rows.flatMap(r=>[Date.parse(r.start),Date.parse(r.end)]).filter(Number.isFinite),day=86400000,min=Math.min(...dates),max=Math.max(...dates)+day,span=max-min;
 return <div className="ps-chart"><h4>{chart.title||(chart.type==='gantt'?'项目甘特图':'项目里程碑')}</h4>{chart.type==='timeline'&&chart.layout==='horizontal'?<SnakeTimeline rows={rows}/>:rows.map((r,i)=>chart.type==='timeline'?<div className="ps-event" key={i}><b>◆ {r.start}　{r.name}</b>{r.note&&<div>{r.note}</div>}</div>:<div className="ps-task" key={i}><strong>{r.milestone?'◆ ':''}{r.name}</strong>　{r.start}{!r.milestone&&' — '+r.end}<div className="ps-track"><i className="ps-bar" style={{left:100*(Date.parse(r.start)-min)/span+'%',width:100*((r.milestone?0:Date.parse(r.end)-Date.parse(r.start))+day)/span+'%',background:r.milestone?'#a77332':undefined}}/></div>{r.note}</div>)}</div>
}
const today=()=>new Date().toLocaleDateString('sv-SE');
const newRow=()=>({name:'新节点',start:today(),end:today(),note:'',milestone:false});
export const newChart=type=>({id:id(),type,layout:'vertical',title:type==='gantt'?'项目甘特图':'项目里程碑',rows:[newRow()]});
export function ChartForm({c,update,remove}){
 function row(i,key,val){update(o=>{let r=o.rows[i];r[key]=val;if(key==='start'&&r.end<val)r.end=val;if(r.milestone||o.type==='timeline')r.end=r.start})}
 return <details open data-chart-editor={c.id} className="ps-chart-editor"><summary>{c.title}</summary>
 <label>图表标题<input value={c.title} onChange={e=>update(o=>o.title=e.target.value)}/></label>
 {c.type==='timeline'&&<label>里程碑布局<select aria-label="里程碑布局" value={c.layout||'vertical'} onChange={e=>update(o=>o.layout=e.target.value)}><option value="vertical">垂直布局</option><option value="horizontal">水平蛇形布局</option></select></label>}
 {c.rows.map((r,i)=><article className="ps-node-card" key={i}>
 <div className="ps-node-heading"><span>{c.type==='gantt'?'任务':'节点'} {i+1}</span><button type="button" className="ps-node-delete" aria-label={'删除节点 '+(i+1)} onClick={()=>update(o=>o.rows.splice(i,1))}>删除</button></div>
 <label>名称<input aria-label="节点名称" value={r.name} onChange={e=>row(i,'name',e.target.value)}/></label>
 <div className="ps-node-dates"><label>{c.type==='timeline'?'日期':'开始'}<input type="date" aria-label="开始日期" value={r.start} onChange={e=>validDate(e.target.value)&&row(i,'start',e.target.value)}/></label>
 {c.type==='gantt'&&!r.milestone&&<label>结束<input type="date" aria-label="结束日期" value={r.end} min={r.start} onChange={e=>validDate(e.target.value)&&e.target.value>=r.start&&row(i,'end',e.target.value)}/></label>}</div>
 {c.type==='gantt'&&<label className="ps-node-mark"><input type="checkbox" checked={r.milestone} onChange={e=>row(i,'milestone',e.target.checked)}/> 标记为路标</label>}
 <label>交付说明<input aria-label="节点说明" placeholder="负责人或交付说明" value={r.note} onChange={e=>row(i,'note',e.target.value)}/></label>
 </article>)}
 <div className="ps-chart-editor-actions"><button type="button" aria-label="添加节点" onClick={()=>update(o=>o.rows.push(newRow()))}>＋ 添加节点</button><button type="button" onClick={remove}>删除图表</button></div>
 </details>;
}
