import {unzipSync,strFromU8} from 'fflate';
import {clean,escapeHTML,id,layer,newSection} from './model';
const NS='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const descendants=(el,name)=>[...el.getElementsByTagNameNS(NS,name)];
const child=(el,name)=>[...(el?.children||[])].find(n=>n.localName===name);
const attr=(el,name)=>el?.getAttributeNS(NS,name)||el?.getAttribute(name)||'';
function xml(text){const doc=new DOMParser().parseFromString(text,'application/xml');if(doc.querySelector('parsererror'))throw Error('Word 文档 XML 损坏');return doc}
const short=text=>text.length<=64&&!/[。！？；;]$/.test(text);
export function parseWord(buffer,filename){
 let files;
 try{files=unzipSync(new Uint8Array(buffer))}catch{throw Error('请选择有效的 .docx 文件，旧版 .doc 请先另存为 .docx')}
 if(!files['word/document.xml'])throw Error('Word 文件缺少正文');
 if(Object.values(files).reduce((sum,v)=>sum+v.length,0)>60000000)throw Error('Word 文件解压后过大，请拆分后导入');
 const doc=xml(strFromU8(files['word/document.xml']));
 const styles=new Map(),numbers=new Map(),abstracts=new Map(),counters=new Map();
 if(files['word/styles.xml'])for(const st of descendants(xml(strFromU8(files['word/styles.xml'])),'style'))styles.set(attr(st,'styleId'),st);
 function styleInfo(style,seen=new Set()){
  if(!style||seen.has(style))return {};seen.add(style);
  const st=styles.get(style);if(!st)return {};
  const base=styleInfo(attr(child(st,'basedOn'),'val'),seen),p=child(st,'pPr'),r=child(st,'rPr');
  return {...base,name:attr(child(st,'name'),'val'),outline:child(p||st,'outlineLvl')?+attr(child(p||st,'outlineLvl'),'val'):base.outline,
   size:child(r||st,'sz')?+attr(child(r||st,'sz'),'val')/2:base.size,bold:child(r||st,'b')?attr(child(r||st,'b'),'val')!=='0':base.bold,numPr:child(p||st,'numPr')||base.numPr};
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
 const relationships=new Map();
 if(files['word/_rels/document.xml.rels'])for(const r of xml(strFromU8(files['word/_rels/document.xml.rels'])).documentElement.children)relationships.set(r.getAttribute('Id'),r.getAttribute('Target'));
 function imageFor(img){
  const blip=[...img.getElementsByTagName('*')].find(x=>x.localName==='blip');const key=blip?.getAttribute('r:embed');const target=relationships.get(key);if(!target||target.includes('..'))return '';
  const path='word/'+target.replace(/^\//,'');const bytes=files[path];if(!bytes)return '';
  const ext=path.split('.').pop().toLowerCase(),mime={png:'png',jpg:'jpeg',jpeg:'jpeg',gif:'gif',webp:'webp'}[ext];if(!mime)return '';
  let str='';for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));return '<img src="data:image/'+mime+';base64,'+btoa(str)+'">';
 }
 function paragraph(p){
  const props=child(p,'pPr'),style=attr(child(props||p,'pStyle'),'val'),info=styleInfo(style);
  const text=descendants(p,'t').map(t=>t.textContent).join('').trim();
  const runs=descendants(p,'r'),sizes=runs.map(r=>+(attr(child(child(r,'rPr')||r,'sz'),'val')||0)/2).filter(Boolean);
  const size=sizes.length?Math.max(...sizes):info.size||11;
  const bold=runs.filter(r=>descendants(r,'t').some(t=>t.textContent.trim())).every(r=>{const b=child(child(r,'rPr')||r,'b');return b?attr(b,'val')!=='0':info.bold===true});
  const outline=child(props||p,'outlineLvl'),heading=(style+' '+info.name).match(/(?:Heading|标题)\s*([1-9])/i),level=outline?+attr(outline,'val'):info.outline??(heading?+heading[1]-1:undefined);
  const numPr=child(props||p,'numPr')||info.numPr;let number='',numLevel;
  if(numPr){const num=attr(child(numPr,'numId'),'val');numLevel=+(attr(child(numPr,'ilvl'),'val')||0);const levels=numbers.get(num);
   if(levels?.has(numLevel)){const counts=counters.get(num)||[];counts[numLevel]=(counts[numLevel]??(levels.get(numLevel).start-1))+1;counts.length=numLevel+1;counters.set(num,counts);
    const rule=levels.get(numLevel);number=rule.fmt==='bullet'?(rule.text||'•'):rule.text.replace(/%([1-9])/g,(_,n)=>numeral(counts[+n-1]??levels.get(+n-1)?.start??1,levels.get(+n-1)?.fmt));}
  }
  let html='';
  for(const el of p.children){
   const elems=el.localName==='r'?[el]:descendants(el,'r');
   let part='';
   for(const run of elems){
    let content='';for(const n of run.children){if(n.localName==='t')content+=escapeHTML(n.textContent);if(n.localName==='br')content+='<br>';if(n.localName==='tab')content+='　';if(n.localName==='drawing')content+=imageFor(n)}
    const rp=child(run,'rPr');if(child(rp||run,'b')&&attr(child(rp,'b'),'val')!=='0')content='<strong>'+content+'</strong>';if(child(rp||run,'i'))content='<em>'+content+'</em>';if(child(rp||run,'u'))content='<u>'+content+'</u>';
    part+=content;
   }
   if(el.localName==='hyperlink'){const url=relationships.get(el.getAttribute('r:id'));if(/^https?:\/\//i.test(url||''))part='<a href="'+escapeHTML(url)+'">'+part+'</a>'}
   html+=part;
  }
  return {text:(number?number+' ':'')+text,plain:text,number,numLevel,style,name:info.name||'',level,size,bold,html:'<p'+(numLevel>0?' style="padding-left:'+numLevel*24+'px;"':'')+'>'+(number?escapeHTML(number)+' ':'')+html+'</p>'};
 }
 let complex=0;
 function table(t){
  const rows=[...t.children].filter(r=>r.localName==='tr'),grid=[],spans=new Map();
  for(const row of rows){const cells=[];let col=0;
   for(const cell of [...row.children].filter(c=>c.localName==='tc')){
    const pr=child(cell,'tcPr'),span=+(attr(child(pr||cell,'gridSpan'),'val')||1),merge=child(pr||cell,'vMerge');
    if(merge&&attr(merge,'val')!=='restart'){const above=spans.get(col);if(above)above.rowspan++;col+=span;continue}
    const shd=attr(child(pr||cell,'shd'),'fill'),bg=/^[a-f0-9]{6}$/i.test(shd)?'background-color:#'+shd+';':'';
    const record={span,rowspan:1,html:[...cell.children].map(c=>c.localName==='p'?paragraph(c).html:c.localName==='tbl'?table(c):'').join(''),bg};
    cells.push(record);if(merge)spans.set(col,record);else spans.delete(col);col+=span;
   }grid.push(cells);
  }
  const html='<table><tbody>'+grid.map(cells=>'<tr>'+cells.map(c=>'<td'+(c.span>1?' colspan="'+c.span+'"':'')+(c.rowspan>1?' rowspan="'+c.rowspan+'"':'')+(c.bg?' style="'+c.bg+'"':'')+'>'+c.html+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
  if(/colspan|rowspan|<table>.*<table>/s.test(html)){complex++;return '<div class="ps-word-table">'+html+'</div>'}
  return html;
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
  if(el.localName==='tbl')blocks.push({type:'table',html:table(el),text:''});
 }
 // A standalone week number belongs to the adjacent reporting period.
 for(let i=0;i<blocks.length-1;i++){
  const date=blocks[i],week=blocks[i+1];
  if(date.type==='p'&&week.type==='p'&&/^报告周期[：:]/.test(date.plain)&&/^[（(]?第\s*\d+\s*周[）)]?$/.test(week.plain)){
   const suffix=week.plain.replace(/\s/g,'');date.plain=date.plain+' '+suffix;date.text=date.text+' '+suffix;
   date.html=date.html.replace(/<\/p>$/,' '+escapeHTML(suffix)+'</p>');blocks.splice(i+1,1);
  }
 }
 if(!blocks.length)throw Error('Word 文档没有可导入的正文');
 const texts=blocks.filter(b=>b.type==='p'&&b.plain),frequencies=new Map();
 texts.forEach(b=>frequencies.set(b.size,(frequencies.get(b.size)||0)+b.plain.length));const bodySize=[...frequencies].sort((a,b)=>b[1]-a[1])[0]?.[0]||11;
 const first=texts[0];
 const title=first&&short(first.plain)&&(/title|标题$/i.test(first.style+' '+first.name)||first.size>=bodySize+3&&first.level!==0||first.bold&&first.level==null&&!/^(第|[一二三四五六七八九十]+[、.]|\d+[.、])/.test(first.plain))?first:null;
 const numbered=t=>/^(?:第[一二三四五六七八九十百\d]+[章节篇部]|[一二三四五六七八九十]+[、．.]|\d+[、．.]\s*\D)/.test(t)&&!/^\d+\.\d/.test(t);
 const nested=t=>/^(?:[（(][一二三四五六七八九十\d]+[）)]|\d+\.\d+)/.test(t);
 const visual=texts.filter(b=>b!==title&&short(b.plain)&&!nested(b.text)&&(b.bold||b.size>bodySize)&&b.numLevel!==1);
 const maxVisual=Math.max(bodySize,...visual.map(b=>b.size));
 const explicit=texts.some(b=>b!==title&&b.level===0);
 const topCandidates=texts.filter(b=>b!==title&&short(b.plain)&&!nested(b.text)&&(b.level===0||numbered(b.text)&&b.level==null&&(b.numLevel==null||b.bold)||b.numLevel===0&&b.bold));
 const fallback=visual.filter(b=>b.level==null&&b.size===maxVisual&&(b.size>bodySize||b.bold));
 const candidates=new Set(topCandidates.length?topCandidates:fallback);
 const sections=[],intro=[];let active;
 for(const block of blocks){
  if(block===title)continue;
  if(candidates.has(block)){
   active={...newSection(),title:block.text,html:'',sourceHeading:true};sections.push(active);continue;
  }
  const sub=block.type==='p'&&(block.level>0||short(block.text)&&nested(block.text)||short(block.text)&&block.bold);
  const html=sub?'<h3>'+escapeHTML(block.text)+'</h3>':block.html;
  if(active)active.html+=html;else intro.push(block);
 }
 if(!sections.length)sections.push({...newSection(),title:'正文',html:intro.map(b=>b.html).join('')});
 
 const titleText=title?.plain||filename.replace(/\.docx$/i,'');
 const period=intro.find(b=>b.type==='p'&&/^报告周期[：:]/.test(b.plain))?.plain||'';
 const overview=intro.filter(b=>b.type==='p'&&!/^报告周期[：:]|^[（(]?第\s*\d+\s*周|^说明[：:]/.test(b.plain)).map(b=>b.plain).join(' ');
 const summary=text=>{const first=text.replace(/\s+/g,' ').trim().split(/[。！？]/)[0];if(Array.from(first).length<=50)return first;const excerpt=Array.from(first).slice(0,49).join('');const boundary=Math.max(excerpt.lastIndexOf('，'),excerpt.lastIndexOf('；'));return boundary>=12?excerpt.slice(0,boundary):excerpt+'…'};
 for(const section of sections){const el=document.createElement('div');el.innerHTML=section.html;section.sub=summary(el.textContent);section.html=clean(section.html||'<p><br></p>')}
 if(candidates.size&&intro.length)sections[0].html=clean(intro.map(b=>b.html).join(''))+sections[0].html;
 return {period,title:titleText,subtitle:overview?summary(overview):'',sections,warnings:[
  ...(skippedTOC?['已跳过 Word 自动目录、目录条目及目录更新提示，不作为周报正文导入。']:[]),
  ...(!title?['未识别到明确的文档主标题，暂用文件名，请核对。']:[]),
  ...(explicit?[]:['已根据编号、加粗、字号和相邻段落推断章节，请核对下方划分。']),
  ...(complex?['含合并单元格或嵌套表格，已按原结构保留为导入表格块。']:[])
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
