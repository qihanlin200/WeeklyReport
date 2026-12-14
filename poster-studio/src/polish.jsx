import React,{useEffect,useMemo,useRef,useState} from 'react';
import {ChartBody} from './chart-body';
import {ProcessLog,TableOptions} from './polish-progress';
import {previewPolish} from './polish-client';
import {escapeHTML} from './model';
import {defaultPolishMinutes,minPolishMinutes,maxPolishMinutes,validPolishMinutes} from '../polish-settings';

function loadTimeout(key,scope){
 try{
  const saved=Number(localStorage.getItem(key));
  if(validPolishMinutes(saved))return saved;
 }catch{}
 return defaultPolishMinutes(scope);
}
export function Polish({host,snapshot,apply,onClose,autoStart=false}){
 const [mode,M]=useState('polish'),[scope,S]=useState(snapshot.selection?'selection':'column'),[addCharts,C]=useState(true),[busy,B]=useState(false),[error,E]=useState(''),[result,R]=useState(null),[progress,P]=useState(null),[tab,T]=useState('preview');
 const started=useRef(false);
 const requestScope=snapshot.report?'report':scope;
 const timeoutKey='weeklyreport.polish.timeout.'+(snapshot.report?'report':'column');
 const [timeoutText,setTimeoutText]=useState(()=>String(loadTimeout(timeoutKey,requestScope)));
 const timeout=useRef(Number(timeoutText));
 const supportsTimeout=useRef(false);
 const timeoutUpdates=useRef(Promise.resolve());
 const [startedAt,setStartedAt]=useState(0),[connected,setConnected]=useState(false),[choices,setChoices]=useState({});
 const dialog=useRef(),current=useRef(0),job=useRef(),timer=useRef(),wake=useRef();
 useEffect(()=>{if(!dialog.current.open)dialog.current.showModal();return()=>{current.current++;clearTimeout(timer.current);wake.current?.();if(job.current&&host)host({action:'cancel',jobId:job.current}).catch(()=>{})}},[host]);
 const sources=scope==='selection'?snapshot.selected:snapshot.column;
 const prepared=useMemo(()=>result?previewPolish(snapshot,result,scope,addCharts,choices):null,[result,snapshot,scope,addCharts,choices]);
 function stop(){current.current++;clearTimeout(timer.current);wake.current?.();if(job.current)host?.({action:'cancel',jobId:job.current}).catch(()=>{});job.current=null;B(false)}
 function close(){stop();dialog.current?.close();onClose()}
 function updateTimeout(jobId,minutes){
  if(!supportsTimeout.current)return;
  timeoutUpdates.current=timeoutUpdates.current.then(async()=>{
   if(job.current===jobId)await host({action:'set-timeout',jobId,timeoutMinutes:minutes});
  }).catch(error=>{if(job.current===jobId)E('当前任务的超时设置未能更新：'+error.message)});
 }
 function saveTimeout(){
  const value=Number(timeoutText);
  if(!validPolishMinutes(value)){
   setTimeoutText(String(timeout.current));
   return;
  }
  setTimeoutText(String(value));
  if(value===timeout.current)return;
  timeout.current=value;
  try{localStorage.setItem(timeoutKey,String(value))}catch{}
  if(job.current)updateTimeout(job.current,value);
 }
 async function start(){
  if(busy)return;
  if(scope==='selection'&&snapshot.blocked)return E('选区包含表格、图片或嵌入卡片。请选纯文字，或明确选择“当前栏目”以保留这些对象。');
  if(!host)return E('请先选择一个 DSH 会话和模型');
  setStartedAt(Date.now());setConnected(false);setChoices({});const token=++current.current;B(true);E('');R(null);P(null);T('preview');
  try{
   const capabilities=await host({action:'capabilities'});if(token!==current.current)return;if(capabilities.skill!=='weekly-report-polish'||(scope!=='selection'&&snapshot.headings?.length&&!capabilities.headingSupport))throw Error('DSH 尚未加载周报智能润色服务，请保存草稿后退出并重启 DSH');
   supportsTimeout.current=!!capabilities.timeoutSupport;
   const timeoutAtStart=timeout.current;
   const task=await host({action:'start',input:{mode,addCharts,scope:requestScope,timeoutMinutes:timeoutAtStart,title:snapshot.title,headings:scope==='selection'?undefined:snapshot.headings,items:sources.map(({html,originalHTML,...source})=>source)}});
   if(token!==current.current){host({action:'cancel',jobId:task.jobId}).catch(()=>{});return}
   job.current=task.jobId;
   if(timeoutAtStart!==timeout.current)updateTimeout(task.jobId,timeout.current);
   setConnected(true);
   while(token===current.current){
    const reply=await host({action:'status',jobId:job.current});if(token!==current.current)return;if(reply.progress)P(reply.progress);
    if(reply.status==='error'){
     if(!capabilities.retrySupport&&reply.error?.includes('模型未返回完整的栏目主副标题')){
      const version=capabilities.version?'（'+capabilities.version+'）':'';
      throw Error('DSH 当前加载的润色服务'+version+'仍会在缺少主副标题时中止。请安装新版插件并完全退出后重启 DSH。');
     }
     throw Error(reply.error);
    }
    if(reply.status==='done'){R(reply.value);job.current=null;return}
    await new Promise(resolve=>{wake.current=resolve;timer.current=setTimeout(resolve,400)});
   }
  }catch(error){if(token===current.current)E(error.message)}finally{if(token===current.current)B(false)}
 }
 useEffect(()=>{if(autoStart&&!started.current){started.current=true;start()}},[]);
 async function confirm(){try{await apply(prepared,scope);close()}catch(error){E(error.message)}}
 return <dialog ref={dialog} className={'ps-polish-dialog'+(tab==='original'?' ps-polish-comparing':'')} aria-label="周报智能润色" onMouseDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()} onCancel={e=>{e.preventDefault();e.stopPropagation();close()}}>
 <header><span className="ps-polish-symbol">✦</span><div><h2>周报智能润色</h2><p>{snapshot.title} · 保留事实、主题和原有对象</p></div><button type="button" aria-label="关闭润色" onClick={close}>×</button></header>
 <div className="ps-polish-options"><label>处理范围<select aria-label="润色范围" disabled={busy} value={scope} onChange={e=>{S(e.target.value);E('');R(null)}}><option value="column">{snapshot.report?'全部栏目':'当前栏目'}</option>{snapshot.selection&&<option value="selection">选中文字</option>}</select></label><label>润色方式<select aria-label="润色方式" disabled={busy} value={mode} onChange={e=>{M(e.target.value);R(null)}}><option value="polish">内容与排版</option><option value="format">仅整理格式，不改字</option></select></label><label>超时（分钟）<input
  type="number" min={minPolishMinutes} max={maxPolishMinutes} step="1" value={timeoutText}
  aria-label="润色超时（分钟）" title="整轮润色的等待上限，1 至 30 分钟"
  onChange={e=>setTimeoutText(e.target.value)} onBlur={saveTimeout}
  onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}
 /></label><button type="button" className="ps-polish-primary" disabled={busy} onClick={start}>{busy?'接收中…':result?'重新生成':'开始润色'}</button></div>
 <div className="ps-polish-tabs"><button type="button" aria-pressed={tab==='preview'} onClick={()=>T('preview')}>润色预览</button><button type="button" aria-pressed={tab==='original'} onClick={()=>T('original')}>原文对照</button>{result&&<button type="button" aria-pressed={tab==='notes'} onClick={()=>T('notes')}>修改与图表建议</button>}</div>
 <main>{startedAt&&(busy||result||error)&&<ProcessLog key={startedAt} sources={sources||[]} progress={progress} result={result} busy={busy} error={error} connected={connected} startedAt={startedAt}/>}{result?.warnings.length>0&&<div className="ps-polish-caution" role="status"><b>以下内容请核对</b>{result.warnings.map((warning,i)=><p key={i}>{warning}</p>)}</div>}{error&&<div className="ps-polish-error" role="alert">{error}</div>}{tab==='original'?<div className="ps-polish-compare-scroll"><div className="ps-polish-compare" aria-label="润色前后对照"><section className="ps-polish-compare-pane" aria-label="润色前"><h3>润色前<span>原文</span></h3><div className="ps-polish-compare-body"><div className="ps-polish-paper"><ChartBody html={(!snapshot.report&&scope!=='selection'?'<h2>'+escapeHTML(snapshot.title)+'</h2>'+(snapshot.sub?'<p>'+escapeHTML(snapshot.sub)+'</p>':''):'')+(sources||[]).map(x=>x.originalHTML??x.html).join('')} charts={snapshot.charts}/></div></div></section><section className="ps-polish-compare-pane after" aria-label="润色后"><h3>润色后<span>{busy?'生成中，尚未校验':prepared?result.fallback?'已保留原文':'待确认应用':'等待生成'}</span></h3><div className="ps-polish-compare-body">{prepared?<div className="ps-polish-paper"><ChartBody html={prepared.displayHTML||prepared.html} charts={[...snapshot.charts,...prepared.charts]}/></div>:busy?<div className="ps-polish-stream" role="status"><div>{progress?.text||'正在生成润色内容…'}</div></div>:<div className="ps-polish-intro"><p>点击“开始润色”，完成后在这里对照润色结果。</p></div>}</div></section></div></div>:tab==='notes'&&result?<div className="ps-polish-notes"><h3>修改说明</h3><ul>{result.notes.map((n,i)=><li key={i}>{n}</li>)}</ul>{result.warnings.length>0&&<><h3>核对与保留事项</h3><ul>{result.warnings.map((n,i)=><li key={i}>{n}</li>)}</ul></>}</div>:busy?<div className="ps-polish-stream" role="status"><strong>润色正文 · 待核对</strong><div>{progress?.text||(progress?.stage==='thinking'?'模型正在分析，收到正文后会逐步显示。':'收到正文后将在这里逐步显示')}</div></div>:prepared?<div className="ps-polish-paper"><ChartBody html={prepared.displayHTML||prepared.html} charts={[...snapshot.charts,...prepared.charts]}/></div>:<div className="ps-polish-intro"><b>先预览，再应用</b><p>优化子标题、编号、缩进、引用与重点样式，按原表数据生成图表。保留单元格内容、已有图表及图片，资讯卡片保留出处和日期。</p></div>}
 {result&&!result.fallback&&<section className="ps-polish-chart-options"><label><input type="checkbox" checked={addCharts} onChange={e=>C(e.target.checked)}/>显示新增图表（统计图、指标卡及排期图）</label><TableOptions sources={sources.filter(s=>!result.skipTables?.includes(s.id)&&!result.preserveItems?.includes(s.id))} choices={choices} setChoices={setChoices} addCharts={addCharts}/>{result.charts.length?result.charts.map((chart,i)=><div className="ps-polish-chart-note" key={i}><b>{chart.title}</b><span>{chart.ready?(addCharts?'待应用的可编辑图表':'未选择添加'): '仅建议，未生成'}</span><p>{chart.reason}</p></div>):<p>未添加日期图。仅在任务与完整日期能逐条对应时生成。</p>}</section>}
 </main><footer><small>{result?.fallback?'本次保留原文，可以重新生成':result?'请核对事实与完整性，应用后可撤销本次润色':'栏目主副标题同步润色；封面与刊尾保持不变'}</small><button type="button" className="ps-polish-primary" onClick={busy?stop:close}>{busy?'取消润色':'取消'}</button>{prepared&&!result.fallback&&!busy&&<button type="button" className="ps-polish-primary" disabled={prepared.html===(sources||[]).map(x=>x.html).join('')&&!prepared.charts.length&&!prepared.heading&&!prepared.sections} onClick={confirm}>应用到正文</button>}</footer>
 </dialog>;
}
