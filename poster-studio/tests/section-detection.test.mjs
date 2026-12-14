import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sectionCandidates,numberedTitle,groupedItem} from '../src/section-detection.js';
import {sameNumbering} from '../src/numbering.js';

const p=(text,options={})=>({type:'p',text,plain:text,html:'<p>'+text+'</p>',bold:false,size:11,...options});
const titles=(blocks,title=null)=>[...sectionCandidates(blocks,title,11)].map(b=>b.text);
const body=p('继续跟进测试结果。');

test('combines numbered headings, bold labels, larger labels and unstyled weekly topics',()=>{
 const title=p('项目周报',{bold:true,size:22});
 const input=[title,p('一、联调情况'),body,p('联合验收',{bold:true}),body,
  p('版本安排',{size:16}),body,p('生态推广进展'),{type:'table'},p('二、计划'),body];
 assert.deepEqual(titles(input,title),['一、联调情况','联合验收','版本安排','生态推广进展','二、计划']);
});
test('explicit headings coexist with inferred headings but nested items stay in their section',()=>{
 const input=[p('研发情况',{level:0}),p('1.1 测试',{bold:true}),p('（一）环境',{bold:true}),body,
  p('工作计划',{level:1,bold:true}),body,p('发版安排',{bold:true}),body,
  p('风险清单',{numLevel:1}),body,p('市场情况',{level:0})];
 assert.deepEqual(titles(input),['研发情况','发版安排','市场情况']);
});
test('keeps consecutive tasks, bullets, Word list items, metrics and metadata in the body',()=>{
 const input=[p('一、计划'),p('1、准备材料'),p('2、确认计划'),p('3、验证结果'),body,
  p('1. 研发进展',{numId:'3',numLevel:0,number:'1.'}),p('2. 风险清单',{numId:'3',numLevel:0,number:'2.'}),
  p('• 研发进展',{bullet:true,numLevel:0}),p('报告周期：本周',{bold:true}),p('10 Gbps'),p('2.1 Mpps'),body];
 assert.deepEqual(titles(input),['一、计划']);
 assert.equal(numberedTitle('6G核心网'),false);
});
test('spacing is for adjacent matching numbering families, excluding decimals',()=>{
 for(const [a,b] of [['①联调','②回归'],['1、计划','2、验收'],['（一）测试','（二）分析'],['1. 执行','2. 复盘']]){
  assert.ok(sameNumbering(a,b));
  assert.ok(groupedItem([p(a),p(b)],0));
 }
 for(const [a,b] of [['1.1 项目','1.2 计划'],['一、计划','1、执行'],['普通段落','②复盘'],['3.5 ms','4.5 ms']]){
  assert.equal(sameNumbering(a,b),false);
 }
});

test('recognizes bilingual unnumbered weekly headings with partially bold labels',()=>{
 const input=[
  p('本期导读  IN THIS ISSUE',{ruledHeading:true}),p('▪ 已确认联调计划'),
  p('关键数据看板KEY METRICS',{ruledHeading:true}),{type:'table'},
  p('一、生态快线ECOSYSTEM',{ruledHeading:true}),p('● 设备适配',{bold:true}),body,
  p('专题进展WORK STREAM',{ruledHeading:true}),body,
  p('业界动态 INDUSTRY',{ruledHeading:true}),body
 ];
 assert.deepEqual(titles(input),['本期导读  IN THIS ISSUE','关键数据看板KEY METRICS','一、生态快线ECOSYSTEM','专题进展WORK STREAM','业界动态 INDUSTRY']);
});
