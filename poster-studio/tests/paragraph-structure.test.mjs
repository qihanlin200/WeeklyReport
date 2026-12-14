import {test} from 'node:test';
import assert from 'node:assert/strict';
import {leadingField,leadingNumberMarker,structuredBreaks} from '../src/paragraph-structure.js';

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
