import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {runPolish,validatePolish,polishRules,installPolish} from '../polish.js';
const input={mode:'polish',addCharts:true,title:'研发进展',items:[{id:'p1',kind:'text',text:'接口冻结计划于2026-12-20完成，已交付3组日志。',links:[]},{id:'t1',kind:'locked',text:'原始表格：任务A 2026-12-20 至 2026-12-25'}]};
const valid={items:[{id:'p1',html:'<p><strong>接口冻结</strong>计划于2026-12-20完成，3组日志已交付。</p>'}],charts:[],notes:['突出交付物，保留计划状态'],warnings:[]};
const controller=()=>new AbortController();
test('loads the actual skill and its layout, chart and output rules',async()=>{const files=['SKILL.md','references/layout.md','references/charts.md','references/output.md'];const expected=(await Promise.all(files.map(path=>readFile(new URL('../../skills/weekly-report-polish/'+path,import.meta.url),'utf8')))).join('\n\n');assert.equal(await polishRules(),expected)});
test('accepts factual text formatting and retains protected blocks',()=>{const out=validatePolish(JSON.stringify({...valid,items:[...valid.items,{id:'t1',html:'<p>替换表格</p>'}]}),input);assert.equal(out.items.length,1);assert.match(out.warnings.join(''),/受保护/)});
test('rejects number, unit and date mutation',()=>{for(const html of ['<p>接口冻结计划于2026-12-21完成，已交付3组日志。</p>','<p>接口冻结计划于2026-12-20完成，已交付4组日志。</p>']){assert.equal(validatePolish(JSON.stringify({items:[{id:'p1',html}]}),input).items.length,0)}const units={...input,items:[{id:'u',kind:'text',text:'距离12米',links:[]}]};assert.equal(validatePolish(JSON.stringify({items:[{id:'u',html:'<p>距离12公里</p>'}]}),units).items.length,0)});
test('format-only mode preserves wording, permits bold and lists',()=>{const source={mode:'format',items:[{id:'a',kind:'text',text:'接口字段已明确',links:[]}]};assert.equal(validatePolish(JSON.stringify({items:[{id:'a',html:'<ul><li><strong>接口字段</strong>已明确</li></ul>'}]}),source).items.length,1);assert.equal(validatePolish(JSON.stringify({items:[{id:'a',html:'<p>接口字段已经全部完成</p>'}]}),source).items.length,0)});
test('preserves direct quotes and rejects scripts, fake embeds and new links',()=>{const source={mode:'polish',items:[{id:'a',kind:'text',text:'原文“研究阶段”',links:[]}]};for(const html of ['<p>原文“已批准”</p>','<script>alert(1)</script>','<p data-news-card="{}">原文“研究阶段”</p>','<p><a href="https://evil.example">原文“研究阶段”</a></p>'])assert.equal(validatePolish(JSON.stringify({items:[{id:'a',html}]}),source).items.length,0)});
test('news cards update only four editable fields',()=>{const source={mode:'polish',items:[{id:'n',kind:'news',text:'news',fields:{title:'6G进展',summary:'研究中',change:'范围更新',impact:'研判：跟踪',agency:'机构',date:'2026-12-13',url:'https://www.itu.int'}}]};const output=validatePolish(JSON.stringify({items:[{id:'n',fields:{title:'6G研究进展',summary:'仍处研究中',change:'研究范围更新',impact:'研判：持续跟踪',agency:'伪造机构'}}]}),source);assert.equal(output.items.length,1);assert(!('agency' in output.items[0].fields))});
test('accepts native chart only with traceable task names and complete dates',()=>{const chart={type:'gantt',title:'排期',sourceIds:['t1'],rows:[{name:'任务A',start:'2026-12-20',end:'2026-12-25'}]};assert.equal(validatePolish(JSON.stringify({items:[],charts:[chart]}),input).charts[0].ready,true);assert.equal(validatePolish(JSON.stringify({items:[],charts:[{...chart,rows:[{name:'任务B',start:'2026-12-20',end:'2026-12-25'}]}]}),input).charts[0].ready,false);assert.equal(validatePolish(JSON.stringify({items:[],charts:[{...chart,type:'bar'}]}),input).charts[0].ready,false)});
test('streams text before completion, uses selected route without hard token limit',async()=>{let release;const gate=new Promise(r=>release=r),updates=[];const llm={prepareCall:async config=>{assert.deepEqual(config,{provider:'current-provider',model:'current-model'});return {config,stream:async function*(options){assert.match(options.system,/skill rules/);yield {type:'text-delta',text:'{"items":[{"id":"p1","html":"<p>接口冻结'};await gate;yield {type:'text-delta',text:'计划于2026-12-20完成，已交付3组日志。</p>"}],"charts":[],"notes":[],"warnings":[]}'};yield {type:'finish',reason:{kind:'stop'}}}}}};const task=runPolish(llm,{model:{current:()=>({provider:'current-provider',model:'current-model'})},session:{id:'s'}},input,controller().signal,p=>updates.push(p),'skill rules');await new Promise(r=>setImmediate(r));assert.match(updates[0].text,/接口冻结/);release();const result=await task;assert.equal(result.items.length,1)});
test('job capability is available and unknown/cross-session jobs fail explicitly',async()=>{let handler;installPolish({effect(){},commands:{register(c){handler=c.handler}}});const agent={session:{id:'a'}};const caps=await handler({agent,rawInput:'{"action":"capabilities"}'});assert.equal(JSON.parse(caps.text).skill,'weekly-report-polish');const result=await handler({agent,rawInput:'{"action":"status","jobId":"unknown"}'});assert.equal(result.kind,'error')});
test('retains existing inline source links, including entity-escaped query parameters',()=>{const source={mode:'polish',items:[{id:'a',kind:'text',text:'官方公告',links:['https://www.itu.int/news?a=1&b=2']}]};assert.equal(validatePolish(JSON.stringify({items:[{id:'a',html:'<p>官方公告</p>'}]}),source).items.length,0);assert.equal(validatePolish(JSON.stringify({items:[{id:'a',html:'<p><a href="https://www.itu.int/news?a=1&amp;b=2">官方公告</a></p>'}]}),source).items.length,1);assert.equal(validatePolish(JSON.stringify({items:[{id:'a',html:'<p><a href=https://evil.example>官方公告</a></p>'}]}),source).items.length,0)});

