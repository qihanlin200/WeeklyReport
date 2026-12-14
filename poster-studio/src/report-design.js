import {headingText} from '../heading';
import {structuredBreaks,leadingField,leadingNumberMarker,canAnnotateField,projectStructure} from './paragraph-structure';
// Shared, bounded design tokens: used by Quill, saved HTML and every preview.
export const reportPalettes={
 ocean:{ink:'#164358',accent:'#267b87',soft:'#edf5f6',line:'#b8d7dc'},
 forest:{ink:'#305a49',accent:'#3c7c63',soft:'#eef5ef',line:'#bed7c6'},
 indigo:{ink:'#343a64',accent:'#616ca4',soft:'#f0f1f8',line:'#ccd1e7'}
};
export const reportRoles=['heading','body','detail','lead','note','source','insight','action','person','metric','comparison','decision','progress','risk','project','projectfield','projectissue','practice','practiceresult','projectimage'];
export const reportValues=Object.keys(reportPalettes).flatMap(p=>reportRoles.map(r=>p+'-'+r));
const properties=['color','background-color','border-left','border-right','border-top','border-bottom','border-radius','padding','margin','line-height','font-size','font-weight'];
export function applyReportStyle(node,value){
 if(!reportValues.includes(value)){node.removeAttribute('data-report-style');return false}
 const [palette,role]=value.split('-'),p=reportPalettes[palette];
 const styles={color:p.ink,'line-height':'1.8',margin:'0 0 12px',padding:'12px 18px','background-color':p.soft,'border-radius':'5px','font-size':'1em','font-weight':'400','border-left':'3px solid transparent','border-bottom':'1px solid '+p.line};
 if(role==='detail')Object.assign(styles,{'background-color':p.soft,'border-left':'3px solid '+p.accent,padding:'8px 14px',margin:'0 0 10px'});
 if(role==='body')Object.assign(styles,{'background-color':'transparent','border-left':'0','border-bottom':'0',padding:'0 2px',margin:'0 0 10px'});
 if(role==='insight')Object.assign(styles,{'background-color':'#eef5fc',color:'#254f71','border-left':'3px solid #5083ac'});
 if(role==='action')Object.assign(styles,{'background-color':'transparent','border-left':'3px solid '+p.line,padding:'5px 14px','border-bottom':'0'});
 if(role==='person')Object.assign(styles,{'background-color':'#f5f3fb',color:'#514775','border-left':'3px solid #9384bd'});
 if(role==='decision'||role==='risk')Object.assign(styles,{'background-color':'#fff7e8','border-left':'4px solid #bf873b',color:'#765222','font-weight':role==='decision'?'600':'400'});
 if(role==='metric'||role==='comparison')Object.assign(styles,{'font-size':'1.08em','font-weight':'600','border-left':'0','border-bottom':'2px solid '+p.accent});
 if(role==='progress')Object.assign(styles,{'background-color':'#f6f9fa','border-left':'3px solid '+p.accent,padding:'8px 14px'});
 if(role==='heading')Object.assign(styles,{'background-color':p.ink,color:'#ffffff','font-weight':'700','font-size':'1.12em','line-height':'1.55',margin:'24px 0 8px',padding:'11px 18px','border-left':'3px solid '+p.accent,'border-bottom':'0'});
 if(role==='source')Object.assign(styles,{'background-color':'transparent',color:p.accent,padding:'0 18px 5px',margin:'0 0 18px','font-size':'0.9em','border-left':'0','border-bottom':'0'});
 if(role==='lead')Object.assign(styles,{'font-weight':'600','border-left':'3px solid '+p.accent});
 if(role==='note')Object.assign(styles,{'background-color':'#fbf4e6',color:'#71572b','border-left':'3px solid #bc944c','border-bottom':'1px solid #ead8af'});
 const projectBorder='1px solid '+p.line;
 if(role==='project'||role==='practice')Object.assign(styles,{'border-top':projectBorder,'border-left':projectBorder,'border-right':projectBorder,'border-radius':'8px 8px 0 0','font-size':role==='practice'?'.78em':'.9em','line-height':'1.65',margin:'18px 0 0',padding:'8px 14px'});
 if(['projectfield','projectissue','practiceresult','projectimage'].includes(role))Object.assign(styles,{'background-color':role==='practiceresult'?'#f0f6f1':'#fff','border-left':projectBorder,'border-right':projectBorder,'border-bottom':'0','border-radius':'0','font-size':'.86em','line-height':'1.7',margin:'0',padding:role==='projectimage'?'12px 14px':'4px 14px'});
 for(const [key,val] of Object.entries(styles))node.style.setProperty(key,val);
 return true;
}
export function removeReportStyle(node){for(const key of properties)node.style.removeProperty(key)}

