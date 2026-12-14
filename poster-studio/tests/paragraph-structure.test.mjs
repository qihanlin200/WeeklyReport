import {test} from 'node:test';
import assert from 'node:assert/strict';
import {leadingField,leadingNumberMarker,projectStructure,structuredBreaks} from '../src/paragraph-structure.js';

function lines(text){
 const points=[0,...structuredBreaks(text),text.length];
 return points.slice(1).map((end,i)=>text.slice(points[i],end).trim());
}
test('detects numbered entries without depending on their topic',()=>{
 for(const source of [
  ['1、先配环境，','2、验证接口，','3、记录结果。'],
  ['（一）素材归档。','（二）验证数据。'],
  ['①配置','②校验','③复核'],
  ['1.1 接口梳理；','1.2 回归检查。'],
  ['1. 责任人：李工。','2. 验收标准：吞吐稳定。']
 ]){
  assert.deepEqual(lines(source.join('')),source);
  assert(source.every(line=>leadingNumberMarker(line)));
 }
});
test('finds arbitrary consecutive field labels at a real clause boundary',()=>{
 const source=['负责人：李工，王工共同负责。','验证环境：机房 B、机房 C；','交付件：联调说明。'];
 assert.deepEqual(lines(source.join(' ')),source);
 assert.equal(leadingField('CPU Profile：节点 A').label,'CPU Profile');
 assert.deepEqual(lines('本期变化已核实。研发窗口：本周三。依赖团队：项目组。'),
  ['本期变化已核实。','研发窗口：本周三。','依赖团队：项目组。']);
});
test('keeps ordinary punctuation, version numbers, times, ratios and quotations within their sentences',()=>{
 for(const source of [
  '分别核查环境：机房 A，建议联系团队：平台组、项目组。',
  '来源：https://example.com。预计 12:30 完成，余量为 2:1。',
  '1.2 ms，1.3 ms，版本号 2.1.0。',
  '1.2 公里，1.3 公里。',
  '原文为“1、此处保留。2、标点不应另起一行。”'
 ])assert.deepEqual(lines(source),[source]);
 assert.equal(leadingField('12:30 召开评审'),null);
 assert.equal(leadingField('https://example.com'),null);
});

test('keeps project titles above recurring fields and leaves unrelated labeled rows independent',()=>{
 const rows=['生态：新合作','里程碑：已交付','研发进展：完成20%',
  'Agent GW：时延达标','','目标：30ms','进展：27ms','下一步：外场验证',
  'ACN：一阶段50%','目标：发布','进展：架构试验','偏差：依赖复核','下一步：继续试验'];
 const groups=projectStructure(rows.map(text=>({text,field:leadingField(text),blank:!text,indent:0})));
 assert.deepEqual(groups.flatMap(g=>g?.part==='heading'?[g.title]:[]),['Agent GW','ACN']);
 assert.deepEqual(groups.slice(0,3),Array(3));
 assert.equal(groups[4].part,'space');
 assert.equal(groups[7].index,3);
 assert.equal(groups[11].index,8);
 assert.equal(groups[11].issue,true);
});

test('uses repeated field pairs without assuming project-specific names',()=>{
 const rows=['合作方 A：就绪','验证环境：实验室','交付件：说明',
  '合作方 B：启动','验证环境：机房','交付件：接口'];
 const groups=projectStructure(rows.map(text=>({text,field:leadingField(text),indent:0})));
 assert.deepEqual(groups.map(g=>g?.part),['heading','field','field','heading','field','field']);
});

test('keeps collaboration context and numbered phases together under their heading',()=>{
 const rows=['区域协同试点','对象与合作形式：多方协作','后续计划：明确清单',
  '车载算力合作','对象与合作形式：三方合作','阶段一：局域 PoC','第二阶段：控制面','阶段3：跨省部署','后续计划：组织测试'];
 const groups=projectStructure(rows.map((text,i)=>({text,field:leadingField(text),heading:i===0||i===3,indent:0})));
 assert.deepEqual(groups.map(g=>g?.index),[0,0,0,3,3,3,3,3,3]);
 assert.deepEqual(groups.slice(5,8).map(g=>g.label),['阶段一','第二阶段','阶段3']);
});

test('groups unique labels under an explicit heading and recognizes variants of next steps',()=>{
 const rows=['协同验证','验证对象：样例','现场口径：现网','车载算力 POC','当前进展：40%','下一步计划：联调'];
 const groups=projectStructure(rows.map((text,i)=>({text,field:leadingField(text),heading:i===0||i===3,indent:0})));
 assert.deepEqual(groups.map(g=>g.index),[0,0,0,3,3,3]);
});

test('ties an original image to the practice without crossing the next heading',()=>{
 const rows=['车车推理工具','背景痛点：缺少车辆','具体做法：模拟车车通信','量化效果：10倍+','可复用点：现场测试'];
 const blocks=rows.map((text,i)=>({text,field:leadingField(text),heading:i===0,indent:0}));
 const groups=projectStructure([...blocks,{media:true},{text:'其他案例',heading:true},{media:true}]);
 assert.equal(groups[0].practice,true);
 assert.equal(groups[3].result,true);
 assert.equal(groups[5].part,'media');
 assert.equal(groups[6],undefined);
 assert.equal(groups[7],undefined);
});
