import {ColumnPanel} from './column-panel';
import {Polish} from './polish';
import {snapshotReport} from './polish-client';
import {FileImport} from './file-import';
import {DesignPanel} from './design-panel';
import {ChartBody} from './chart-body';
import {Separator,useFitPreview,alignSection,revealActiveColumn} from './layout';
import React,{useState,useEffect,useLayoutEffect,useRef} from 'react';
import {themes,template,store,readImage,newSection,id,layer} from './model';
import {Sheet,RichEditor,Chart,ChartForm,newChart,fonts} from './parts';
import {deliver,compose,prepareExport} from './exports';
import css from './style.css';
import quillCSS from 'quill/dist/quill.snow.css';
import serif from '../assets/serif.ttf';
const cssText=css+quillCSS+'@font-face{font-family:PosterSerif;src:url('+serif+') format("truetype")}';
function Studio({close,host,hotspotHost,polishHost}){
 const windows=/^Win/i.test(navigator.userAgentData?.platform||navigator.platform);
 const dialog=useRef(),paper=useRef(),drag=useRef(),live=useRef(),saveQueue=useRef(Promise.resolve());
 const [doc,setDoc]=useState(()=>template()),[ready,setReady]=useState(false),[tab,T]=useState('栏目'),[zone,Z]=useState('top'),[lid,L]=useState(''),[sid,S]=useState(''),[msg,M]=useState(''),[custom,C]=useState([]),[name,N]=useState('我的信纸'),[kind,K]=useState('editable'),[busy,U]=useState(false);
 const [fullPolish,F]=useState(null),[editorRevision,Rev]=useState(0),[reportUndo,RU]=useState(null);
 const pane=useRef(),sidebar=useRef(),revealColumn=useRef(false),history=useRef([]),newsCache=useRef(new Map());
 useFitPreview(pane,paper);
 useEffect(()=>{
  if(!msg||busy)return;
  const timer=setTimeout(()=>M(''),7000);
  return ()=>clearTimeout(timer);
 },[msg,busy]);
 live.current=doc;
 useEffect(()=>{dialog.current.showModal();let alive=true;Promise.all([store('current'),store('themes')]).then(([d,t])=>{if(alive){if(d)setDoc(d);C(t||[]);setReady(true)}}).catch(e=>{if(alive){M('草稿存储不可用：'+e.message);setReady(true)}});return()=>{alive=false}},[]);
 function save(d){saveQueue.current=saveQueue.current.catch(()=>{}).then(()=>store('current',d)).catch(e=>M('草稿保存失败：'+e.message));return saveQueue.current}
 useEffect(()=>{if(!ready)return;const timer=setTimeout(()=>save(doc),350);return()=>clearTimeout(timer)},[doc,ready]);
 function quit(){
  if(ready)save(live.current);
  dialog.current?.close();
  close();
 }
 const update=fn=>setDoc(old=>{let d=structuredClone(old);fn(d);return d});
 useEffect(()=>{if(reportUndo&&JSON.stringify(doc.sections)!==reportUndo.after)RU(null)},[doc.sections,reportUndo]);
 const section=doc.sections.find(s=>s.id===sid)||doc.sections[0],index=doc.sections.indexOf(section),item=doc[zone].find(l=>l.id===lid);
 const sections=doc.sections;
 useLayoutEffect(()=>{
  if(tab!=='栏目'||!revealColumn.current)return;
  revealColumn.current=false;
  revealActiveColumn(sidebar.current);
 },[tab,section?.id]);
 const edit=fn=>update(d=>fn(d.sections[index]));
 const patchLayer=(z,key,p)=>update(d=>{let l=d[z].find(i=>i.id===key);if(l)Object.assign(l,p)});
 function remember(z,key){
  const before=live.current[z];
  history.current.push({zone:z,key,before});
  if(history.current.length>30)history.current.shift();
 }
 function select(z,key){Z(z);L(key);T('设计')}
 function removeLayer(){
  if(!item)return;
  dialog.current.focus({preventScroll:true});
  remember(zone,lid);
  update(d=>d[zone]=d[zone].filter(l=>l.id!==lid));
  L('');
 }
 function keyboard(e){
  if(e.isComposing||e.nativeEvent.isComposing||e.target.closest('textarea,input,[contenteditable=true]'))return;
  if(tab!=='设计')return;
  if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&e.key.toLowerCase()==='z'){
   const last=history.current.pop();
   if(!last)return;
   e.preventDefault();e.stopPropagation();
   update(d=>d[last.zone]=last.before);
   select(last.zone,last.key);
  }else if(item&&!e.repeat&&(e.key==='Delete'||e.key==='Backspace')){
   e.preventDefault();e.stopPropagation();removeLayer();
  }
 }
 function showSection(i){
  S(sections[i].id);
  alignSection(pane.current,i);
 }
 function selectPreviewColumn(sectionId){
  if(!ready)return;
  if(tab==='栏目'&&section?.id===sectionId){
   revealActiveColumn(sidebar.current);
   return;
  }
  revealColumn.current=true;
  S(sectionId);
  T('栏目');
 }
 function addLayer(l){remember(zone,lid);update(d=>d[zone].push(l));L(l.id)}
 async function act(fn){try{await fn()}catch(e){M(e.message||String(e))}}
 function moveSection(from,to){if(to<0||to>=sections.length||from===to)return;update(d=>{const [s]=d.sections.splice(from,1);d.sections.splice(to,0,s)})}
 function addSection(s){update(d=>d.sections.push(s));S(s.id);T('栏目')}
 async function output(action){
  if(!ready||busy)return;
  U(true);M(action==='compose'?'正在准备邮件…':'正在导出…');
  try{
   let result;
   if(action==='compose')result=await compose(doc,host,dialog.current,paper.current,kind);
   else{
    const destination=await prepareExport(doc,host);
    if(!destination){M('已取消导出');return}
    K(destination.kind);
    result=await deliver(destination.kind,doc,paper.current,host,destination);
   }
   M(result);
  }catch(e){M('操作失败 · '+e.message)}finally{U(false)}
 }
 const baseThemes=[...themes,...custom.map(x=>x.theme)];
 const designThemes=doc.theme.customizing?[...baseThemes,{...doc.theme,name:'自定义信纸（未保存）'}]:baseThemes;
 const themeKey=(t,i)=>i<3?'builtin:'+i:'custom:'+(t.templateId||t.name);
 const selectedIndex=doc.theme.customizing?designThemes.length-1:Math.max(0,baseThemes.findIndex((t,i)=>doc.theme.templateId?t.templateId===doc.theme.templateId:t.name===doc.theme.name&&t.top===doc.theme.top&&t.middle===doc.theme.middle&&t.bottom===doc.theme.bottom));
 const editableBackground=doc.theme.customizing||selectedIndex>=3;
 function chooseTheme(value){const i=Number(value),theme=designThemes[i];if(!theme)return;if(theme.customizing)return;update(d=>d.theme=structuredClone(theme))}
 function customizeTheme(){if(doc.theme.customizing)return;N(doc.theme.name+'·自定义');update(d=>d.theme={...d.theme,customizing:true,baseKey:d.theme.baseKey||themeKey(baseThemes[selectedIndex],selectedIndex)});M('已进入自定义信纸，可替换背景；保存后可重复使用')}
 function resetTemplate(){
  if(!window.confirm('恢复模板默认设置将替换当前封面、刊尾和全部栏目，是否继续？'))return;
  const key=doc.theme.customizing?doc.theme.baseKey:themeKey(baseThemes[selectedIndex],selectedIndex);
  const i=baseThemes.findIndex((t,index)=>themeKey(t,index)===key),index=i<0?0:i;
  const next=index<3?template(index):structuredClone(custom[index-3]);history.current=[];RU(null);setDoc(next);Rev(n=>n+1);S('');L('');Z('top');pane.current.scrollTop=0;
 }
 async function saveCustomTemplate(){
  if(!name.trim())throw Error('请填写名称');
  const copy=structuredClone(live.current);copy.theme.name=name.trim();copy.theme.templateId=id();delete copy.theme.customizing;delete copy.theme.baseKey;
  const list=[...custom,copy];await store('themes',list);C(list);update(d=>d.theme=structuredClone(copy.theme));M('自定义模板已保存');
 }
 async function deleteCustomTemplate(index){
  if(index<3||index>=baseThemes.length)return;
  const removing=custom[index-3],active=selectedIndex===index&&!doc.theme.customizing;
  const list=custom.filter((_,i)=>i!==index-3);await store('themes',list);C(list);
  if(active)update(d=>{d.theme={...d.theme,customizing:true,baseKey:'builtin:0'};delete d.theme.templateId});
  M('自定义模板已删除'+(active?'，当前信纸保留为未保存副本':''));
 }
 function commitImport(next,format){
  history.current=[];
  RU(null);
  setDoc(next);
  Rev(n=>n+1);
  L('');
  S(next.sections[0]?.id||'');
  Z('top');
  T('栏目');
  sidebar.current.scrollTop=0;
  pane.current.scrollTop=0;
  M(format+' 已导入，顶部与栏目已替换');
 }
 function editChart(chartId){
  const editors=dialog.current.querySelectorAll('[data-chart-editor]');
  const editor=[...editors].find(e=>e.getAttribute('data-chart-editor')===chartId);
  if(!editor)return;
  editor.open=true;
  const side=editor.closest('.ps-side');
  side.scrollTop+=editor.getBoundingClientRect().top-side.getBoundingClientRect().top-60;
  editor.querySelector('input')?.focus({preventScroll:true});
 }
 const changeImage=(part,file)=>act(async()=>{if(!editableBackground)throw Error('系统信纸背景不可替换，请先点击自定义信纸');const key=doc.theme.templateId||doc.theme.baseKey||doc.theme.name;let src=await readImage(file);const current=live.current.theme;if((current.templateId||current.baseKey||current.name)!==key)throw Error('信纸已切换，请重新选择背景图片');update(d=>d.theme[part]=src)});
 return <dialog onKeyDownCapture={keyboard} onClick={e=>e.stopPropagation()} className={windows?'ps-shell ps-windows':'ps-shell'} ref={dialog} onCancel={e=>{e.preventDefault();quit()}}><style>{cssText}</style><div className="ps-topbar"><strong>双周海报工作室</strong><small>本地草稿</small><button type="button" className="ps-outlook" disabled={busy||!ready} onClick={()=>output('compose')}>Outlook 发送</button><button type="button" disabled={busy||!ready} onClick={()=>output('file')}>{busy?'正在生成…':'导出'}</button><button type="button" className="ps-close" aria-label="关闭" title="关闭" onClick={quit}>×</button></div>
 {msg&&<div className="ps-notice" role="status"><span>{msg}</span><button type="button" aria-label="收起提示" onClick={()=>M('')}>×</button></div>}<div className="ps-layout"><aside ref={sidebar} className="ps-side"><div className="ps-tabs">{['栏目','设计','导入'].map(n=><button type="button" className={tab===n?'active':''} key={n} onClick={()=>{T(n);if(n==='栏目'&&section)showSection(index)}}>{n}</button>)}</div>
 {!ready?<p>读取草稿…</p>:tab==='设计'?<DesignPanel themes={designThemes} selected={String(selectedIndex)} selectTheme={chooseTheme} useTemplate={resetTemplate} customizeTheme={customizeTheme} editableBackground={editableBackground} savedCount={custom.length} deleteTheme={i=>act(()=>deleteCustomTemplate(i))} theme={doc.theme} changeImage={changeImage} name={name} setName={N} saveTemplate={()=>act(saveCustomTemplate)} zone={zone} setZone={z=>{Z(z);L('');pane.current.scrollTop=z==='top'?0:paper.current.getBoundingClientRect().height-pane.current.clientHeight+28}} layers={doc[zone]} item={item} selectLayer={L} addText={()=>addLayer(layer('新增文字',24,24,26))} addImage={f=>act(async()=>addLayer({id:id(),type:'image',src:await readImage(f),x:30,y:25,w:120,h:90}))} patch={p=>{remember(zone,lid);patchLayer(zone,lid,p)}} remove={removeLayer} fonts={fonts} replaceImage={f=>act(async()=>patchLayer(zone,lid,{src:await readImage(f)}))}/>:tab==='栏目'?<>
 <ColumnPanel sections={sections} active={section} index={index} select={showSection} move={moveSection} remove={()=>{update(d=>d.sections.splice(index,1));S('')}} add={()=>addSection(newSection())} polish={()=>F(snapshotReport(live.current))} canUndo={!!reportUndo} undo={()=>{if(JSON.stringify(live.current.sections)!==reportUndo.after){M('正文已继续修改，无法整篇撤销以免覆盖新内容');return}update(d=>d.sections=structuredClone(reportUndo.before));RU(null);Rev(n=>n+1)}}/>
 {section&&<><label className="cp-label">主标题 <small>必填</small><input aria-label="主标题（必填）" required value={section.title} onChange={e=>edit(s=>s.title=e.target.value)}/></label><label className="cp-label">副标题 <small>选填</small><span className="cp-counter">{Array.from(section.sub||'').length} / 50</span><textarea rows={2} placeholder="选填" value={section.sub} onChange={e=>edit(s=>s.sub=e.target.value)}/></label><RichEditor key={section.id+':'+editorRevision} theme={doc.theme} newsCache={newsCache.current} section={section} change={html=>edit(s=>s.html=html)} hostApi={hotspotHost} polishApi={polishHost} onPolish={payload=>edit(s=>{s.html=payload.html;s.charts=payload.charts;if(payload.heading){s.title=payload.heading.title;s.sub=payload.heading.sub}})} editChart={editChart} addChart={type=>{const c={...newChart(type),placement:'inline'};edit(s=>s.charts.push(c));return c}}/>{section.charts.map((c,i)=><ChartForm key={c.id} c={c} update={fn=>edit(s=>fn(s.charts[i]))} remove={()=>edit(s=>s.charts.splice(i,1))}/>)}</>}
 </>:<>
 <FileImport doc={doc} commit={commitImport}/></>}

 {fullPolish&&<Polish autoStart host={polishHost} snapshot={fullPolish} onClose={()=>F(null)} apply={prepared=>{if(JSON.stringify(live.current.sections)!==fullPolish.before)throw Error('全文内容已变更，请重新生成，避免覆盖新内容');const before=structuredClone(live.current.sections);const next=prepared.sections.map(({sourceIds,...section})=>section);RU({before,after:JSON.stringify(next)});update(d=>d.sections=next);Rev(n=>n+1)}}/>}
 </aside><Separator/><div className="ps-pane" ref={pane}><main ref={paper} className="ps-paper">
 <Sheet zone="top" layers={doc.top} theme={doc.theme} selected={lid} onSelect={select} onMove={patchLayer} onGesture={remember}/>
 <div className="ps-middle" style={{backgroundImage:'url('+doc.theme.middle+')'}}>{sections.map((s,i)=><section
  key={s.id} data-section={i} className="ps-block" style={{background:doc.theme.card,color:doc.theme.ink}}
  tabIndex={ready?0:undefined} aria-label={'定位栏目：'+(s.title||'请填写主标题')}
  onClick={e=>{
   const selection=e.currentTarget.ownerDocument.getSelection();
   if(selection&&!selection.isCollapsed&&selection.containsNode(e.currentTarget,true))return;
   selectPreviewColumn(s.id);
  }}
  onKeyDown={e=>{
   if(e.target!==e.currentTarget||!['Enter',' '].includes(e.key))return;
   e.preventDefault();
   selectPreviewColumn(s.id);
  }}>
  <h2 className="ps-btitle" style={{background:doc.theme.plaque}}>{s.title||'请填写主标题'}</h2>
  {s.sub.trim()&&<h3 className="ps-sub">{s.sub}</h3>}
  <div className="ps-body"><ChartBody html={s.html} charts={s.charts}/></div>
 </section>)}</div>
 <Sheet zone="bottom" layers={doc.bottom} theme={doc.theme} selected={lid} onSelect={select} onMove={patchLayer} onGesture={remember}/>
 </main><div className="ps-tail-space"/></div></div></dialog>
}
const panelId='poster-studio';
function WeeklyIcon({size=18}){
 return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
  <rect x="3" y="4" width="18" height="17" rx="3"/>
  <path d="M7 2v5m10-5v5M3 10h18M7 14h10M7 17h6"/>
 </svg>
}
export default {
 inject:['slots','layout','remote','remote.commands'],
 apply(ctx){
  function WeeklyPanel(props){
   const active=props.useSessions(state=>Object.values(state.byId).find(s=>s.retainedBy?.mainView>0)?.id);
   const sessionId=props.sessionId??active;
   const host=sessionId&&ctx.remote?.commands?.execute?async payload=>{
    const reply=await ctx.remote.commands.execute(sessionId,'/poster-studio-output '+JSON.stringify(payload),[]);
    const result=reply.value?.result;
    if(!reply.ok||result?.kind!=='success')throw Error(result?.text||reply.error?.message||'DSH 输出命令不可用');
    return result.text;
   }:null;
   const hotspotHost=React.useMemo(()=>sessionId?async payload=>{
    const reply=await ctx.remote.commands.execute(sessionId,'/poster-studio-hotspots '+JSON.stringify(payload),[]);
    const result=reply.value?.result;
    if(!reply.ok)throw Error(reply.error?.message||'DSH 命令请求失败');
    if(!reply.value)throw Error('DSH 尚未加载热点搜索命令。请重新加载插件的宿主部分，或重启 DSH 后重试。');
    if(result?.kind!=='success')throw Error(result?.text||'热点搜索任务执行失败');
    return JSON.parse(result.text);
   }:null,[sessionId]);
   const polishHost=React.useMemo(()=>sessionId?async payload=>{
    const reply=await ctx.remote.commands.execute(sessionId,'/poster-studio-polish '+JSON.stringify(payload),[]);
    if(!reply.ok)throw Error(reply.error?.message||'DSH 润色请求失败');
    if(!reply.value)throw Error('DSH 尚未加载周报智能润色命令，请保存草稿后退出并重启 DSH');
    if(reply.value.result?.kind!=='success')throw Error(reply.value.result?.text||'润色任务执行失败');
    return JSON.parse(reply.value.result.text);
   }:null,[sessionId]);
   return <Studio polishHost={polishHost} host={host} hotspotHost={hotspotHost} close={()=>ctx.layout.selectPanel(null)}/>;
  }
  ctx.slots.inject('main',()=>ctx.slots.register({name:'main',key:panelId},WeeklyPanel));
  ctx.slots.inject('sidebar.panellist',()=>ctx.slots.register({
   name:'sidebar.panellist',id:panelId,order:11,label:()=>'周报'
  },WeeklyIcon));
 }
};