export function trimReportEnd(container){
 const blank=text=>!text.replace(/[\u200B-\u200D\uFEFF]/g,'').trim();
 while(container.lastChild){
  const end=container.lastChild;
  if(end.nodeType===Node.COMMENT_NODE||
     (end.nodeType===Node.TEXT_NODE&&blank(end.textContent))||
     (end.nodeType===Node.ELEMENT_NODE&&end.matches('p')&&blank(end.textContent)&&
      !end.querySelector('img,table,[data-chart-id],[data-news-card],a[href]'))){
   end.remove();
  }else break;
 }
}

function paragraphText(paragraph){
 const walker=document.createTreeWalker(paragraph,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT);
 const runs=[],breaks=[];
 let text='';
 while(walker.nextNode()){
  const node=walker.currentNode;
  if(node.nodeType===Node.TEXT_NODE&&node.length){
   runs.push({node,start:text.length,end:text.length+node.length});
   text+=node.data;
  }else if(node.nodeName==='BR'){breaks.push(text.length);text+='\n'}
 }
 return {runs,text,breaks};
}

// Slice the DOM by offsets in the visible text so inline links and emphasis survive.
function copyTextRange(paragraph,runs,start,end){
 const range=document.createRange();
 const first=runs.find(run=>start<run.end);
 const last=runs.find(run=>end<=run.end)||runs.at(-1);
 range.setStart(first.node,Math.max(0,start-first.start));
 range.setEnd(last.node,Math.min(last.node.length,end-last.start));
 let fragment=range.cloneContents();
 let parent=range.commonAncestorContainer;
 if(parent.nodeType===Node.TEXT_NODE)parent=parent.parentElement;
 while(parent!==paragraph){
  const wrapper=parent.cloneNode(false);
  wrapper.append(fragment);
  fragment=wrapper;
  parent=parent.parentElement;
 }
 return fragment;
}

function boldField(runs,field){
 const first=runs.find(run=>field.start>=run.start&&field.start<run.end);
 return !!first?.node.parentElement.closest('b,strong');
}

export function splitReportParagraph(paragraph){
 if(!paragraph.matches('p')||paragraph.querySelector('img,[data-chart-id],table'))return [paragraph];
 const {runs,text,breaks}=paragraphText(paragraph);
 if(!runs.length)return [paragraph];
 const lines=[];
 let start=0;
 for(const end of [...breaks,text.length]){
  const textLine=text.slice(start,end);
  const cuts=structuredBreaks(textLine);
  // Several already-emphasized inline labels also provide structural evidence.
  const emphasized=runs.filter(run=>run.start>=start&&run.start<end).map(run=>{
   const field=leadingField(text.slice(run.start,end));
   const bold=run.node.parentElement.closest('b,strong')?.textContent.trim();
   const exact=field&&bold&&(bold===field.label||bold===text.slice(run.start,run.start+field.end).trim());
   return field?.start===0&&exact?run.start-start:null;
  }).filter(offset=>offset!==null);
  if(emphasized.length>1)for(const offset of emphasized.slice(1)){
   if(!/[，、,]\s*$/.test(textLine.slice(0,offset)))cuts.push(offset);
  }
  const safeCuts=cuts.filter(offset=>!runs.some(run=>run.start<=start+offset&&start+offset<run.end&&run.node.parentElement.closest('a')));
  let from=start;
  for(const to of [...new Set(safeCuts)].sort((a,b)=>a-b).map(offset=>offset+start).concat(end)){
   const line=paragraph.cloneNode(false);
   const visible=text.slice(from,to);
   if(visible.trim()){
    line.append(copyTextRange(paragraph,runs,from+visible.length-visible.trimStart().length,from+visible.trimEnd().length));
   }else line.append(document.createElement('br'));
   lines.push(line);
   from=to;
  }
  start=end+1;
 }
 return lines.length===1?[paragraph]:lines;
}

