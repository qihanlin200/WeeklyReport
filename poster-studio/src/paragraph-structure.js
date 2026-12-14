// A field name must be short and start at a meaningful boundary. Colons in
// URLs, clock times, ratios and ordinary sentences are left in the prose.
const fieldPrefix=/^([\p{L}\p{N}][\p{L}\p{N} ·/（）()_-]{0,17})[ \t]*[：:](?![/:])/u;
const sentenceEnd=/[。！？；;!?\r\n]|\.(?=\s)/g;
const outlinePattern=/^(\d{1,3}(?:[.．]\d{1,3})+)(?:[、)）]|\s+(?!公里|千米|毫秒|微秒|百分比)(?=[\p{Script=Han}]{2}))/u;
const markerPattern=/^(?:(\d{1,3})([、)）]|[.．](?!\d))|([一二三四五六七八九十百]+)([、.．])|[（(](\d{1,3}|[一二三四五六七八九十百]+)[）)]|([①-⑳❶-❿]))/u;

export function leadingField(text){
 const trimmed=text.trimStart();
 const marker=numberingPrefix(trimmed);
 const content=marker?trimmed.slice(marker.length).trimStart():trimmed;
 const start=text.length-content.length;
 const match=fieldPrefix.exec(content);
 if(!match||!/\p{L}/u.test(match[1]))return null;
 const end=start+match[0].length;
 const remainder=text.slice(end);
 const label=match[1].trim();
 if(!remainder.trim()||(match[0].endsWith(':')&&/\d$/.test(label)&&/^\d/.test(remainder)))return null;
 return {start,end,label};
}

function ordinal(number){
 if(/^\d+$/.test(number))return Number(number);
 const digits='一二三四五六七八九';
 const digit=char=>digits.includes(char)?digits.indexOf(char)+1:0;
 let value=0,pending=0;
 for(const char of number){
  if(char==='百'||char==='十'){value+=(pending||1)*(char==='百'?100:10);pending=0}
  else pending=digit(char);
 }
 return value+pending;
}

function numberingPrefix(text){
 const outline=outlinePattern.exec(text);
 if(outline){
  const parts=outline[1].split(/[.．]/);
  return {kind:'outline-'+parts.slice(0,-1).join('.'),number:Number(parts.at(-1)),length:outline[0].length};
 }
 const match=markerPattern.exec(text);
 if(!match)return null;
 const [,arabic,punctuation,chinese,,parenthesized,circle]=match;
 if(circle){
  const first=circle>='❶'?'❶':'①';
  return {kind:first,number:circle.charCodeAt(0)-first.charCodeAt(0)+1,length:match[0].length};
 }
 const kind=parenthesized?'parenthesized-'+(/^\d/.test(parenthesized)?'arabic':'chinese'):
  chinese?'chinese':'arabic-'+punctuation.normalize('NFKC');
 return {kind,number:ordinal(arabic||chinese||parenthesized),length:match[0].length};
}

export function leadingNumberMarker(text){
 const trimmed=text.trimStart();
 const prefix=numberingPrefix(trimmed);
 return prefix?trimmed.slice(0,prefix.length):null;
}

export function structuredBreaks(text){
 const start=text.length-text.trimStart().length;
 const startAfter=i=>i+text.slice(i).length-text.slice(i).trimStart().length;
 const boundaries=new Set([start]);
 const quoted=[...text.matchAll(/“[^”]*”|「[^」]*」|『[^』]*』/g)].map(match=>[match.index,match.index+match[0].length]);
 const insideQuote=index=>quoted.some(([left,right])=>index>left&&index<right);
 for(const match of text.matchAll(sentenceEnd)){
  const next=startAfter(match.index+1);
  if(!insideQuote(next))boundaries.add(next);
 }
 const fieldsByEnd=new Map();
 for(const at of boundaries){
  const field=leadingField(text.slice(at));
  if(field&&!fieldsByEnd.has(at+field.end)){
   fieldsByEnd.set(at+field.end,{label:field.label,start:at,end:at+field.end});
  }
 }
 const fields=[...fieldsByEnd.values()];
 const fieldCuts=[];
 if(fields.length>1){
  for(const [i,field] of fields.entries()){
   if(field.start<=start||!/\p{L}|\d/u.test(text.slice(field.end,fields[i+1]?.start)))continue;
   if(i===0||/\p{L}|\d/u.test(text.slice(fields[i-1].end,field.start)))fieldCuts.push(field.start);
  }
 }

 // A sequence can override a comma or enumeration comma when explicit
 // numbering corroborates it. A decimal value is never a marker.
 const numbered=[];
 for(let i=start;i<text.length;i++){
  if(insideQuote(i))continue;
  const strong=boundaries.has(i);
  const separator=i>0&&/[\s，,、:：]/.test(text[i-1]);
  if(!strong&&!separator&&!/[①-⑳❶-❿]/.test(text[i]))continue;
  const prefix=numberingPrefix(text.slice(i));
  if(prefix)numbered.push({...prefix,index:i,strong});
 }
 const numberCuts=[];
 let active=null;
 for(const [i,item] of numbered.entries()){
  const body=text.slice(item.index+item.length,numbered[i+1]?.index);
  if(!/\p{L}/u.test(body))continue;
  const follows=active&&item.kind===active.kind&&item.number>active.number&&
   (item.strong||item.number===active.number+1);
  if(follows){
   if(!active.confirmed&&active.index>start)numberCuts.push(active.index);
   numberCuts.push(item.index);
   active={...item,confirmed:true};
  }else if(item.strong)active={...item,confirmed:false};
 }
 return [...new Set([...numberCuts,...fieldCuts])].sort((a,b)=>a-b);
}

