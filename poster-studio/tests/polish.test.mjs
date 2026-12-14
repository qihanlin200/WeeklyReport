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