export function reportFieldLabels(nodes){
 const entries=nodes.map(node=>{
  if(!node.matches('p')||node.querySelector('img,table,[data-chart-id]'))return null;
  const {runs,text}=paragraphText(node);
  const field=leadingField(text);
  return field&&{...field,bold:boldField(runs,field)};
 });
 return entries.map((field,i)=>canAnnotateField(field?.label,[entries[i-1]?.label,entries[i+1]?.label],field?.bold)?field.label:null);
}

export function reportProjectGroups(nodes){
 return projectStructure(nodes.map(node=>{
  if((node.matches('img')||node.matches('p')&&node.querySelector('img'))&&!node.textContent.trim())return {media:true};
  if(!node.matches('p,h1,h2,h3,h4')||node.querySelector('img,table,[data-chart-id],.ps-news-card'))return null;
  const {text}=paragraphText(node);
  const field=leadingField(text);
  return {text,field,blank:!text.trim(),heading:!node.matches('p')||(!field&&/^\s*[●▪■◆•]\s*\S/.test(text)),
   numbered:!!leadingNumberMarker(text),indent:Number(node.className.match(/\bql-indent-(\d+)\b/)?.[1]||0)};
 }));
}

// Resolve hierarchy from the original blocks before combining model results.
export function reportPeerRoles(nodes,fieldLabels){
 const levels=nodes.map((node,i)=>{
  if(node.matches('ol,ul'))return {role:'body'};
  if(!node.matches('p')||!node.textContent.trim()||
     node.querySelector('img,table,[data-chart-id],.ps-news-card')||
     [...node.querySelectorAll('a')].map(link=>link.textContent).join('').trim()===node.textContent.trim())return null;
  if(fieldLabels[i]||leadingNumberMarker(node.textContent))return {role:'detail'};
  const indent=node.className.match(/\bql-indent-\d+\b/)?.[0]||
   (node.hasAttribute('data-report-style')?'':node.style.paddingLeft);
  return {indent};
 });
 return levels.map((level,i)=>{
  if(!level||level.role)return level?.role;
  const peers=[levels[i-1],levels[i+1]];
  return peers.some(other=>other?.indent===level.indent)?'body':undefined;
 });
}

function setPeerTypography(box,source){
 const original=document.createElement('div');
 original.innerHTML=source.html||'';
 const originalBlock=original.firstElementChild;
 if(originalBlock?.matches('p')){
  // A suggested heading or quote inside a parallel paragraph has the same level as its peers.
  for(const node of [...box.children]){
   if(!node.matches('h1,h2,h3,h4,blockquote'))continue;
   const paragraph=document.createElement('p');
   paragraph.append(...node.childNodes);
   node.replaceWith(paragraph);
  }
  if(!box.children.length||[...box.childNodes].some(node=>node.nodeType===Node.ELEMENT_NODE?!node.matches('p'):node.textContent.trim())){
   box.replaceChildren(originalBlock.cloneNode(true));
  }
 }
 for(const node of box.querySelectorAll('*')){
  node.style.removeProperty('font-size');
  for(const cls of [...node.classList])if(cls.startsWith('ql-size-'))node.classList.remove(cls);
 }
 if(!originalBlock?.matches('p'))return;
 const layoutClass=/^ql-(indent|align)-/;
 const originalClasses=[...originalBlock.classList].filter(cls=>layoutClass.test(cls));
 const originalText=paragraphText(originalBlock);
 const originalStart=leadingField(originalText.text)?.end||0;
 const originalBodyIsPlain=originalText.runs.some(run=>
  run.end>originalStart&&run.node.data.slice(Math.max(0,originalStart-run.start)).trim()&&
  !run.node.parentElement.closest('b,strong'));
 for(const paragraph of box.children){
  for(const cls of [...paragraph.classList])if(layoutClass.test(cls))paragraph.classList.remove(cls);
  paragraph.classList.add(...originalClasses);
  paragraph.removeAttribute('align');
  paragraph.style.textAlign=originalBlock.style.textAlign||originalBlock.getAttribute('align')||'';
  if(!originalBodyIsPlain&&source.project?.part!=='field')continue;
  const {runs,text}=paragraphText(paragraph);
  const bodyStart=leadingField(text)?.end||0;
  const body=runs.filter(run=>run.end>bodyStart&&run.node.data.slice(Math.max(0,bodyStart-run.start)).trim());
  if(body.length&&body.every(run=>run.node.parentElement.closest('b,strong'))){
   // Generated full-paragraph emphasis should not make a single row look like a heading.
   for(const strong of paragraph.querySelectorAll('strong,b'))strong.replaceWith(...strong.childNodes);
  }
 }
}

