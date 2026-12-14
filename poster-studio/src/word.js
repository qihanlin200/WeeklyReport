import {sectionCandidates,numberedTitle,nestedHeading,reportTopic,groupedItem} from './section-detection';
import {unzipSync,strFromU8} from 'fflate';
import {clean,escapeHTML,id,layer,newSection} from './model';
const NS='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const relationshipsNS='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const relationshipId=(element,key)=>element?.getAttributeNS(relationshipsNS,key)||element?.getAttribute('r:'+key);
const descendants=(el,name)=>[...el.getElementsByTagNameNS(NS,name)];
const child=(el,name)=>[...(el?.children||[])].find(n=>n.localName===name);
const attr=(el,name)=>el?.getAttributeNS(NS,name)||el?.getAttribute(name)||'';
function xml(text){const doc=new DOMParser().parseFromString(text,'application/xml');if(doc.querySelector('parsererror'))throw Error('Word 文档 XML 损坏');return doc}
const short=text=>text.length<=64&&!/[。！？；;]$/.test(text);
const formatOn=(node,off)=>node?!(off.test(attr(node,'val'))):undefined;
const toggle=(props,key)=>formatOn(child(props,key),/^(?:0|false|off)$/i);
const underline=props=>formatOn(child(props,'u'),/^(?:none|0|false|off)$/i);
const issueLine=/^第\s*[【［\[（(]?\s*[0-9零〇一二三四五六七八九十百]+\s*[】］\]）)]?\s*期$/;
const issueImprint=/^\d{4}\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日\s*[│｜|·]\s*(?:编发|编制|编辑)[：:]\s*\S/;

