import {sectionCandidates} from './section-detection';
import {decorateRiskTables} from './risk-badges';
import themes from './themes.json';
import {applyReportStyle,trimReportEnd} from './report-design';
import sample from './sample.json';
import DOMPurify from 'dompurify';
import {marked} from 'marked';
import Turndown from 'turndown';
export {themes};
export const id=()=>crypto.randomUUID();
export const escapeHTML=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const imageOK=s=>typeof s==='string'&&/^data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(s);
export function clean(html,{trimEnd=false}={}){
 const tmp=document.createElement('div');tmp.innerHTML=DOMPurify.sanitize(String(html),{ALLOWED_TAGS:['p','div','br','h1','h2','h3','h4','strong','b','i','em','u','s','a','ol','ul','li','span','blockquote','img','pre','code','table','thead','tbody','tr','th','td'],ALLOWED_ATTR:['href','src','alt','class','style','data-chart-id','data-news-card','data-report-style','align','colspan','rowspan','start','value']});
 for(const el of tmp.querySelectorAll('[style]')){
  const allowed={
   color:/^(#[a-f0-9]{3,8}|rgba?\([\d\s.,%]+\)|[a-z]+)$/i,
   'background-color':/^(#[a-f0-9]{3,8}|rgba?\([\d\s.,%]+\)|[a-z]+)$/i,
   'font-size':/^(12|14|16|18|20|24|28|32)px$/,
   'font-family':/^(sans-serif|serif|monospace|PosterSerif)$/i,
   'text-align':/^(left|center|right|justify)$/,
   'padding-left':/^\d+(px|em)$/,
   width:/^\d+(\.\d+)?px$/,
   height:/^\d+(\.\d+)?px$/
  };
  const entries=Object.entries(allowed).map(([k,check])=>[k,el.style.getPropertyValue(k)]).filter(([,v],i)=>v&&Object.values(allowed)[i].test(v));
  el.removeAttribute('style');
  for(const [k,v] of entries)el.style.setProperty(k,v);
 }
 for(const node of tmp.querySelectorAll('[align]')){
  const align=node.getAttribute('align').toLowerCase();
  if(node.matches('td,th,p')&&!node.style.textAlign&&/^(left|center|right|justify)$/.test(align))node.style.textAlign=align;
  node.removeAttribute('align');
 }
 for(const [attrName,tagName] of [['start','OL'],['value','LI']]){
  for(const el of tmp.querySelectorAll('['+attrName+']')){
   if(el.tagName!==tagName||!/^-?\d{1,9}$/.test(el.getAttribute(attrName)))el.removeAttribute(attrName);
  }
 }
 for(const cell of tmp.querySelectorAll('td,th')){
  if(cell.style.textAlign||cell.matches('[class*=ql-align-]'))cell.setAttribute('data-source-align','true');
  else if(cell.getAttribute('data-source-align')==='true')cell.style.textAlign='left';
 }
 for(const node of tmp.querySelectorAll('[data-report-style]')){if(node.matches('p,h3,h4,li,blockquote'))applyReportStyle(node,node.getAttribute('data-report-style'));else node.removeAttribute('data-report-style')}
 for(const a of tmp.querySelectorAll('a'))if(!/^https?:\/\//i.test(a.getAttribute('href')||''))a.removeAttribute('href');
 for(const img of tmp.querySelectorAll('img'))if(!imageOK(img.getAttribute('src')))img.remove();
 decorateRiskTables(tmp);
 if(trimEnd)trimReportEnd(tmp);
 return tmp.innerHTML;
}
export const layer=(text,x,y,size=32)=>({id:id(),type:'text',text,x,y,w:610,h:Math.ceil(size*1.7),size,color:'#ffffff',font:'系统黑体'});
export const newSection=()=>({id:id(),title:'新栏目',sub:'',html:'<p>填写本期进展。</p>',charts:[]});
export function template(index=0){
 const key=['6G 场景验证项目','山海研究札记','城市联络简报'][index];const top=[layer('6G',42,28,26),layer(key,42,99,52),layer('项目进展双周同步',45,192,29),layer('填写汇报周期',45,248,19)];
 top[0].w=85;top[0].h=48;
 // The preset logo is an editable image layer.
 const logo={id:id(),type:'image',src:require('../icon.png'),x:42,y:27,w:40,h:40};top[0].x=93;
 const names=[null,['研究动态','合作交流','研发记录','方法实践','团队贡献'],['行业观察','生态合作','项目推进','实践分享','人物纪事']][index];
 return {version:1,theme:structuredClone(themes[index]),top:[logo,...top],bottom:[{...layer('2026年XX月XX日 | 编发：NGC项目组',30,83,22),w:700,h:44,align:'center',role:'imprint'}],sections:sample.map((s,i)=>({...structuredClone(s),title:names?.[i]||s.title,id:id()}))};
}
export const asBase64=text=>{const bytes=new TextEncoder().encode(text);let str='';for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(str)};
const fromBase64=text=>new TextDecoder().decode(Uint8Array.from(atob(text),c=>c.charCodeAt(0)));
export function validate(d){
 if(!d||d.version!==1||!['top','middle','bottom'].every(k=>imageOK(d.theme?.[k]))||!['ink','card','plaque'].every(k=>/^#[a-f0-9]{6}$/i.test(d.theme[k])))throw Error('主题数据不完整');
 for(const key of ['top','bottom']){
  if(!Array.isArray(d[key]))throw Error('画布格式无效');
  for(const l of d[key]){
   if(!['text','image'].includes(l.type)||!['x','y','w','h'].every(k=>Number.isFinite(l[k]))||l.w<=0||l.h<=0)throw Error('画布图层无效');
   if(l.type==='image'?!imageOK(l.src):typeof l.text!=='string'||!Number.isFinite(l.size))throw Error('图层内容无效');
   l.id=id();
  }
 }
 if(!Array.isArray(d.sections))throw Error('缺少栏目');
 for(const s of d.sections){
  if(typeof s.title!=='string'||!s.title.trim()||typeof s.html!=='string'||!Array.isArray(s.charts))throw Error('每个栏目需有主标题与正文');
  s.id=id();s.sub=String(s.sub||'');s.html=clean(s.html);
  for(const c of s.charts){if(!['timeline','gantt'].includes(c.type)||!Array.isArray(c.rows))throw Error('图表数据无效');if(c.type==='timeline'&&!['vertical','horizontal',undefined].includes(c.layout))throw Error('里程碑布局无效');c.id=typeof c.id==='string'&&/^[\w-]{1,80}$/.test(c.id)?c.id:id();for(const r of c.rows){if(typeof r.name!=='string'||!validDate(r.start)||!validDate(r.end)||r.end<r.start)throw Error('图表日期无效')}}
 }
 return d;
}
export const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const td=new Turndown({headingStyle:'atx',br:'\\'});
td.keep(['table']);
td.addRule('word-table',{filter:node=>node.classList?.contains('ps-word-table'),replacement:(_,node)=>'\n\n'+node.outerHTML+'\n\n'});
td.addRule('project-chart',{filter:node=>node.hasAttribute?.('data-chart-id'),replacement:(_,node)=>'\n\n'+node.outerHTML+'\n\n'});
export function markdown(d){
 const body=d.sections.map(s=>'## '+s.title+'\n\n'+(s.sub?'_'+s.sub+'_\n\n':'')+td.turndown(s.html)+s.charts.map(c=>'\n\n'+(c.type==='gantt'?'甘特图':'里程碑')+'\n'+c.rows.map(r=>'- '+r.start+' 至 '+r.end+' '+r.name).join('\n')).join('')).join('\n\n');
 return '# '+(d.top.find(l=>l.type==='text'&&l.size>=32)?.text||'项目双周同步')+'\n\n'+body+'\n\n<!-- poster-studio-v1 '+asBase64(JSON.stringify(d))+' -->\n';
}
export function importMD(text,current,onSkippedImages=()=>{}){
 const marker=text.match(/<!-- poster-studio-v1 ([A-Za-z0-9+/=]+) -->/);
 let doc=marker?validate(JSON.parse(fromBase64(marker[1]))):structuredClone(current);
 const readable=text.replace(/<!-- poster-studio-v1 [\s\S]*?-->/g,'').trim();
 if(marker&&markdown(doc).split('<!-- poster-studio-v1')[0].trim()===readable)return doc;
 // Quill treats TH as a paragraph and whitespace between THEAD/TBODY as an extra row.
 const renderer=new marked.Renderer();
 let skippedImages=0;
 renderer.image=({href,text})=>{
  if(imageOK(href))return '<img src="'+escapeHTML(href)+'" alt="'+escapeHTML(text)+'">';
  skippedImages++;
  const label=escapeHTML(text||'图片');
  return /^https?:\/\//i.test(href)?'<a href="'+escapeHTML(href)+'">'+label+'</a>':label;
 };
 function headingImages(text){
  const box=document.createElement('div');
  box.innerHTML=clean(marked.parseInline(text,{renderer}));
  const images=[...box.querySelectorAll('img')];
  return {
   title:box.textContent.trim()||images[0]?.alt||'正文',
   html:images.map(image=>'<p>'+image.outerHTML+'</p>\n').join(''),
  };
 }
 renderer.table=function({header,rows}){
  const row=cells=>'<tr>'+cells.map(cell=>{
   const value=this.parser.parseInline(cell.tokens);
   return '<td style="text-align:'+(cell.align||'left')+'">'+(cell.header?'<strong>'+value+'</strong>':value)+'</td>';
  }).join('')+'</tr>';
  return '<table><tbody>'+[header,...rows].map(row).join('')+'</tbody></table>';
 };
 const sections=[];let title='正文',lines=[],coverImages='';
 function flush(){if(lines.some(x=>x.trim())||title!=='正文'){sections.push({...newSection(),title,html:clean(marked.parse(lines.join(''),{renderer,breaks:true}))});lines=[]}}
 const blocks=[];
 for(const token of marked.lexer(readable)){
  if(token.type==='heading'&&token.depth===1&&!blocks.length){
   const heading=headingImages(token.text);
   const item=doc.top.find(l=>l.type==='text'&&l.size>=32);if(item)item.text=heading.title;
   coverImages+=heading.html;
   continue;
  }
  if(token.type==='space'){if(blocks.length)blocks.at(-1).raw+=token.raw;continue}
  // An isolated "1. Heading" can be parsed as a Markdown list. Preserve real lists verbatim.
  if(token.type==='list'&&token.ordered&&token.items.length===1&&!token.raw.trim().includes('\n')){
   const text=token.raw.trim();
   blocks.push({type:'p',raw:token.raw,text,plain:text,html:token.raw,size:11,bold:false});
  }else if(token.type==='paragraph'||token.type==='heading'){
   const explicit=token.type==='heading';
   const parts=explicit?[token.raw]:token.raw.split(/(?<=\n)/);
   for(const raw of parts){
    const value=explicit?token.text:raw.trim();
    const bold=value.match(/^(?:\*\*(.+)\*\*|__(.+)__)$/);
    const text=(bold?.[1]||bold?.[2]||value).trim();
    blocks.push({type:'p',raw,text,plain:text,html:raw,bold:!!bold,size:11,level:explicit?Math.max(0,token.depth-2):undefined});
   }
  }else blocks.push({type:token.type,raw:token.raw});
 }
 const candidates=sectionCandidates(blocks,null,11);
 for(const b of blocks){
  if(candidates.has(b)){
   flush();
   const heading=headingImages(b.text);
   title=heading.title;
   if(heading.html)lines.push(heading.html+'\n');
  }
  else lines.push(b.raw);
 }
 flush();
 if(!sections.length&&coverImages)sections.push({...newSection(),title:'正文',html:''});
 if(!sections.length)throw Error('Markdown 没有可导入的内容');
 if(coverImages)sections[0].html=coverImages+sections[0].html;
 if(skippedImages)onSkippedImages(skippedImages);
 doc.sections=sections;
 return doc;
}
export function newsSection(raw){
 const rows=JSON.parse(raw);if(!Array.isArray(rows)||!rows.length)throw Error('请提供非空 JSON 数组');
 let html='';for(const [i,r] of rows.entries()){
  const t=r?.title??r?.标题,s=r?.summary??r?.概述,url=r?.url??r?.link??r?.链接;
  if(![t,s,url].every(x=>typeof x==='string'&&x.trim())||!/^https?:\/\//i.test(url)||!URL.canParse(url))throw Error('第 '+(i+1)+' 条需填写标题、概述及有效的 http(s) 链接');
  html+='<h3>'+escapeHTML(t)+'</h3><p>'+escapeHTML(s)+'</p><p><a href="'+escapeHTML(url)+'">查看原文</a></p>';
 }return {...newSection(),title:'6G 资讯',html};
}
const db=new Promise((resolve,reject)=>{let req=indexedDB.open('dsh-poster-studio-v1',1);req.onupgradeneeded=()=>req.result.createObjectStore('drafts');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
export async function store(key,value){let base=await db;return new Promise((res,rej)=>{const tx=base.transaction('drafts',value===undefined?'readonly':'readwrite');const st=tx.objectStore('drafts');let q=value===undefined?st.get(key):st.put(value,key);tx.oncomplete=()=>res(q.result);tx.onabort=()=>rej(tx.error);tx.onerror=()=>rej(tx.error)})}
export async function readImage(file){return new Promise((ok,bad)=>{const r=new FileReader;r.onerror=()=>bad(Error('图片读取失败'));r.onload=async()=>{try{if(!imageOK(r.result))throw Error('请选择 PNG、JPEG、WebP 或 GIF 图片');const img=new Image();img.src=r.result;await img.decode();ok(r.result)}catch(e){bad(e)}};r.readAsDataURL(file)})}