test('accepts bounded presentation roles and falls back from arbitrary design values',()=>{for(const role of ['heading','body','lead','note']){const output=validatePolish(JSON.stringify({...valid,items:[{...valid.items[0],presentation:role}]}),input);assert.equal(output.items[0].presentation,role)}const output=validatePolish(JSON.stringify({...valid,items:[{...valid.items[0],presentation:'position:fixed'}]}),input);assert.equal(output.items[0].presentation,'body')});

test('rewrites actual section headings, removes numbering and enforces subtitle length',()=>{const source={...input,headings:[{id:'section1',title:'五、优秀实践',sub:'原副标题',text:'数据面性能调优，基线回归'}]};const raw=headings=>JSON.stringify({...valid,headings});const result=validatePolish(raw([{id:'section1',title:'⑤ 优秀实践',sub:'数据面性能调优与基线回归'}]),source);assert.equal(result.headings[0].title,'优秀实践');assert(result.headings[0].sub.length<=50);assert.equal(validatePolish(raw([{id:'section1',title:'优秀实践',sub:'长'.repeat(50)}]),source).headings[0].sub.length,50);assert.throws(()=>validatePolish(raw([{id:'section1',title:'优秀实践',sub:'长'.repeat(51)}]),source),/50字/);assert.throws(()=>validatePolish(raw([]),source),/完整/);const rejected=validatePolish(raw([{id:'section1',title:'优秀实践',sub:'吞吐提升99%'}]),source);assert.equal(rejected.headings[0].sub,'原副标题');assert.match(rejected.warnings.join(''),/99%/)});

test('heading check accepts equivalent decimal/unit notation and isolates unsupported claims',()=>{const source={...input,headings:[{id:'a',title:'一、指标',sub:'原始概述',text:'完成度89%，吞吐94 Gbps'}]};const out=validatePolish(JSON.stringify({...valid,headings:[{id:'a',title:'指标',sub:'完成度89.0%，吞吐94 gbps'}]}),source);assert.equal(out.headings[0].sub,'完成度89.0%，吞吐94 gbps');const bad=validatePolish(JSON.stringify({...valid,headings:[{id:'a',title:'指标',sub:'完成度99%，吞吐94Mbps'}]}),source);assert.equal(bad.headings[0].sub,'原始概述');assert.equal(bad.items.length,1);assert.match(bad.warnings.join(''),/99%/);assert.match(bad.warnings.join(''),/94Mbps/)});

