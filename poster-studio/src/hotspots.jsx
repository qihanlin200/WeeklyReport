import React,{useEffect,useId,useRef,useState} from 'react';
import {escapeHTML} from './model';
import {mergeHistory} from './hotspot-history';
function Icon({name='spark'}){
 const paths={spark:<><path d="m12 3 2.8 6.2L21 12l-6.2 2.8L12 21l-2.8-6.2L3 12l6.2-2.8Z"/><path d="M20 2v4m-2-2h4"/></>,search:<><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>,refresh:<><path d="M20 7v5h-5M4 17v-5h5"/><path d="M6 7a7 7 0 0 1 12-1l2 3M4 15l2 3a7 7 0 0 0 12-1"/></>,external:<path d="M14 3h7v7m0-7L10 14M10 3H4v17h17v-6"/>,close:<path d="m6 6 12 12M18 6 6 18"/>};
 return <svg viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>;
}
function dates(){const end=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());return {start:new Date(Date.parse(end)-13*86400000).toISOString().slice(0,10),end}}
const categories={standard:'标准组织',government:'政府机构',operator:'运营商',vendor:'通信厂商'};
function LivePreview({stream}){
 if(!stream)return null;
 const settled=['checked','error','cancelled'].includes(stream.state),pending=settled?'本批未生成完整内容':'正在生成…';
 const state=stream.state==='checked'?`已校验 · 通过 ${stream.accepted||0} 条`:stream.state==='error'?'生成未完成':stream.state==='cancelled'?'已取消':'实时生成';
 return <section className="ps-ai-live" aria-label="实时生成预览"><div className="ps-ai-live-head"><strong>第 {stream.round||1} 轮 · 第 {stream.batch||1} 批 · {state}</strong><span>已接收 {stream.characters} 字符 · 过程草稿，以精选结果为准</span></div>{stream.items?.length?stream.items.map((item,i)=><article className="ps-ai-live-card" key={stream.batchId+'-'+i}><div className="ps-ai-meta"><span className="ps-ai-tag">{categories[item.category]||'来源类别生成中'}</span>{item.aiRelated&&<span className="ps-ai-tag ai">AI 网元相关</span>}<span>{[item.agency,item.date].filter(Boolean).join(' · ')||pending}</span></div><h4>{item.title||pending}</h4><p>{item.summary||pending}</p><div className="ps-ai-live-insight"><b>核心变化</b><p>{item.change||pending}</p></div><div className="ps-ai-live-insight amber"><b>影响研判</b><p>{item.impact||pending}</p></div><p className="ps-ai-live-link">{item.url?<a href={item.url} target="_blank" rel="noreferrer">↗ 官方原文 · 查看详情</a>:<span>原文链接生成中</span>}</p></article>):<p className="ps-ai-live-wait">{settled?'本批未返回可预览正文。':'模型正在准备正文，收到内容后将在此逐步显示…'}</p>}{stream.error&&<p className="ps-ai-history-error">{stream.error}</p>}</section>;
}
function SearchHistory({history}){
 if(!history.searches.length&&!history.generations.length)return null;
 const statuses={queued:'等待搜索',running:'正在搜索',done:'检索完成',error:'搜索失败',cancelled:'已取消'};
 return <details open className="ps-ai-history"><summary>搜索与生成记录 <span>{history.searches.length} 组搜索词 · {history.generations.length} 批生成内容</span></summary><div className="ps-ai-query-list">{history.searches.map(query=><details key={query.id} className="ps-ai-query"><summary><span className="ps-ai-query-status">第 {query.round} 轮 · {statuses[query.status]||query.status}</span><span className="ps-ai-query-text">{query.query}</span><small>{query.sources?.length||0} 个结果</small></summary>{query.error&&<p className="ps-ai-history-error">{query.error}</p>}{query.sources?.length?<ol>{query.sources.map((source,i)=><li key={source.url+'-'+i}><a href={source.url} target="_blank" rel="noreferrer">{source.title}</a><small>{source.official?'官方来源候选':'其他来源，未纳入官方候选'}</small></li>)}</ol>:<p className="ps-ai-query-empty">{query.status==='done'?'本组未返回搜索结果':'尚无搜索结果'}</p>}</details>)}</div>{history.generations.map(stream=><LivePreview key={stream.batchId} stream={stream}/>)}</details>;
}