function restoreProjectHighlights(node,original){
 const originalText=paragraphText(original).text;
 const field=leadingField(originalText);
 if(!field)return;
 const originalBody=originalText.slice(field.end).trim();
 for(const strong of original.querySelectorAll('strong,b')){
  const highlight=strong.textContent.trim();
  if(!highlight||highlight===originalBody||!originalBody.includes(highlight)||originalText.slice(0,field.end).includes(highlight))continue;
  const run=paragraphText(node).runs.find(({node})=>node.data.includes(highlight)&&!node.parentElement.closest('strong,b,a'));
  if(!run)continue;
  const match=run.node.splitText(run.node.data.indexOf(highlight));
  match.splitText(highlight.length);
  const emphasis=document.createElement('strong');
  match.replaceWith(emphasis);
  emphasis.append(match);
 }
}

function emphasizeField(paragraph,{runs,text},field){
 const strong=document.createElement('strong');
 strong.append(copyTextRange(paragraph,runs,field.start,field.end));
 for(const nested of strong.querySelectorAll('strong,b'))nested.replaceWith(...nested.childNodes);
 const body=copyTextRange(paragraph,runs,field.end,text.length);
 const prefix=field.start?copyTextRange(paragraph,runs,0,field.start):null;
 paragraph.replaceChildren(...(prefix?[prefix,strong,body]:[strong,body]));
}

function emphasizeReportFields(box,sourceLabel){
 for(const paragraph of [...box.querySelectorAll(':scope > p')]){
  const lines=splitReportParagraph(paragraph);
  if(lines[0]!==paragraph)paragraph.replaceWith(...lines);
 }
 const nodes=[...box.children],labels=reportFieldLabels(nodes);
 for(const [i,paragraph] of nodes.entries()){
  if(!paragraph.matches('p')||paragraph.querySelector('img,table,[data-chart-id]'))continue;
  const content=paragraphText(paragraph),field=leadingField(content.text);
  if(!field||!(labels[i]||field.label===sourceLabel||(i===0&&sourceLabel)))continue;
  emphasizeField(paragraph,content,field);
 }
}

function listShape(node){
 return [...node.children].filter(child=>child.matches('ol,ul,li')).map(listShape);
}

export function keepSourceList(sourceHTML,editHTML){
 const source=document.createElement('div'),edit=document.createElement('div');
 source.innerHTML=sourceHTML;edit.innerHTML=editHTML;
 if(!source.firstElementChild?.matches('ol,ul'))return editHTML;
 if(edit.children.length!==1||!edit.firstElementChild.matches('ol,ul')||
    JSON.stringify(listShape(source))!==JSON.stringify(listShape(edit)))return sourceHTML;

 // Keep ordered/bullet markers, numbering starts and nesting from the original list.
 const original=source.querySelectorAll('ol,ul,li');
 const updated=edit.querySelectorAll('ol,ul,li');
 if(original.length!==updated.length)return sourceHTML;
 for(let i=updated.length-1;i>=0;i--){
  const node=original[i].cloneNode(false);
  node.append(...updated[i].childNodes);
  updated[i].replaceWith(node);
 }
 return edit.innerHTML;
}