const agent={model:{current:()=>({provider:'fixture',model:'test'})},session:{id:'s'}};
function scriptedPolish(responses,requests){
 return {async prepareCall(){return {async *stream(options){
  const payload=JSON.parse(options.messages[0].content[0].text);
  requests.push(payload);
  const reply=responses[requests.length-1];
  if(reply instanceof Error)throw reply;
  if(typeof reply==='string')yield {type:'text-delta',text:reply};
  else yield reply;
 }}}};
}
test('keeps the project identity on retry and rejects changed field labels',async()=>{
 const project={id:'rd-project-0',title:'Agent GW',part:'field',label:'目标'};
 const source={mode:'polish',items:[{id:'goal',kind:'text',text:'目标：30ms',project}]};
 const relabeled=validatePolish(JSON.stringify({items:[{id:'goal',html:'<p>进展：30ms</p>'}]}),source);
 assert.equal(relabeled.items.length,0);
 assert.match(relabeled.warnings[0],/字段名/);
 const requests=[];
 const llm=scriptedPolish([
  JSON.stringify({items:[]}),
  JSON.stringify({items:[{id:'goal',html:'<p><strong>目标：</strong>30ms</p>'}]})
 ],requests);
 const result=await runPolish(llm,agent,source,controller().signal,undefined,'rules');
 assert.deepEqual(requests.map(request=>request.items[0].project),[project,project]);
 assert.equal(result.items.length,1);
 assert.match(result.items[0].html,/目标/);
});
test('retries a failed request and truncated JSON, then returns the third attempt',async()=>{
 const requests=[],updates=[];
 const llm=scriptedPolish([new Error('fetch failed'),'{"items":[',JSON.stringify(valid)],requests);
 const result=await runPolish(llm,agent,input,controller().signal,p=>updates.push(p),'rules');
 assert.equal(requests.length,3);
 assert.deepEqual(result.items.map(x=>x.id),['p1']);
 assert.deepEqual(updates.filter(p=>p.stage==='retrying').map(p=>p.retry),[1,2]);
});
test('only re-requests missing text and headings, keeping valid text and protected images',async()=>{
 const requests=[];
 const source={...input,headings:[{id:'h',title:'研发',sub:'',text:input.items[0].text}],items:[
  ...input.items,{id:'p2',kind:'text',text:'回归测试进行中'},{id:'pic',kind:'locked',text:'架构截图'}
 ]};
 const llm=scriptedPolish([
  JSON.stringify(valid),
  JSON.stringify({items:[],headings:[{id:'h',title:'研发进展',sub:''}]}),
  JSON.stringify({items:[{id:'p2',html:'<p>回归测试进行中</p>'}]}),
 ],requests);
 const result=await runPolish(llm,agent,source,controller().signal,undefined,'rules');
 assert.deepEqual(requests.map(r=>r.items.map(i=>i.id)),[['p1','t1','p2','pic'],['p2'],['p2']]);
 assert.equal(requests[1].headings[0].id,'h');
 assert.deepEqual(requests[2].headings,[]);
 assert.deepEqual(result.items.map(x=>x.id),['p1','p2']);
 assert.equal(result.headings[0].title,'研发进展');
});
test('gives partial or original preview after exhausting both retries',async()=>{
 const source={...input,headings:[{id:'h',title:'研发',sub:'',text:''}]};
 const requests=[];
 const error={type:'finish',reason:{kind:'error',failure:{code:'HTTP',status:502}}};
 const partial=await runPolish(scriptedPolish([JSON.stringify(valid),error,error],requests),agent,source,controller().signal,undefined,'rules');
 assert.equal(requests.length,3);
 assert.equal(partial.items.length,1);
 assert.match(partial.warnings.join(''),/保留.*原有标题/);
 const fallbackRequests=[];
 const fallback=await runPolish(scriptedPolish([error,error,error],fallbackRequests),agent,source,controller().signal,undefined,'rules');
 assert.equal(fallbackRequests.length,3);
 assert.equal(fallback.fallback,true);
 assert.deepEqual(fallback.items,[]);
 assert.match(fallback.warnings[0],/已自动重试两次/);
});
test('cancellation stops retries immediately',async()=>{
 const requests=[],abort=controller();
 const llm=scriptedPolish(['{"items":['],requests);
 await assert.rejects(runPolish(llm,agent,input,abort.signal,p=>{
  if(p.stage==='retrying')abort.abort();
 },'rules'),{name:'AbortError'});
 assert.equal(requests.length,1);
});