export function Hotspots({host,insert,autoOpen=false,onClose,initialReport,initialState}){
 const [open,O]=useState(autoOpen),[busy,B]=useState(false),[error,E]=useState(initialState?.error||''),[report,R]=useState(()=>initialState?.report|| (initialReport?{...initialReport,items:initialReport.items.map(r=>({...r,selected:true}))}:null)),[editing,V]=useState(initialState?.editing??null),[history,H]=useState(initialState?.history||{searches:[],generations:[]}),[progress,P]=useState(initialState?.progress||null);
 const current=useRef(0),job=useRef(null),delay=useRef(),wake=useRef(),modal=useRef(),scroll=useRef(),follow=useRef(true),titleId=useId();
 useEffect(()=>()=>{current.current++;clearTimeout(delay.current);wake.current?.();if(job.current&&host)host({action:'cancel',jobId:job.current}).catch(()=>{})},[host]);
 useEffect(()=>{if(open&&modal.current&&!modal.current.open){modal.current.showModal();if(scroll.current)scroll.current.scrollTop=initialState?.scrollTop||0}},[open]);
 useEffect(()=>{if(busy&&follow.current&&scroll.current)scroll.current.scrollTop=scroll.current.scrollHeight},[busy,progress?.stream?.characters,progress?.stream?.batchId]);
 async function generate(){
  if(busy)return;
  if(!host)return E('请先选择一个 DSH 会话和模型，确认联网搜索可用后重试。');
  const token=++current.current;B(true);E('');V(null);P(null);follow.current=true;
  try{
   const task=await host({action:'start'});if(token!==current.current){host({action:'cancel',jobId:task.jobId}).catch(()=>{});return}
   job.current=task.jobId;
   while(token===current.current){
    const result=await host({action:'status',jobId:task.jobId});
    if(token!==current.current)return;
    if(result.progress){P(result.progress);H(old=>mergeHistory(old,result.progress.history||{generations:result.progress.stream?[result.progress.stream]:[]}))}
    if(result.status==='error')throw Error(result.error);
    if(result.status==='done'){
     R({...result.value,items:result.value.items.map(r=>({...r,selected:true}))});if(result.value.history)H(old=>mergeHistory(old,result.value.history));job.current=null;return;
    }
    await new Promise(resolve=>{wake.current=resolve;delay.current=setTimeout(resolve,400)});
   }
  }catch(e){if(token===current.current)E(e.message)}finally{if(token===current.current)B(false)}
 }
 function cancelledHistory(old){return {searches:old.searches.map(r=>['queued','running'].includes(r.status)?{...r,status:'cancelled'}:r),generations:old.generations.map(r=>!r.state||r.state==='streaming'?{...r,state:'cancelled'}:r)}}
 function cancel(){H(cancelledHistory);current.current++;clearTimeout(delay.current);wake.current?.();if(job.current)host?.({action:'cancel',jobId:job.current}).catch(()=>{});job.current=null;B(false)}
 function close(){const state={report,editing,history:cancelledHistory(history),progress,error,scrollTop:scroll.current?.scrollTop||0};cancel();modal.current?.close();O(false);onClose?.(state)}
 function patch(i,k,value){R(old=>({...old,items:old.items.map((r,n)=>n===i?{...r,[k]:value}:r)}))}
 function confirm(){
  const rows=report.items.filter(r=>r.selected);if(!rows.length||busy)return;
  const html='<p><strong>6G 热点讯息 · '+escapeHTML(report.start)+' 至 '+escapeHTML(report.end)+'</strong></p>'+rows.map(r=>'<h3>'+escapeHTML(r.title)+'</h3><p>'+escapeHTML(r.agency)+' · '+escapeHTML(r.date)+'</p><p>'+escapeHTML(r.summary)+'</p><p><strong>核心变化</strong> '+escapeHTML(r.change)+'</p><p><strong>影响研判</strong> '+escapeHTML(r.impact)+'</p><p><a href="'+escapeHTML(r.url)+'">官方原文</a></p>').join('');
  insert(html,{...report,items:rows});close();
 }
 const range=report&&!busy?report:dates(),selected=report?.items.filter(r=>r.selected).length||0;
 return <>
 {!autoOpen&&<button type="button" className="ps-hotspot-trigger" onClick={()=>O(true)}>AI 热点讯息</button>}
 {open&&<dialog ref={modal} className="ps-hotspot" aria-labelledby={titleId} onCancel={e=>{e.preventDefault();e.stopPropagation();close()}} onMouseDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
 <header className="ps-ai-head"><span className="ps-ai-spark"><Icon/></span><div><h2 id={titleId}>AI 热点讯息</h2><p>从全球官方动态中，发现与 6G 项目相关的变化</p></div><button type="button" className="ps-ai-close" aria-label="关闭热点预览" onClick={close}><Icon name="close"/></button></header>
 <div className="ps-ai-scope"><div className="ps-ai-scope-row"><div><div className="ps-ai-eyebrow">搜索范围</div><div className="ps-ai-date">{range.start.replaceAll('-','.')} — {range.end.replaceAll('-','.')} <small>{initialReport?'编辑已插入资讯':'过去 14 天'}</small></div></div><button type="button" className="ps-ai-primary" disabled={busy} onClick={generate}><Icon name={report?'refresh':'search'}/>{busy?'正在搜索…':report?'重新搜索':'搜索并生成'}</button></div><div className="ps-ai-chips"><span className="ps-ai-chip focus">✧ 重点关注 AI 网元</span><span className="ps-ai-chip">官方渠道优先</span><span className="ps-ai-chip">精选至多 5 条</span><span className="ps-ai-priority">标准 / 政策 → 运营商 → 友商技术</span></div></div>
 <main ref={scroll} className="ps-ai-scroll" aria-busy={busy} onScroll={e=>{const n=e.currentTarget;follow.current=n.scrollHeight-n.scrollTop-n.clientHeight<70}}>
 {error&&<div className="ps-ai-error" role="alert"><b>未能完成搜索</b><p>{error}</p><button type="button" onClick={generate}>重试搜索</button></div>}
 {busy?<div className="ps-ai-state ps-ai-working" role="status"><span className="ps-ai-orbit"><Icon name="search"/></span><h3>正在检索官方动态</h3><p>围绕 AI 网元筛选相关讯息，核对日期与原文依据</p><div className="ps-ai-steps"><div><span>✓</span><b>确定搜索范围<small>近 14 天 · 标准组织、政府机构、运营商及通信厂商</small></b></div><div className="active"><span className="ps-ai-spin"><Icon name="refresh"/></span><b>检索官方原文并生成摘要<small>{progress?.stage==='search'?'正在搜索官方来源':progress?.stage==='read'?'正在读取与核对原文':progress?.stage==='model'?'正在分批提炼概要、核心变化与影响':'使用当前 DSH 会话的模型与联网能力处理'}</small></b></div><div className="pending"><span>3</span><b>预览与编辑精选讯息<small>完成后可核对来源、修改内容，再插入周报正文</small></b></div></div><p className="ps-ai-hint">{progress?.stats?`官方候选 ${progress.stats.candidates} 篇 · 原文读取成功 ${progress.stats.readOK} 篇 · 已通过校验 ${progress.stats.accepted} 条`:'官方信息不足 5 条时，仅保留可验证条目。'}</p></div>:report?<>
 <div className="ps-ai-result-head"><strong>精选讯息 <small>{report.items.length} 条 · 可编辑后插入</small></strong><label><input type="checkbox" aria-label="全选讯息" checked={report.items.length>0&&selected===report.items.length} ref={node=>{if(node)node.indeterminate=selected>0&&selected<report.items.length}} onChange={e=>{const checked=e.target.checked;R(old=>({...old,items:old.items.map(r=>({...r,selected:checked}))}))}}/>全选</label></div>
 {report.notes&&<div className="ps-ai-note">{report.notes}</div>}{report.diagnostics&&<details className="ps-ai-diagnostics"><summary>查看本轮检索情况</summary><p>搜索成功 {report.diagnostics.searchOK} / {report.diagnostics.queries} 组；官方候选 {report.diagnostics.candidates} 篇；原文读取成功 {report.diagnostics.readOK} 篇、未成功 {report.diagnostics.readFailed} 篇；模型处理成功 {report.diagnostics.modelOK} 批、失败 {report.diagnostics.modelFailed} 批。{report.diagnostics.round&&<>检索轮次 {report.diagnostics.round}；日期不符 {report.diagnostics.rejectedDate||0} 条、引用未通过 {report.diagnostics.rejectedQuote||0} 条、字段无效 {report.diagnostics.rejectedFields||0} 条（含复核次数）。</>}</p></details>}
 {!report.items.length&&<div className="ps-ai-empty"><Icon name="search"/><h3>暂无符合条件的官方讯息</h3><p>可稍后重新搜索，或通过导入添加已核实的资讯。</p></div>}
 {report.items.map((r,i)=><article className={'ps-ai-card'+(r.selected?' selected':'')} key={r.url+'-'+i}>
 <div className="ps-ai-card-head"><input type="checkbox" aria-label={'选入讯息 '+(i+1)} checked={r.selected} onChange={e=>patch(i,'selected',e.target.checked)}/><div className="ps-ai-card-main"><div className="ps-ai-meta"><span className="ps-ai-tag">{categories[r.category]||'官方资讯'}</span>{r.aiRelated&&<span className="ps-ai-tag ai">AI 网元相关</span>}<span>{r.agency} · {r.date}</span></div><h3>{r.title}</h3><p>{r.summary}</p></div><span className="ps-ai-number">{String(i+1).padStart(2,'0')}</span></div>
 {editing===i?<div className="ps-ai-edit">{[['title','标题'],['summary','概要'],['change','核心变化'],['impact','影响研判']].map(([k,n])=><label key={k}>{n}{k==='title'?<input aria-label={'编辑'+n} value={r[k]} onChange={e=>patch(i,k,e.target.value)}/>:<textarea aria-label={'编辑'+n} rows={3} value={r[k]} onChange={e=>patch(i,k,e.target.value)}/>}</label>)}</div>:<div className="ps-ai-detail"><div><span>核心变化</span><p>{r.change}</p></div><div><span className="amber">影响研判</span><p>{r.impact}</p></div></div>}
 <div className="ps-ai-card-foot"><a href={r.url} target="_blank" rel="noreferrer"><Icon name="external"/>官方原文</a><button type="button" className="ps-ai-edit-toggle" onClick={()=>V(editing===i?null:i)}>{editing===i?'完成编辑':'编辑内容'}</button></div>
 <details className="ps-ai-evidence"><summary>查看事实依据</summary><blockquote>{r.quote||'暂无原文摘录，请查看官方原文。'}</blockquote></details>
 </article>)}
 </>:!error&&<div className="ps-ai-state ps-ai-empty"><span className="ps-ai-orbit"><Icon name="search"/></span><h3>发现最近两周的 6G 关键变化</h3><p>优先检索官方来源，提炼概要、核心变化与影响研判。<br/>生成后可逐条核对、编辑并插入正文。</p><button type="button" className="ps-ai-primary" onClick={generate}>搜索并生成</button></div>}
 <SearchHistory history={history}/>
 </main>
 <footer className="ps-ai-footer"><div className="ps-ai-selection">{!busy&&report?<><b>已选 {selected} 条讯息</b><small>将插入当前正文光标位置</small></>:<small>{busy?'搜索期间可随时取消':'由当前 DSH 会话提供搜索与生成能力'}</small>}</div><div className="ps-ai-footer-actions"><button type="button" className="ps-ai-primary" onClick={busy?cancel:close}>{busy?'取消搜索':'取消'}</button>{!busy&&report&&<button type="button" className="ps-ai-primary" disabled={!selected} onClick={confirm}>插入正文 <Icon name="external"/></button>}</div></footer>
 </dialog>}
 </>;
}