export function designText(html,role,palette='ocean',source={}){
 if(source.project)return designProjectText(html,palette,source);
 const box=document.createElement('div');box.innerHTML=html;
 if(source.peerRole)setPeerTypography(box,source);
 emphasizeReportFields(box,source.fieldLabel);
 for(const node of box.children){
  if(!node.textContent.trim()||!node.matches('p,h3,h4,ol,ul,blockquote'))continue;
  const linkOnly=node.querySelector('a')&&node.textContent.trim()===[...node.querySelectorAll('a')].map(a=>a.textContent).join('').trim();
  const kind=linkOnly?'source':node.matches('h3,h4')?'heading':source.peerRole||(reportRoles.includes(role)?role:'body');
  if(['metric','comparison'].includes(role||kind)){
   const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT),nodes=[];
   while(walker.nextNode())nodes.push(walker.currentNode);
   for(const t of nodes){
    if(t.parentElement.closest('strong,b,a'))continue;
    const pattern=/\d+(?:\.\d+)?\s*(?:Gbps|Mbps|Mpps|Kpps|TPS|ms|μs|µs|GB|人天|毫秒|%|％|项|条|次)/g;
    for(const m of [...t.data.matchAll(pattern)].reverse()){
     const value=t.splitText(m.index);value.splitText(m[0].length);
     const b=document.createElement('strong');value.replaceWith(b);b.append(value);
    }
   }
  }
  const targets=node.matches('ol,ul')?[...node.querySelectorAll('li')]:[node];
  for(const target of targets){if(kind==='heading'&&!source.numberMarker&&!source.listItems){const walker=document.createTreeWalker(target,NodeFilter.SHOW_TEXT);let textNode=walker.nextNode();while(textNode&&!textNode.textContent.trim())textNode=walker.nextNode();if(textNode)textNode.textContent=headingText(textNode.textContent)}const value=palette+'-'+kind;target.setAttribute('data-report-style',value);applyReportStyle(target,value)}
 }
 return box.innerHTML;
}

function designProjectText(html,palette,source){
 const original=document.createElement('div');
 original.innerHTML=source.html;
 const box=document.createElement('div');
 const {part,label,issue,practice,result}=source.project;
 const heading=part==='heading';
 const node=document.createElement(heading?'h3':'p');
 if(part==='field'){
  box.innerHTML=html;
  setPeerTypography(box,source);
  const edited=box.firstElementChild;
  const editedField=edited&&leadingField(paragraphText(edited).text);
  if(box.children.length===1&&editedField?.label===label&&!edited.querySelector('br,ol,ul')){
   node.append(...edited.childNodes);
  }
 }
 if(!node.hasChildNodes()){
  const originalNode=original.firstElementChild;
  node.append(...(originalNode.matches('img')?[originalNode]:originalNode.childNodes));
 }
 if(heading){
  for(const strong of node.querySelectorAll('b,strong'))strong.replaceWith(...strong.childNodes);
  const titleText=headingText(node.textContent);
  const prefixLength=node.textContent.indexOf(titleText);
  if(prefixLength>0){
   const {runs,text}=paragraphText(node);
   node.replaceChildren(copyTextRange(node,runs,prefixLength,text.length));
  }
 }else if(part==='field'){
  restoreProjectHighlights(node,original.firstElementChild);
  if(result){
   const metric=/\d+(?:\.\d+)?\s*(?:倍[+＋]?|%|％|Gbps|Mbps|Mpps|ms|毫秒)/;
   for(const {node:text} of paragraphText(node).runs){
    const match=metric.exec(text.data);
    if(!match||text.parentElement.closest('strong,b,a'))continue;
    const emphasis=document.createElement('strong'),value=text.splitText(match.index);
    value.splitText(match[0].length);
    value.replaceWith(emphasis);emphasis.append(value);
    break;
   }
  }
 }
 const content=paragraphText(node),field=leadingField(content.text);
 if(field)emphasizeField(node,content,field);
 else if(heading){
  const strong=document.createElement('strong');
  const byline=practice?content.text.search(/\s+[—–]{1,2}\s*(?=[^—–]*[/／])/):-1;
  if(byline>=0){
   strong.append(copyTextRange(node,content.runs,0,byline));
   const credit=copyTextRange(node,content.runs,byline,content.text.length);
   node.replaceChildren(strong,credit);
  }else{
   strong.append(...node.childNodes);
   node.append(strong);
  }
 }
 const role=heading?(practice?'practice':'project'):part==='media'?'projectimage':result?'practiceresult':issue?'projectissue':'projectfield';
 const value=palette+'-'+role;
 node.setAttribute('data-report-style',value);
 applyReportStyle(node,value);
 return node.outerHTML;
}