function longReport(){
 const headings=[],items=[];
 for(let section=0;section<3;section++){
  const id='h'+section;
  const text='测试内容按期推进。'.repeat(240);
  headings.push({id,title:'测试进展',sub:'',text});
  items.push({id:'section-'+section,kind:'locked',protectedType:'section',sectionId:id,text:'测试进展'});
  items.push({id:'s'+section+'-block-0',kind:'text',text});
 }
 return {mode:'polish',items,headings};
}
function concurrentModel(reply){
 return {async prepareCall(){return {async *stream(options){
  const input=JSON.parse(options.messages[0].content[0].text);
  const result=await reply(input,options.signal);
  yield {type:'text-delta',text:JSON.stringify(result)};
 }}}};
}
const modelResult=input=>({
 items:input.items.filter(item=>item.kind==='text').map(item=>({id:item.id,html:'<p>'+item.text+'</p>'})),
 headings:input.headings?.map(heading=>({id:heading.id,title:heading.title,sub:heading.sub})),
});
test('long reports use bounded parallel batches, with original item and heading order in the preview',async()=>{
 let active=0,maxActive=0;
 const calls=[],updates=[];
 const llm=concurrentModel(async input=>{
  const index=calls.push(input)-1;
  maxActive=Math.max(maxActive,++active);
  await new Promise(resolve=>setTimeout(resolve,index===0?24:5));
  active--;
  return modelResult(input);
 });
 const report=longReport();
 const result=await runPolish(llm,agent,report,controller().signal,p=>updates.push(p),'rules');
 assert.equal(maxActive,2);
 assert.deepEqual(calls.map(input=>input.headings.map(h=>h.id)),[['h0'],['h1'],['h2']]);
 assert.deepEqual(result.items.map(item=>item.id),['s0-block-0','s1-block-0','s2-block-0']);
 assert.deepEqual(result.headings.map(h=>h.id),['h0','h1','h2']);
 assert.equal(updates.at(-1).completedBatches,3);
 assert.equal(result.fallback,false);
});
test('job deadline preserves a completed batch even when the model ignores cancellation',async()=>{
 const llm=concurrentModel(async input=>{
  if(input.headings[0].id!=='h0')return new Promise(()=>{});
  return modelResult(input);
 });
 const keepAlive=setTimeout(()=>{},500);
 try{
  const result=await runPolish(llm,agent,longReport(),controller().signal,undefined,'rules',{deadlineMs:60,requestMs:200});
  assert.equal(result.fallback,false);
  assert.deepEqual(result.items.map(item=>item.id),['s0-block-0']);
  assert.deepEqual(result.preserveItems.filter(id=>id.startsWith('s')&&!id.startsWith('section')),['s1-block-0','s2-block-0']);
  assert.match(result.warnings[0],/等待上限/);
 }finally{clearTimeout(keepAlive)}
});
test('a single stuck request times out and retries without overrunning the job',async()=>{
 let calls=0;
 const llm=concurrentModel(input=>++calls===1?new Promise(()=>{}):modelResult(input));
 const keepAlive=setTimeout(()=>{},500);
 try{
  const result=await runPolish(llm,agent,input,controller().signal,undefined,'rules',{deadlineMs:200,requestMs:20});
  assert.equal(calls,2);
  assert.equal(result.fallback,false);
  assert.deepEqual(result.items.map(item=>item.id),['p1']);
 }finally{clearTimeout(keepAlive)}
});

test('DSH applies separate default deadlines and accepts an updated running deadline',async()=>{
 let handler;
 const llm={prepareCall:()=>new Promise(()=>{})};
 installPolish({effect(){},get(){return llm},commands:{register(c){handler=c.handler}}});
 async function invoke(request){
  const reply=await handler({agent,rawInput:JSON.stringify(request)});
  assert.equal(reply.kind,'success',reply.text);
  return JSON.parse(reply.text);
 }
 for(const [scope,expected] of [['column',5],['report',10]]){
  const {jobId}=await invoke({action:'start',input:{...input,scope}});
  try{
   const initial=await invoke({action:'status',jobId});
   assert.equal(initial.timeoutMinutes,expected);
   const changed=await invoke({action:'set-timeout',jobId,timeoutMinutes:12});
   assert.equal(changed.timeoutMinutes,12);
   assert.equal((await invoke({action:'status',jobId})).timeoutMinutes,12);
   const invalid=await handler({agent,rawInput:JSON.stringify({action:'set-timeout',jobId,timeoutMinutes:0})});
   assert.equal(invalid.kind,'error');
  }finally{await invoke({action:'cancel',jobId})}
 }
});

test('rejects model changes that flatten native lists or remove an existing number marker',()=>{
 const source={mode:'polish',items:[
  {id:'first',kind:'text',text:'（一）配置已确认。',numberMarker:'（一）'},
  {id:'list',kind:'text',text:'复核参数\n提交回执\n',listItems:2}
 ]};
 const bad={items:[{id:'first',html:'<p>配置已确认。</p>'},{id:'list',html:'<p>复核参数，提交回执。</p>'}]};
 const failed=validatePolish(JSON.stringify(bad),source);
 assert.equal(failed.items.length,0);
 assert.match(failed.warnings.join(''),/编号.*列表/);
 const good={items:[{id:'first',html:'<p><strong>（一）</strong>配置已确认。</p>'},{id:'list',html:'<ol><li>复核参数</li><li>提交回执</li></ol>'}]};
 assert.equal(validatePolish(JSON.stringify(good),source).items.length,2);
});
