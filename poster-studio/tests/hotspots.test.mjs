import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateBatch,research,evidenceExcerpt,windowDates,installHotspots} from '../hotspots.js';
const signal=()=>new AbortController().signal,route={provider:'test',model:'test'},dates=windowDates();
function llm(emit){return {prepareCall:async config=>({config,stream:opts=>emit(opts)})}}
function* chunks(value){yield {type:'text-delta',index:0,text:JSON.stringify(value)};yield {type:'finish',reason:{kind:'stop'}}}
function rows(options){const text=options.messages[0].content[0].text;const sources=JSON.parse(text.split('官方原文资料\n')[1]);return sources.map(s=>({sourceId:s.id,title:s.title,agency:'机构',date:dates.end,summary:'概要',change:'变化',impact:'研判',quote:s.text.slice(0,40),aiRelated:true}))}
const web={search:async()=>({sources:Array.from({length:8},(_,i)=>({url:'https://www.itu.int/news/'+i,title:'标题'+i}))}),fetch:async({url})=>({url,statusCode:200,body:{content:('6G AI network official evidence '+url+' ').repeat(350)}})};
test('preserves model failure code, status and safe message',async()=>{
 const adapter=llm(function*(){yield {type:'finish',reason:{kind:'error',failure:{code:'RATE_LIMIT',status:429,message:'Too many requests'}}}});
 await assert.rejects(generateBatch(adapter,route,'s','','',[],signal()),e=>e.code==='RATE_LIMIT'&&e.status===429&&e.message.includes('Too many requests'));
});
test('supports final text blocks without deltas, avoids duplication with deltas',async()=>{
 for(const deltas of [false,true]){
  const adapter=llm(function*(){if(deltas)yield {type:'text-delta',index:0,text:'{"items":[]}' };yield {type:'block-end',index:0,block:{type:'text',text:'{"items":[]}'}};yield {type:'finish',reason:{kind:'stop'}}});
  assert.equal(await generateBatch(adapter,route,'s','','',[],signal()),'{"items":[]}');
 }
});
test('rejects truncation and malformed JSON explicitly',async()=>{
 const adapter=llm(function*(){yield {type:'finish',reason:{kind:'max-tokens'}}});
 await assert.rejects(generateBatch(adapter,route,'s','','',[],signal()),e=>e.code==='MAX_TOKENS');
 await assert.rejects(generateBatch(llm(function*(){yield {type:'text-delta',text:'broken'}}),route,'s','','',[],signal()),e=>e.code==='INVALID_JSON');
});
test('batches original pages, caps input and retains valid results',async()=>{
 let calls=0;const progress=[];
 const adapter=llm(function*(opts){calls++;const data=JSON.parse(opts.messages[0].content[0].text.split('官方原文资料\n')[1]);assert(data.length<=4);assert(data.every(s=>s.text.length<=6000));yield* chunks({items:rows(opts)})});
 const result=await research({web,llm:adapter},{model:{current:()=>route},session:{id:'s'}},signal(),p=>progress.push(p));
 assert.equal(result.items.length,5);assert.equal(calls,2);assert.equal(result.diagnostics.readOK,8);assert(progress.some(p=>p.stage==='model'));
});
test('retry transient failure then succeed without repeating web searches',async()=>{
 let attempts=0;
 const adapter=llm(function*(opts){if(!attempts++){yield {type:'finish',reason:{kind:'error',failure:{code:'NETWORK',message:'connection reset'}}};return}yield* chunks({items:rows(opts)})});
 const result=await research({web,llm:adapter},{model:{current:()=>route},session:{id:'s'}},signal());assert.equal(result.items.length,5);assert.equal(attempts,3);
});
test('authentication failure reports original reason and stops further batches',async()=>{
 let calls=0;const adapter=llm(function*(){calls++;yield {type:'finish',reason:{kind:'error',failure:{code:'AUTH',status:401,message:'Key invalid'}}}});
 await assert.rejects(research({web,llm:adapter},{model:{current:()=>route},session:{id:'s'}},signal()),/AUTH.*401.*Key invalid/);assert.equal(calls,1);
});
test('partial batch failure preserves successful batches with accurate warning',async()=>{
 let calls=0;const adapter=llm(function*(opts){if(!calls++){yield {type:'finish',reason:{kind:'error',failure:{code:'REJECTED',message:'request rejected'}}};return}yield* chunks({items:rows(opts)})});
 const result=await research({web,llm:adapter},{model:{current:()=>route},session:{id:'s'}},signal());assert.equal(result.items.length,5);assert.equal(result.diagnostics.modelFailed,1);assert.match(result.notes,/补充检索/);assert.equal(result.diagnostics.round,2);
});
test('cancel aborts retry promptly',async()=>{
 const controller=new AbortController();const adapter=llm(function*(){controller.abort(Error('用户取消'));yield {type:'finish',reason:{kind:'aborted',failure:{code:'ABORTED',message:'cancel'}}}});
 await assert.rejects(generateBatch(adapter,route,'s','','',[],controller.signal),/用户取消/);
});
test('excerpt keeps relevant original passages within budget',()=>{const text='header '.repeat(250)+'6G AI agent research '+ 'details '.repeat(2000);assert(evidenceExcerpt(text).includes('6G AI agent research'));assert(evidenceExcerpt(text).length<=6000)});
test('supplemental searches fill five without mandatory AI keywords',async()=>{
 let queries=0;
 const service={search:async({query})=>{queries++;const count=queries<=4?1:5;return {sources:Array.from({length:count},(_,i)=>({url:'https://www.itu.int/supplement/'+i,title:'独立事件'+i}))}},fetch:web.fetch};
 const result=await research({web:service,llm:llm(function*(opts){yield* chunks({items:rows(opts)})})},{model:{current:()=>route},session:{id:'s'}},signal());
 assert.equal(result.items.length,5);assert.equal(queries,12);assert.equal(result.diagnostics.round,2);
});
test('quotation validation tolerates whitespace but rejects invented punctuation',async()=>{
 const {checkResult}=await import('../hotspots.js');const source={id:'a',url:'https://www.itu.int/a',category:'standard',text:'Official evidence contains a new\n network function update'};
 const item={sourceId:'a',title:'更新',agency:'机构',date:dates.end,summary:'概要',change:'变化',impact:'研判',quote:'Official evidence contains a new network function update'};
 assert.equal(checkResult(JSON.stringify({items:[item]}),[source],dates).items.length,1);
 assert.equal(checkResult(JSON.stringify({items:[{...item,quote:item.quote+'.'}]}),[source],dates).rejected.quote,1);
});
test('invalid quotation is re-extracted once from remaining sources',async()=>{
 let calls=0;const adapter=llm(function*(opts){const items=rows(opts);if(!calls++)for(const item of items)item.quote+=' invented';yield* chunks({items})});
 const result=await research({web,llm:adapter},{model:{current:()=>route},session:{id:'s'}},signal());assert.equal(result.items.length,5);assert.equal(calls,3);assert.equal(result.diagnostics.rejectedQuote,4);
});
test('two rounds never fill with out-of-window events',async()=>{
 const adapter=llm(function*(opts){yield* chunks({items:rows(opts).map(r=>({...r,date:'2020-01-01'}))})});
 const result=await research({web,llm:adapter},{model:{current:()=>route},session:{id:'s'}},signal());assert.equal(result.items.length,0);assert(result.diagnostics.rejectedDate>=8);assert.equal(result.diagnostics.round,2);
});
test('search service failures stay errors rather than zero-news success',async()=>{
 const service={search:async()=>{throw Error('Search service offline')},fetch:web.fetch};
 await assert.rejects(research({web:service,llm:llm(function*(){})},{model:{current:()=>route},session:{id:'s'}},signal()),/搜索阶段失败.*Search service offline/);
});
test('uses DSH default output configuration and emits previews before completion',async()=>{
 let resume;const gate=new Promise(r=>resume=r),progress=[];let request;
 const adapter={prepareCall:async config=>{
  assert(!Object.hasOwn(config,'maxTokens'));
  return {config:{...config,maxTokens:16384},stream:async function*(opts){
   request=opts;
   yield {type:'text-delta',index:0,text:'{"items":[{"sourceId":"x","title":"流式标题","summary":"第一段'};
   await gate;
   yield {type:'text-delta',index:0,text:'，第二段"}]}'};
   yield {type:'finish',reason:{kind:'stop'}};
  }};
 }};
 const task=generateBatch(adapter,route,'s','','',[{id:'x',category:'standard',text:'official'}],signal(),p=>progress.push(p));
 await new Promise(r=>setImmediate(r));assert.equal(progress.at(-1).items[0].summary,'第一段');assert.equal(request.maxTokens,16384);resume();await task;assert.equal(progress.at(-1).items[0].summary,'第一段，第二段');
});
test('stream preview handles escaped quotes, brackets and incomplete Unicode',async()=>{
 const {streamPreview}=await import('../hotspots.js');
 const text=JSON.stringify({items:[{title:'包含 "引号" 与 {括号}',summary:'换行\n内容'},{title:'第二条'}]});
 const items=streamPreview(text,[]);assert.equal(items[0].title,'包含 "引号" 与 {括号}');assert.equal(items[0].summary,'换行\n内容');assert.equal(items[1].title,'第二条');
 assert.equal(streamPreview('{"items":[{"title":"partial\\u4e',[])[0].title,'partial');
});
test('cancellation does not publish late streamed text',async()=>{
 const controller=new AbortController(),progress=[];
 const adapter=llm(async function*(){yield {type:'text-delta',text:'{"items":[{"title":"before"'};controller.abort(Error('用户取消'));yield {type:'text-delta',text:',"summary":"late"}]}'};});
 await assert.rejects(generateBatch(adapter,route,'s','','',[],controller.signal,p=>progress.push(p)),/用户取消/);assert(!progress.some(p=>p.items.some(item=>item.summary==='late')));
});
test('retains queries, sources and every generated batch in progress and final results',async()=>{
 const updates=[];const result=await research({web,llm:llm(function*(opts){yield* chunks({items:rows(opts)})})},{model:{current:()=>route},session:{id:'s'}},signal(),p=>updates.push(p));
 assert.equal(result.history.searches.length,4);assert(result.history.searches.every(r=>r.status==='done'&&r.sources.length===8));assert.equal(result.history.generations.length,2);assert(result.history.generations.every(r=>r.state==='checked'));assert(result.history.generations[0].items[0].title);assert.equal(updates.at(-1).history.generations.length,2);
});
test('supplemental retrieval retains first-round search and generation history',async()=>{
 let n=0;const service={search:async()=>({sources:Array.from({length:++n<=4?1:5},(_,i)=>({url:'https://www.itu.int/history/'+i,title:'事件'+i}))}),fetch:web.fetch};
 const result=await research({web:service,llm:llm(function*(opts){yield* chunks({items:rows(opts)})})},{model:{current:()=>route},session:{id:'s'}},signal());assert.equal(result.history.searches.length,12);assert(result.history.generations.some(r=>r.round===1));assert(result.history.generations.some(r=>r.round===2));
});
test('client history merges changing batches without deleting earlier content',async()=>{
 const {mergeHistory}=await import('../src/hotspot-history.js');let history={searches:[],generations:[]};history=mergeHistory(history,{searches:[{id:'q1',query:'first query'}],generations:[{batchId:'b1',characters:10,items:[{title:'first'}]}]});history=mergeHistory(history,{searches:[{id:'q2',query:'second query'}],generations:[{batchId:'b2',characters:3,items:[{title:'second'}]}]});history=mergeHistory(history,{generations:[{batchId:'b2',characters:20,items:[{title:'second updated'}]}]});assert.equal(history.searches.length,2);assert.equal(history.generations.length,2);assert.equal(history.generations[0].items[0].title,'first');assert.equal(history.generations[1].characters,20);assert.equal(mergeHistory(history,{}).generations.length,2);
});
