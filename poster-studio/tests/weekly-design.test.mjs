import {test} from 'node:test';
import assert from 'node:assert/strict';
import {analyzeTable} from '../src/table-insights.js';
import {validatePolish,runPolish} from '../polish.js';

// Synthetic fixtures only. These values never feed templates or report output.
const view=grid=>analyzeTable(grid)?.options[0];
test('reads original units, precision and zeros without estimating missing values',()=>{
 const grid=[['网元','吞吐量（Gbps）'],['A','0'],['B','2.50']];
 const p=analyzeTable(grid);
 assert.equal(p.options[0],'column');
 assert.deepEqual(p.points.map(v=>v.raw),['0','2.50']);
 for(const value of ['','待测','12 Mbps','≥3','1-3','1.2.3','NaN'])assert.equal(view([grid[0],grid[1],['B',value]]),'table');
 assert.equal(view([...grid,['合计','2.50']]),'table');
 assert.equal(view([['网元','吞吐量','包长'],['A','1 Gbps','64'],['B','2 Gbps','128']]),'table');
});
test('a time series requires valid ordered dates, with spacing preserved',()=>{
 const grid=[['日期','时延(ms)'],['2026-01-01','2'],['2026-01-03','1'],['2026-01-09','3']];
 const p=analyzeTable(grid);
 assert.equal(p.options[0],'line');
 const [a,b,c]=p.points;
 assert.equal(c.x-b.x,3*(b.x-a.x));
 assert.notEqual(view(grid.slice(0,3)),'line');
 for(const d of ['2026-02-30','本周','2026-01-02','2026-01-03'])assert.equal(view([...grid.slice(0,3),[d,'1']]),'table');
});
test('composition requires a whole and radar requires an explicit scale',()=>{
 const shares=[['类别','占比'],['A','30%'],['B','70%']];
 assert.equal(view(shares),'donut');
 assert.equal(view([...shares,['C','1%']]),'table');
 const rows=[['a','25'],['b','50'],['c','75']];
 assert.equal(view([['维度','评分（百分制）'],...rows]),'radar');
 assert.notEqual(view([['维度','评分'],...rows]),'radar');
 assert.notEqual(view([['维度','评分（百分制）'],...rows,['d','110']]),'radar');
});
test('distinguishes KPI, aligned pairs, and explicit risk dimensions',()=>{
 assert.equal(view([['指标','实测值'],['时延','2 ms'],['吞吐','10 Gbps']]),'kpi');
 assert.equal(view([['指标','优化前','优化后'],['吞吐','1 Mpps','2 Mpps']]),'pair');
 assert.equal(view([['指标','优化前','优化后'],['吞吐','1 Mpps','2 Gbps']]),'table');
 assert.equal(view([['风险事项','概率','影响程度'],['A','中','低']]),'matrix');
 assert.equal(view([['风险事项','等级'],['A','高']]),'table');
});
test('rejects reassigned technical values, unit changes and status upgrades',()=>{
 for(const [text,after] of [['UPF 10 Gbps，SMF 20 Gbps','SMF 10 Gbps，UPF 20 Gbps'],['UPF 1 Mpps','UPF 1 Mbps'],['时延 1 ms，时延 2 ms','时延 2 ms，时延 1 ms'],['计划联调','已完成联调']]){
  const r=validatePolish(JSON.stringify({items:[{id:'a',html:'<p>'+after+'</p>'}]}),{mode:'polish',items:[{id:'a',kind:'text',text}]});
  assert.equal(r.items.length,0);
 }
});
test('rejects swapping dates across table rows even when both exist',()=>{
 const input={mode:'polish',addCharts:true,items:[{id:'t',kind:'locked',text:'A | 2026-01-01\nB | 2026-01-02'}]};
 const raw=start=>JSON.stringify({items:[],charts:[{type:'timeline',rows:[{name:'A',start}],sourceIds:['t']}]});
 assert.equal(validatePolish(raw('2026-01-02'),input).charts[0].ready,false);
 assert.equal(validatePolish(raw('2026-01-01'),input).charts[0].ready,true);
});
test('stream exposes only answer content and ends with verification; respects table opt-out',async()=>{
 const updates=[];
 const llm={prepareCall:async()=>({stream:async function*(){
  yield {type:'reasoning-delta',text:'excluded'};
  yield {type:'text-delta',text:'{"items":[{"id":"b","presentation":"person","html":"<p>参与交流</p>"}],"skipTables":["t","bogus"]}'};
 }})};
 const r=await runPolish(llm,{model:{current:()=>({provider:'fixture',model:'test'})},session:{id:'s'}},{mode:'polish',items:[{id:'b',kind:'text',text:'参与交流'},{id:'t',text:'表',kind:'locked',tablePlan:{kind:'指标对照'}}]},new AbortController().signal,p=>updates.push(p),'rules');
 assert.deepEqual(r.skipTables,['t']);
 assert.equal(r.items[0].presentation,'person');
 assert.equal(updates.at(-1).stage,'checking');
 assert.deepEqual(updates.at(-1).received,['b']);
 assert.doesNotMatch(JSON.stringify(updates),/excluded/);
});
