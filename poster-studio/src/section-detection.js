import {sameNumbering} from './numbering.js';
// Numbering is one signal, not a document-wide choice between numbered and visual headings.
const prefix=/^(?:第[一二三四五六七八九十百\d]+[章节篇部]|[一二三四五六七八九十百]+[、．.]|\d{1,3}(?:[、)）]|[．.](?!\d)|\s+(?=[\u4e00-\u9fff])))\s*/;
export const nestedHeading=t=>/^(?:[（(][一二三四五六七八九十\d]+[）)]|\d+[.．]\d+|[①-⑳])/u.test(t);
export const numberedTitle=t=>prefix.test(t);
export function reportTopic(text){
 // Bilingual labels can be joined in one Word paragraph with no space between the runs.
 const t=text.replace(prefix,'').trim().replace(/([\u3400-\u9fff])\s*[A-Z][A-Z .&/-]*(?:[（(][^）)]{1,16}[）)])?$/,'$1');
 return t.length<=26&&!/[，。！？：:；;、]/.test(t)&&!/^(?:已|完成|推进|落实|需|计划于|协调|跟进|安排|继续|提交|开展|梳理|更新)/.test(t)&&
  /(?:导读|数据看板|概览|概况|概述|摘要|总结|工作回顾|项目进展|研发进展|工作进展|进展明细|进展与风险|业界动态|产业动态|技术动态|技术洞察|核心网洞察|行业洞察|生态推广(?:进展)?|生态合作|合作进展|项目排期(?:计划)?|工作计划|下周计划|后续计划|里程碑|风险清单|风险与应对|风险与问题|风险汇报|风险管理|风险及应对措施|风险与应对措施|优秀实践|关键人员|人才培养|团队建设|人才涌现|人员曝光|团队投入|待决策事项|资源需求|编制说明)$/.test(t);
}
export function groupedItem(blocks,i){
 const b=blocks[i];
 const adjacent=x=>x?.type==='p'&&x.level!==0&&(b.numId?x.numId===b.numId&&x.numLevel===b.numLevel:sameNumbering(b.text,x.text));
 return adjacent(blocks[i-1])||adjacent(blocks[i+1]);
}
export function sectionCandidates(blocks,title,bodySize){
 const candidates=new Set();
 const eligible=b=>b?.type==='p'&&b!==title&&b.plain&&b.plain.length<=64&&!/[。！？；;：:]$/.test(b.plain)&&!b.html.includes('<img');
 const nested=b=>b.level>0&&b.level<9||b.numLevel>0||nestedHeading(b.text);
 const peers=new Set(blocks.filter(b=>eligible(b)&&!nested(b)&&(b.level===0||numberedTitle(b.text)&&(b.bold||b.size>bodySize))).map(b=>b.size));
 // Compare bold labels and enlarged labels separately. Documents often mix both styles.
 const ruledSizes=new Set(blocks.filter(b=>eligible(b)&&!nested(b)&&b.ruledHeading&&(b.level===0||numberedTitle(b.text)||reportTopic(b.plain))).map(b=>b.size));
 const visual=blocks.filter(b=>eligible(b)&&!nested(b)&&!b.bullet&&(b.bold||b.size>bodySize));
 const largest=visual.reduce((size,b)=>Math.max(size,b.size),bodySize);
 const largestBold=visual.reduce((size,b)=>b.bold?Math.max(size,b.size):size,0);
 for(const [i,b] of blocks.entries()){
  if(b.type!=='p'||b===title||!b.plain)continue;
  if(b.level===0){candidates.add(b);continue}
  if(!eligible(b)||nested(b)||b.bullet||/^[▪●■•○◦]/.test(b.plain)||/^(报告周期|汇报周期|编发|日期|说明|责任人)[：:]/.test(b.plain))continue;
  const next=blocks[i+1];
  const numbered=numberedTitle(b.text)||b.numLevel===0;
  const styled=b.bold||b.size>bodySize;
  const peer=styled&&(peers.has(b.size)||b.size===largest||b.bold&&b.size===largestBold);
  const topic=reportTopic(b.text);
  const hasBody=next&&next.level!==0;
  if(!hasBody||numbered&&groupedItem(blocks,i))continue;
  if(topic||peer||b.ruledHeading&&ruledSizes.has(b.size)||numbered&&(!b.number||styled)&&!/[，,：:]/.test(b.plain))candidates.add(b);
 }
 return candidates;
}