function readTableCover(grid){
 if(!grid.length||grid.length>3||grid.some(row=>row.length!==1||row[0].span!==1||row[0].rowspan!==1))return;
 const paragraphs=grid.flatMap(row=>row[0].content);
 if(paragraphs.some(p=>!('plain' in p)||p.html.includes('<img')||p.number))return;
 const [title,...metadata]=paragraphs.filter(p=>p.plain);
 if(!title||title.align!=='center'||!short(title.plain)||title.plain.length>48)return;
 const issue=metadata.find(p=>issueLine.test(p.plain));
 const imprint=metadata.find(p=>issueImprint.test(p.plain));
 if(metadata.length!==Number(!!issue)+Number(!!imprint))return;
 const reportTitle=/(?:周报|月报|简报|快讯|双周刊|工作汇报)$/.test(title.plain);
 if(!(reportTitle&&(title.bold||title.size>=16)||issue&&title.bold&&title.size>=16))return;
 return {title:title.plain,issue:issue?.plain,imprint:imprint?.plain};
}
export function parseWord(buffer,filename){
 let files;
 try{files=unzipSync(new Uint8Array(buffer))}catch{throw Error('请选择有效的 .docx 文件，旧版 .doc 请先另存为 .docx')}
 if(!files['word/document.xml'])throw Error('Word 文件缺少正文');
 if(Object.values(files).reduce((sum,v)=>sum+v.length,0)>60000000)throw Error('Word 文件解压后过大，请拆分后导入');
 const doc=xml(strFromU8(files['word/document.xml']));
 const styles=new Map(),numbers=new Map(),abstracts=new Map(),counters=new Map();
 const styleDoc=files['word/styles.xml']&&xml(strFromU8(files['word/styles.xml']));
 let defaultStyle='';
 if(styleDoc)for(const st of descendants(styleDoc,'style')){
  styles.set(attr(st,'styleId'),st);
  if(attr(st,'type')==='paragraph'&&/^(1|true)$/.test(attr(st,'default')))defaultStyle=attr(st,'styleId');
 }
 const alignments=new Map([['left','left'],['start','left'],['right','right'],['end','right'],['center','center'],['both','justify'],['distribute','justify']]);
 const alignment=props=>alignments.get(attr(child(props,'jc'),'val'));
 const docAlign=styleDoc&&alignment(descendants(styleDoc,'pPrDefault')[0]?.firstElementChild);
 function styleInfo(style,seen=new Set()){
  if(!style||seen.has(style))return {};seen.add(style);
  const st=styles.get(style);if(!st)return {};
  const base=styleInfo(attr(child(st,'basedOn'),'val'),seen),p=child(st,'pPr'),r=child(st,'rPr');
  return {...base,align:alignment(p)||base.align,name:attr(child(st,'name'),'val'),outline:child(p||st,'outlineLvl')?+attr(child(p||st,'outlineLvl'),'val'):base.outline,
   size:child(r||st,'sz')?+attr(child(r||st,'sz'),'val')/2:base.size,bold:toggle(r,'b')??base.bold,italic:toggle(r,'i')??base.italic,underline:underline(r)??base.underline,numPr:child(p||st,'numPr')||base.numPr};
 }
 if(files['word/numbering.xml']){
  const numberingXML=xml(strFromU8(files['word/numbering.xml']));
  for(const a of descendants(numberingXML,'abstractNum'))abstracts.set(attr(a,'abstractNumId'),new Map([...a.children].filter(x=>x.localName==='lvl').map(l=>[+attr(l,'ilvl'),{fmt:attr(child(l,'numFmt'),'val'),text:attr(child(l,'lvlText'),'val'),start:+(attr(child(l,'start'),'val')||1)}])));
  for(const n of descendants(numberingXML,'num')){const levels=new Map(abstracts.get(attr(child(n,'abstractNumId'),'val'))||[]);
   for(const override of [...n.children].filter(x=>x.localName==='lvlOverride')){const level=+attr(override,'ilvl'),start=attr(child(override,'startOverride'),'val');if(start)levels.set(level,{...levels.get(level),start:+start})}
   numbers.set(attr(n,'numId'),levels);
  }
 }
 function chinese(n){if(n<10)return '〇一二三四五六七八九'[n];if(n<20)return '十'+(n%10?chinese(n%10):'');if(n<100)return chinese(Math.floor(n/10))+'十'+(n%10?chinese(n%10):'');return String(n)}
 function numeral(n,fmt){if(/chinese|ideograph/i.test(fmt))return chinese(n);if(fmt==='lowerLetter'||fmt==='upperLetter'){let x='',v=n;while(v>0){v--;x=String.fromCharCode(97+v%26)+x;v=Math.floor(v/26)}return fmt==='upperLetter'?x.toUpperCase():x}if(/Roman/.test(fmt)){let text='',v=n;for(const [a,b] of [[1000,'M'],[900,'CM'],[500,'D'],[400,'CD'],[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']])while(v>=a){text+=b;v-=a}return fmt==='lowerRoman'?text.toLowerCase():text}return String(n)}
 const relationships=new Map(),imageCache=new Map();
 const skippedImages={missing:0,external:0,unsupported:0};
 if(files['word/_rels/document.xml.rels']){
  for(const relationship of xml(strFromU8(files['word/_rels/document.xml.rels'])).documentElement.children){
   relationships.set(relationship.getAttribute('Id'),{
    target:relationship.getAttribute('Target'),
    external:relationship.getAttribute('TargetMode')==='External',
   });
  }
 }
 function embeddedSource(key){
  if(imageCache.has(key))return imageCache.get(key);
  const relationship=relationships.get(key);
  if(!relationship?.target)return {reason:'missing'};
  if(relationship.external)return {reason:'external'};
  // Resolve relative and package-absolute paths inside the DOCX archive.
  let file;
  try{
   const path=new URL(relationship.target,'https://docx.invalid/word/document.xml');
   if(path.origin!=='https://docx.invalid')return {reason:'external'};
   file=decodeURIComponent(path.pathname.slice(1));
  }catch{return {reason:'missing'}}
  const bytes=Object.hasOwn(files,file)?files[file]:null;
  if(!bytes?.length)return {reason:'missing'};
  const mime={png:'png',jpg:'jpeg',jpeg:'jpeg',gif:'gif',webp:'webp'}[file.split('.').pop().toLowerCase()];
  if(!mime)return {reason:'unsupported'};
  let binary='';
  for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  const source={src:'data:image/'+mime+';base64,'+btoa(binary)};
  imageCache.set(key,source);
  return source;
 }
 function pictures(node){
  if(node.localName==='AlternateContent'){
   let rejected;
   for(const branch of node.children){
    const alternatives=[...branch.getElementsByTagName('*')].filter(el=>el.localName==='drawing'||el.localName==='pict');
    const converted=alternatives.map(pictureMarkup);
    if(converted.some(item=>item.html)){
     for(const item of converted)for(const reason of item.skipped)skippedImages[reason]++;
     return converted.map(item=>item.html).join('');
    }
    if(!rejected?.length)rejected=converted.flatMap(item=>item.skipped);
   }
   for(const reason of rejected||[])skippedImages[reason]++;
   return '';
  }
  const result=pictureMarkup(node);
  for(const reason of result.skipped)skippedImages[reason]++;
  return result.html;
 }
 function pictureMarkup(node){
  let html='';
  const skipped=[];
  const descendants=[...node.getElementsByTagName('*')];
  const properties=descendants.find(el=>el.localName==='docPr');
  for(const image of descendants){
   if(image.localName!=='blip'&&image.localName!=='imagedata')continue;
   const key=relationshipId(image,'embed')||relationshipId(image,'id')||relationshipId(image,'link');
   const {src,reason}=embeddedSource(key);
   if(!src){skipped.push(reason);continue}
   const alt=properties?.getAttribute('descr')||properties?.getAttribute('title')||image.getAttribute('alt')||'';
   html+='<img src="'+src+'" alt="'+escapeHTML(alt)+'">';
  }
  return {html,skipped};
 }
 function paragraph(p,cellAlign){
  const props=child(p,'pPr'),style=attr(child(props||p,'pStyle'),'val'),info=styleInfo(style);
  const text=descendants(p,'t').map(t=>t.textContent).join('').trim();
  const runs=descendants(p,'r'),sizes=runs.map(r=>+(attr(child(child(r,'rPr')||r,'sz'),'val')||0)/2).filter(Boolean);
  const size=sizes.length?Math.max(...sizes):info.size||11;
  const textRuns=runs.filter(run=>descendants(run,'t').some(t=>t.textContent.trim()));
  const bold=!!text&&textRuns.every(run=>toggle(child(run,'rPr'),'b')??info.bold);
  const leadBold=toggle(child(textRuns[0],'rPr'),'b')??info.bold;
  const border=child(child(props,'pBdr'),'bottom');
  const ruledHeading=leadBold&&border&&!/^(?:nil|none)$/.test(attr(border,'val'));
  const outline=child(props||p,'outlineLvl'),heading=(style+' '+info.name).match(/(?:Heading|标题)\s*([1-9])/i),level=outline?+attr(outline,'val'):info.outline??(heading?+heading[1]-1:undefined);
  const numPr=child(props||p,'numPr')||info.numPr;let number='',numLevel,numId,bullet=false;
  const num=attr(child(numPr,'numId'),'val');
  if(num&&num!=='0'){numId=num;numLevel=+(attr(child(numPr,'ilvl'),'val')||0);const levels=numbers.get(num);
   if(levels?.has(numLevel)){const counts=counters.get(num)||[];counts[numLevel]=(counts[numLevel]??(levels.get(numLevel).start-1))+1;counts.length=numLevel+1;counters.set(num,counts);
    const rule=levels.get(numLevel);bullet=rule.fmt==='bullet';number=rule.fmt==='bullet'?(rule.text||'•'):rule.text.replace(/%([1-9])/g,(_,n)=>numeral(counts[+n-1]??levels.get(+n-1)?.start??1,levels.get(+n-1)?.fmt));}
  }
  let html='';
  for(const el of p.children){
   const elems=el.localName==='r'?[el]:descendants(el,'r');
   let part='';
   for(const run of elems){
    let content='';for(const n of run.children){if(n.localName==='t')content+=escapeHTML(n.textContent);if(n.localName==='br'||n.localName==='cr')content+='<br>';if(n.localName==='tab')content+='　';if(['drawing','pict','AlternateContent'].includes(n.localName))content+=pictures(n)}
    const rp=child(run,'rPr');
    const characterStyle=styleInfo(attr(child(rp,'rStyle'),'val'));
    if(toggle(rp,'b')??characterStyle.bold??info.bold)content='<strong>'+content+'</strong>';
    if(toggle(rp,'i')??characterStyle.italic??info.italic)content='<em>'+content+'</em>';
    if(underline(rp)??characterStyle.underline??info.underline)content='<u>'+content+'</u>';
    part+=content;
   }
   if(el.localName==='hyperlink'){const url=relationships.get(relationshipId(el,'id'))?.target;if(/^https?:\/\//i.test(url||''))part='<a href="'+escapeHTML(url)+'">'+part+'</a>'}
   html+=part;
  }
  const align=alignment(props)||info.align||cellAlign;
  const css=(align?'text-align:'+align+';':'')+(numLevel>0?'padding-left:'+numLevel*24+'px;':'');
  return {text:(number?number+' ':'')+text,plain:text,number,numLevel,numId,bullet,style,name:info.name||'',level,size,bold,ruledHeading,align,html:'<p'+(css?' style="'+css+'"':'')+'>'+(number?escapeHTML(number)+' ':'')+html+'</p>'};
 }
 let complex=0;
 function table(t,checkCover=false){
  const rows=[...t.children].filter(r=>r.localName==='tr'),grid=[],spans=new Map();
  const tblPr=child(t,'tblPr'),styleId=attr(child(tblPr,'tblStyle'),'val'),tableStyle=styles.get(styleId);
  const fallback=styleInfo(styleId).align||styleInfo(defaultStyle).align||docAlign||'left';
  const header=alignment(child([...(tableStyle?.children||[])].find(el=>el.localName==='tblStylePr'&&attr(el,'type')==='firstRow'),'pPr'));
  for(const row of rows){const cells=[];let col=0;
   const cellAlign=row===rows[0]&&attr(child(tblPr,'tblLook'),'firstRow')==='1'&&header||fallback;
   for(const cell of [...row.children].filter(c=>c.localName==='tc')){
    const pr=child(cell,'tcPr'),span=+(attr(child(pr||cell,'gridSpan'),'val')||1),merge=child(pr||cell,'vMerge');
    if(merge&&attr(merge,'val')!=='restart'){const above=spans.get(col);if(above)above.rowspan++;col+=span;continue}
    const shd=attr(child(pr||cell,'shd'),'fill'),bg=/^[a-f0-9]{6}$/i.test(shd)?'background-color:#'+shd+';':'';
    const content=[...cell.children].filter(c=>['p','tbl'].includes(c.localName)).map(c=>c.localName==='p'?paragraph(c,cellAlign):table(c));
    const align=content[0]?.align||cellAlign;
    const record={span,rowspan:1,content,html:content.map(c=>c.html).join(''),bg:bg+'text-align:'+align+';'};
    cells.push(record);if(merge)spans.set(col,record);else spans.delete(col);col+=span;
   }grid.push(cells);
  }
  const html='<table><tbody>'+grid.map(cells=>'<tr>'+cells.map(c=>'<td'+(c.span>1?' colspan="'+c.span+'"':'')+(c.rowspan>1?' rowspan="'+c.rowspan+'"':'')+(c.bg?' style="'+c.bg+'"':'')+'>'+c.html+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
  const cover=checkCover?readTableCover(grid):undefined;
  if(!cover&&grid.some(row=>row.some(cell=>cell.span>1||cell.rowspan>1||cell.content.length>1||cell.content.some(item=>!('plain' in item))))){
   complex++;
   return {html:'<div class="ps-word-table">'+html+'</div>'};
  }
  return {html,cover};
 }
 // Word fields contain cached display text, including TOC update instructions.
 // Track complex fields across paragraphs; skip only TOC, not normal field results.
 const elements=[],fields=[];let skippedTOC=0;
 const isTOC=instruction=>/^\s*TOC(?:\s|\\|$)/i.test(instruction);
 function gather(parent){for(const el of parent?.children||[]){
  if(el.localName==='p'||el.localName==='tbl'){elements.push(el);continue}
  if(el.localName==='sdt'){
   const gallery=descendants(el,'docPartGallery').some(g=>/table of contents|目录/i.test(attr(g,'val')));
   if(gallery){skippedTOC++;continue}
   gather(child(el,'sdtContent'));
  }else if(el.localName==='customXml')gather(el);
 }}
 gather(child(doc.documentElement,'body'));
 const toc=elements.map(el=>{
  if(el.localName!=='p')return false;
  let found=fields.some(f=>f.toc);
  const style=attr(child(child(el,'pPr'),'pStyle'),'val'),name=styleInfo(style).name||'';
  if(/^(?:TOC\s*\d+|TOCHeading|目录\s*\d*|目录标题)$/i.test(style)||/^TOC\s*\d+$/i.test(name))found=true;
  for(const node of el.getElementsByTagName('*')){
   if(node.localName==='fldSimple'&&isTOC(attr(node,'instr')))found=true;
   if(node.localName==='fldChar'){
    const kind=attr(node,'fldCharType');
    if(kind==='begin')fields.push({instruction:'',toc:false});
    else if(kind==='end'){if(fields.at(-1)?.toc)found=true;fields.pop()}
   }
   if(node.localName==='instrText'&&fields.length){const field=fields.at(-1);field.instruction+=node.textContent;field.toc=isTOC(field.instruction);if(field.toc)found=true}
  }
  return found||fields.some(f=>f.toc);
 });
 const blocks=[];
 for(const [i,el] of elements.entries()){
  const text=descendants(el,'t').map(t=>t.textContent).join('').replace(/\s/g,'');
  let next=i+1;while(next<elements.length&&!descendants(elements[next],'t').some(t=>t.textContent.trim())&&!toc[next])next++;
  const tocHeading=/^(目录|tableofcontents|contents)$/i.test(text)&&toc[next];
  if(toc[i]||tocHeading){skippedTOC++;continue}
  if(el.localName==='p'){const p=paragraph(el);if(p.text||p.html.includes('<img'))blocks.push({...p,type:'p'})}
  if(el.localName==='tbl')blocks.push({type:'table',...table(el,!blocks.length),text:''});
 }
 // A standalone week number belongs to the adjacent reporting period.
 for(let i=0;i<blocks.length-1;i++){
  const date=blocks[i],week=blocks[i+1];
  if(date.type==='p'&&week.type==='p'&&!week.html.includes('<img')&&/^报告周期[：:]/.test(date.plain)&&/^[（(]?第\s*\d+\s*周[）)]?$/.test(week.plain)){
   const suffix=week.plain.replace(/\s/g,'');date.plain=date.plain+' '+suffix;date.text=date.text+' '+suffix;
   date.html=date.html.replace(/<\/p>$/,' '+escapeHTML(suffix)+'</p>');blocks.splice(i+1,1);
  }
 }
 if(!blocks.length)throw Error('Word 文档没有可导入的正文');
 const texts=blocks.filter(b=>b.type==='p'&&b.plain),frequencies=new Map();
 texts.forEach(b=>frequencies.set(b.size,(frequencies.get(b.size)||0)+b.plain.length));const bodySize=[...frequencies].sort((a,b)=>b[1]-a[1])[0]?.[0]||11;
 const first=texts[0];
 const cover=blocks[0]?.cover;
 const title=!cover&&first&&short(first.plain)&&(
  /^(title|文档标题|标题)$/i.test(first.style)||/^(title|文档标题|标题)$/i.test(first.name)||
  !first.number&&!numberedTitle(first.text)&&!reportTopic(first.plain)&&
    (/(周报|简报)$/.test(first.plain)||first.level==null&&(first.size>=bodySize+3||first.bold))
 )?first:null;
 let issue=cover?.issue,imprint=cover?.imprint;
 const coverMetadata=new Set();
 if(cover||title){
  const coverIndex=cover?0:blocks.indexOf(title);
  for(const block of blocks.slice(coverIndex+1)){
   if(block.type!=='p'||block.html.includes('<img'))break;
   if(!issue&&issueLine.test(block.plain))issue=block.plain;
   else if(!imprint&&issueImprint.test(block.plain))imprint=block.plain;
   else break;
   coverMetadata.add(block);
  }
 }
 const candidates=sectionCandidates(blocks,title,bodySize);
 const inferred=[...candidates].some(b=>b.level!==0);
 const sections=[],intro=[];let active;
 const titleImages=block=>(block.html.match(/<img\b[^>]*>/g)||[]).map(img=>'<p>'+img+'</p>').join('');
 for(const [i,block] of blocks.entries()){
  if(block.cover||coverMetadata.has(block))continue;
  if(block===title){
   const images=titleImages(block);
   if(images)intro.push({type:'image',html:images});
   continue;
  }
  if(candidates.has(block)){
   active={...newSection(),title:block.text,html:titleImages(block),sourceHeading:true};
   sections.push(active);
   continue;
  }
  const sub=block.type==='p'&&block.plain&&(block.level>0&&block.level<9||short(block.text)&&(nestedHeading(block.text)||block.bold)&&!groupedItem(blocks,i));
  const html=sub?block.html.replace(/^<p\b/,'<h3').replace(/<\/p>$/,'</h3>'):block.html;
  if(active)active.html+=html;else intro.push({...block,html});
 }
 if(!sections.length)sections.push({...newSection(),title:'正文',html:intro.map(b=>b.html).join('')});
 
 const titleText=cover?.title||title?.plain||filename.replace(/\.docx$/i,'');
 const period=imprint||intro.find(b=>b.type==='p'&&/^报告周期[：:]/.test(b.plain))?.plain||'';
 const overview=intro.filter(b=>b.type==='p'&&!/^报告周期[：:]|^[（(]?第\s*\d+\s*周|^说明[：:]/.test(b.plain)).map(b=>b.plain).join(' ');
 const summary=text=>{const first=text.replace(/\s+/g,' ').trim().split(/[。！？]/)[0];if(Array.from(first).length<=50)return first;const excerpt=Array.from(first).slice(0,49).join('');const boundary=Math.max(excerpt.lastIndexOf('，'),excerpt.lastIndexOf('；'));return boundary>=12?excerpt.slice(0,boundary):excerpt+'…'};
 for(const section of sections){const el=document.createElement('div');el.innerHTML=section.html;section.sub=summary(el.textContent);section.html=clean(section.html||'<p><br></p>')}
 if(candidates.size&&intro.length)sections[0].html=clean(intro.map(b=>b.html).join(''))+sections[0].html;
 return {period,title:titleText,subtitle:issue||(overview?summary(overview):''),sections,warnings:[
  ...(skippedTOC?['已跳过 Word 自动目录、目录条目及目录更新提示，不作为周报正文导入。']:[]),
  ...(!title&&!cover?['未识别到明确的文档主标题，暂用文件名，请核对。']:[]),
  ...(!inferred?[]:['已根据编号、加粗、字号和相邻段落推断章节，请核对下方划分。']),
  ...(skippedImages.missing?['有 '+skippedImages.missing+' 张图片只有引用，Word 文件中缺少原图数据。']:[]),
  ...(skippedImages.external?['有 '+skippedImages.external+' 张图片使用外部链接，请将原图嵌入 Word 后导入。']:[]),
  ...(skippedImages.unsupported?['有 '+skippedImages.unsupported+' 张图片格式无法解析，可转换为 PNG、JPEG、WebP 或 GIF 后导入。']:[]),
  ...(complex?['含合并单元格、多段单元格或嵌套表格，已按原结构保留为导入表格块。']:[])
 ]};
}
export function applyWord(parsed,current){
 const doc=structuredClone(current);doc.sections=parsed.sections.map(s=>({...s,id:id()}));
 const original=doc.top.find(l=>l.role==='report-title')||doc.top.filter(l=>l.type==='text'&&l.size>=32).sort((a,b)=>b.size-a.size)[0];
 // Replace the cover's old title/subtitle/period slots together; moving each old
 // layer to the same y coordinate caused repeated imports to overlap.
 doc.top=doc.top.filter(l=>l.type!=='text'||(!l.role&&l!==original&&l.y<(original?.y??90)));
 const title={...layer(parsed.title,42,94,34),w:676,h:106,role:'report-title'};
 // Measure long titles so they remain within two lines of the allocated slot.
 const context=document.createElement('canvas').getContext('2d');
 while(title.size>20){context.font=title.size+'px "PingFang SC","Microsoft YaHei",sans-serif';if(context.measureText(title.text).width<=title.w*2)break;title.size--}
 doc.top.push(title);
 if(parsed.subtitle?.trim())doc.top.push({...layer(parsed.subtitle.trim(),42,215,18),w:676,h:52,role:'report-subtitle'});
 if(parsed.period?.trim()){
  const period={...layer(parsed.period.trim(),42,290,17),w:676,h:32,role:'report-period'};
  while(period.size>12){context.font=period.size+'px "PingFang SC","Microsoft YaHei",sans-serif';if(context.measureText(period.text).width<=period.w)break;period.size--}
  doc.top.push(period);
 }
 return doc;
}