export function canAnnotateField(label,adjacentLabels,isBold){
 return !!label&&(isBold||adjacentLabels.some(Boolean));
}

const projectFields=[
 ['context',/^(?:对象与合作形式|合作形式|合作背景|背景痛点|背景|痛点|范围)$/],
 ['goal',/^(?:目标|本期目标|计划目标|交付目标|计划)$/],
 ['progress',/^(?:进展|本期进展|当前进展|实际进展|进度|完成情况|已完成)$/],
 ['issue',/^(?:偏差|风险|问题|阻塞|卡点|风险与依赖|依赖)$/],
 ['next',/^(?:下一步(?:计划|安排|行动)?|后续计划|后续动作|下周安排|下周计划|待办)$/],
 ['method',/^(?:具体做法|做法|实施方法|实施过程|解决方案)$/],
 ['result',/^(?:量化效果|效果|成效|验证结果|实测结果)$/],
 ['reuse',/^(?:可复用点|可复用经验|复用条件|适用范围)$/]
];

// Use recurring field labels as structural evidence, even when they differ from the defaults.
export function projectStructure(blocks){
 const labels=blocks.map(block=>block?.field?.label.normalize('NFKC').toLowerCase().replace(/\s+/g,''));
 const counts=new Map();
 for(const label of labels)if(label)counts.set(label,(counts.get(label)||0)+1);
 const kinds=labels.map(label=>{
  const known=projectFields.find(([,pattern])=>pattern.test(label||''))?.[0];
  const phase=label?.match(/^(?:阶段([一二三四五六七八九十百\d]+)|第([一二三四五六七八九十百\d]+)阶段)$/u);
  if(phase)return 'phase-'+ordinal(phase[1]||phase[2]);
  return known??(counts.get(label)>1?'field-'+label:null);
 });
 const groups=Array(blocks.length);
 for(const [i,block] of blocks.entries()){
  if(!block||groups[i]||block.numbered||(!block.heading&&(!block.field||kinds[i]!==null)))continue;
  const used=new Set();
  let last=i;
  for(let j=i+1;j<blocks.length;j++){
   const next=blocks[j];
   if(next?.blank||next?.media)continue;
   if(!next||next.heading||next.numbered||next.indent<block.indent||!next.field)break;
   const kind=kinds[j]??(block.heading?'field-'+labels[j]:null);
   if(!kind||used.has(kind))break;
   // An unknown label before a repeated field sequence can itself start the next project.
   if(kinds[j]===null&&used.size>=2){
    let following=j+1;
    while(blocks[following]?.blank||blocks[following]?.media)following++;
    if(used.has(kinds[following]))break;
   }
   used.add(kind);
   last=j;
  }
  if(used.size<2)continue;
  const practice=['method','result','reuse'].filter(kind=>used.has(kind)).length>=2;
  if(practice){
   for(let j=last+1;j<blocks.length&&(blocks[j]?.blank||blocks[j]?.media);j++){
    if(blocks[j].media)last=j;
   }
  }
  const title=block.field?.label||block.text.trim();
  groups[i]={index:i,title,part:'heading',practice};
  for(let j=i+1;j<=last;j++){
   const part=blocks[j].blank?'space':blocks[j].media?'media':'field';
   groups[j]={index:i,title,part,label:blocks[j].field?.label,issue:kinds[j]==='issue',practice,result:practice&&kinds[j]==='result'};
  }
 }
 return groups;
}
