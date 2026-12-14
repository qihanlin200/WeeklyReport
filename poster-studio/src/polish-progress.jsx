import React,{useEffect,useState,useRef,useMemo} from 'react';
import {views} from './table-insights';
import {tableChoice} from './polish-client';

const stages=['识别内容','生成润色稿','核对事实','预览确认'];
const roleNames={heading:'子标题',body:'正文',lead:'摘要',metric:'关键指标',comparison:'数据对照',progress:'进展',action:'行动项',risk:'风险',person:'人员贡献',decision:'决策请求',insight:'技术洞察',note:'提示'};
function scopeNotes(sources){
 const types=[
  ['标准与技术洞察',/3GPP|ITU|标准提案|技术洞察|架构演进/i],
  ['核心网指标',/吞吐|时延|丢包|Mpps|Gbps|TPS|P95|P99/i],
  ['交付与排期',/联调|交付|里程碑|版本|排期|计划/],
  ['风险与依赖',/风险|阻塞|依赖|延期|待确认/],
  ['人员与曝光',/人才|贡献|分享|发言|曝光|参会/]
 ];
 const text=sources.map(s=>s.text).join('\n');
 const topics=types.filter(([,test])=>test.test(text)).map(([name])=>name);
 return topics.length?'原文识别 · '+topics.join('、'):'';
}
export function ProcessLog({sources,progress,result,busy,error,startedAt,connected}){
 const [seconds,setSeconds]=useState(0);
 useEffect(()=>{
  if(!busy)return;
  function tick(){setSeconds(Math.floor((Date.now()-startedAt)/1000))}
  tick();const id=setInterval(tick,1000);return()=>clearInterval(id);
 },[busy,startedAt]);
 const topics=useMemo(()=>scopeNotes(sources),[sources]);
 const stage=result?3:progress?.stage==='checking'?2:connected||progress?1:0;
 const editable=sources.filter(s=>s.kind!=='locked');
 const tables=sources.filter(s=>s.tablePlan);
 const received=editable.filter(s=>progress?.received?.includes(s.id));
 const log=useRef(null),follow=useRef(true);
 useEffect(()=>{if(log.current&&follow.current)log.current.scrollTop=log.current.scrollHeight},[received.length,connected,result,progress?.retry]);
 const steps=[`已识别 ${sources.filter(s=>s.protectedType==='section').length||1} 个栏目、${editable.length} 个文字或资讯区块、${tables.length} 张普通表格`];
 if(topics)steps.push(topics);
 for(const s of tables)steps.push(s.tablePlan.kind+' · 初选 '+views[s.tablePlan.options[0]]+' · '+s.tablePlan.reason);
 if(connected)steps.push('已提交至当前 DSH 模型');
 const batched=progress?.totalBatches>1;
 const batchStatus=batched?'已处理 '+progress.completedBatches+' / '+progress.totalBatches+' 批':'';
 if(batchStatus)steps.push(batchStatus);
 if(progress?.retry)steps.push('自动重试 '+progress.retry+' / '+progress.maxRetries+' · '+progress.retryReason);
 if(progress?.thinking)steps.push('模型已进入分析阶段');
 for(const s of received)steps.push('已接收区块 · '+s.text.trim().slice(0,36));
 if(result){
  const roles=[...new Set(result.items.map(i=>roleNames[i.presentation]||'资讯'))];
  steps.push('校验完成 · 采用 '+result.items.length+' 个区块的修改'+(roles.length?' · '+roles.join('、'):''));
  steps.push(...result.warnings);
 }
 const status=error?'本轮未完成':result?.fallback?'重试结束，已保留原文':result?'已生成预览':!connected?'连接润色服务':!progress?'等待模型输出':progress.stage==='retrying'?'正在自动重试 '+progress.retry+' / '+progress.maxRetries:progress.stage==='thinking'?'模型正在分析原文':batched?batchStatus:stage===2?'正在核对数字、状态和来源':'正在接收润色稿';
 return <details className="ps-process" open={busy}>
  <summary><strong role="status">{status}</strong><span>{seconds} 秒{progress?.characters?' · 已接收 '+progress.characters+' 字符':''}</span></summary>
  <ol>{stages.map((name,i)=><li key={name} className={i<stage||result?'done':stage===i&&!error?'active':''}><b>{i<stage||result?'✓':i+1}</b>{name}</li>)}</ol>
  <div className="ps-process-lines" ref={log} onScroll={e=>{const el=e.currentTarget;follow.current=el.scrollHeight-el.scrollTop-el.clientHeight<15}}>{steps.map((s,i)=><div key={i}>{s}</div>)}</div>
 </details>
}
export function TableOptions({sources,choices,setChoices,addCharts}){
 return sources.filter(s=>s.tablePlan).map((s,i)=>{
  const plan=s.tablePlan;
  return <div key={s.id} className="ps-polish-chart-note">
   <label>表 {i+1} · {plan.kind}　{plan.title}
    <select aria-label={'表 '+(i+1)+' 展示方式'} value={!addCharts&&tableChoice(s,choices)!=='plain'?'table':tableChoice(s,choices)} onChange={e=>setChoices({...choices,[s.id]:e.target.value})}>
     {[...plan.options,'plain'].map(v=><option key={v} value={v} disabled={!addCharts&&!['table','plain'].includes(v)}>{views[v]}</option>)}
    </select>
   </label>
   <p>{s.text.split('\n')[0].slice(0,80)} · {plan.reason}</p>
  </div>
 })
}
