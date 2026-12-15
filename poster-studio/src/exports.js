import {pdfPages} from './pdf-layout';
import html2canvas from 'html2canvas';
import {jsPDF} from 'jspdf';
import {asBase64,escapeHTML,markdown} from './model';
async function saveFile(name,body,type,host,root){
 const blob=new Blob([body],{type});
 if(host){
  const data=await new Promise((resolve,reject)=>{
   const reader=new FileReader();
   reader.onload=()=>resolve(reader.result.split(',')[1]);
   reader.onerror=()=>reject(reader.error);
   reader.readAsDataURL(blob);
  });
  try{
   const file=await host({action:'save',name,data});
   return '已保存到下载文件夹 · '+file;
  }catch(error){
   console.warn('DSH 文件保存失败',error.message);
  }
 }
 const link=document.createElement('a');
 link.href=URL.createObjectURL(blob);
 link.download=name;
 root.appendChild(link);
 link.click();
 link.remove();
 setTimeout(()=>URL.revokeObjectURL(link.href),60000);
 return '已请求下载 · '+name;
}
export async function prepareExport(doc,host){
 const name=titleOf(doc).replace(/[\\/:*?"<>|]/g,'_').slice(0,70);
 if(host){
  let capabilities;
  try{capabilities=JSON.parse(await host({action:'capabilities'}))}
  catch(e){
   if(/不支持此操作|DSH 输出命令不可用/.test(e.message))throw Error('导出宿主尚未更新。请完全退出 DSH（macOS 使用 ⌘Q，Windows 使用退出），重新打开后再导出；仅刷新页面无效。');
   throw e;
  }
  if(capabilities?.exportProtocol!==1)throw Error('导出界面与宿主版本不一致，请完全退出并重新打开 DSH 后重试。');
  const selected=JSON.parse(await host({action:'export-dialog',name}));
  if(selected.cancelled)return null;
  if(!['editable','posterMail','longPDF','pdf','png','md'].includes(selected.kind)||!selected.token)throw Error('保存窗口返回格式无效');
  return {kind:selected.kind,write:async(_,body,type)=>{
   const data=await blobData(new Blob([body],{type}));
   const path=await host({action:'export-write',token:selected.token,data});
   return '已保存 · '+path;
  }};
 }
 if(!window.showSaveFilePicker)throw Error('当前环境无法选择保存位置，请在 DSH 桌面会话中使用导出。');
 try{
  const handle=await window.showSaveFilePicker({suggestedName:name+'.eml',types:[
   {description:'邮件 (.eml)',accept:{'message/rfc822':['.eml']}},
   {description:'PDF (.pdf)',accept:{'application/pdf':['.pdf']}},
   {description:'图片 (.png)',accept:{'image/png':['.png']}},
   {description:'Markdown (.md)',accept:{'text/markdown':['.md']}}
  ]});
  const extension=handle.name.split('.').pop().toLowerCase(),kind={eml:'editable',pdf:'longPDF',png:'png',md:'md'}[extension];
  if(!kind)throw Error('请选择邮件、PDF、PNG 或 Markdown 格式');
  return {kind,write:async(_,body,type)=>{const stream=await handle.createWritable();try{await stream.write(new Blob([body],{type}));await stream.close()}catch(e){await stream.abort().catch(()=>{});throw e}return '已保存 · '+handle.name}};
 }catch(e){if(e.name==='AbortError')return null;throw e}
}
function blobData(blob){
 return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob)});
}
function textBody(doc){
 const layers=zone=>doc[zone].filter(l=>l.type==='text').map(l=>l.text).join('\n');
 const rows=doc.sections.map(s=>{
  const wrapper=document.createElement('div');
  wrapper.innerHTML=s.html;
  wrapper.querySelectorAll('a').forEach(a=>{if(a.href)a.append(' '+a.href)});
  wrapper.querySelectorAll('td,th').forEach(el=>el.after('\t'));
  wrapper.querySelectorAll('br,p,h1,h2,h3,li,blockquote,tr').forEach(el=>el.after('\n'));
  const charts=s.charts.flatMap(c=>[c.title,...c.rows.map(r=>[r.start,r.end!==r.start?r.end:'',r.name,r.note].filter(Boolean).join(' '))]);
  return [s.title,s.sub,wrapper.textContent.trim(),...charts].filter(Boolean).join('\n');
 });
 return [layers('top'),...rows,layers('bottom')].filter(Boolean).join('\n\n');
}
export async function compose(doc,host,root,poster,kind){
 if(doc.sections.some(s=>!s.title.trim()))throw Error('请填写栏目主标题');
 const subject=titleOf(doc)+' · 双周同步',body=textBody(doc);
 if(host){
  const rich=/Win/i.test(navigator.platform)?await mailContent(doc,poster,kind==='posterMail'):undefined;
  const result=await host({action:'draft',subject,body,rich});
  if(result==='draft')return 'Outlook 草稿已打开';
 }
 const url=new URL('https://outlook.office.com/mail/deeplink/compose');
 url.search='?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
 const a=document.createElement('a');
 a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';root.appendChild(a);a.click();a.remove();
 return '已请求 Outlook 网页版撰写邮件。长文如有截断，请使用 EML 导出。';
}
const titleOf=d=>d.top.find(l=>l.type==='text'&&l.size>=32)?.text||'项目双周同步';
const projectFieldSelector='p:is([data-report-style$="-projectfield"],[data-report-style$="-projectissue"],[data-report-style$="-practiceresult"]):has(> strong:first-child)';
function arrangeCapturedFields(root){
 const view=root.ownerDocument.defaultView;
 for(const field of root.querySelectorAll(projectFieldSelector)){
  const label=field.firstElementChild,style=view.getComputedStyle(field);
  const labelWidth=parseFloat(view.getComputedStyle(label).width);
  if(!(labelWidth>0))continue;
  const inset=Math.max(0,parseFloat(style.paddingLeft)-labelWidth);
  const body=root.ownerDocument.createElement('span');
  body.style.minWidth='0';
  for(const node of [...field.childNodes])if(node!==label)body.append(node);
  field.append(body);
  Object.assign(field.style,{display:'grid',gridTemplateColumns:labelWidth+'px minmax(0,1fr)',alignItems:'start'});
  field.style.setProperty('padding-left',inset+'px','important');
  Object.assign(label.style,{float:'none',marginLeft:'0',width:'auto'});
 }
}

async function capture(node,options={}){
 await document.fonts.ready;
 await Promise.all([...node.querySelectorAll('img')].map(i=>i.decode()));
 return html2canvas(node,{backgroundColor:null,scale:1.25,...options,logging:false,onclone:(_,root)=>{
  root.closest('.ps-paper').style.zoom='1';
  root.querySelectorAll('.ps-grip').forEach(x=>x.remove());
  for(const x of [root,...root.querySelectorAll('.ps-selected')])x.style.outline='none';
  arrangeCapturedFields(root);
 }});
}
function parts(canvas,height){
 let out=[];for(let y=0;y<canvas.height;y+=height){const c=document.createElement('canvas');c.width=canvas.width;c.height=Math.min(height,canvas.height-y);c.getContext('2d').drawImage(canvas,0,y,c.width,c.height,0,0,c.width,c.height);out.push(c)}return out;
}
function message(doc,html,images){
 let seq=crypto.randomUUID(),alt='alternative-'+seq,rel='related-'+seq;
 const lines=s=>(s.match(/.{1,76}/g)||[]).join('\r\n');
 const body=(type,t)=>'Content-Type: '+type+'; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n'+lines(asBase64(t));
 const plain=textBody(doc);
 return ['X-Unsent: 1','Subject: =?UTF-8?B?'+asBase64(titleOf(doc).slice(0,36))+'?=','MIME-Version: 1.0','Content-Type: multipart/alternative; boundary="'+alt+'"','','--'+alt,body('text/plain',plain),'--'+alt,'Content-Type: multipart/related; boundary="'+rel+'"','','--'+rel,body('text/html',html),...images.flatMap(([cid,data])=>['--'+rel,'Content-Type: '+data.slice(5,data.indexOf(';')),'Content-ID: <'+cid+'>','Content-Disposition: inline','Content-Transfer-Encoding: base64','',lines(data.split(',')[1])]),'--'+rel+'--','--'+alt+'--',''].join('\r\n');
}
export async function deliver(kind,doc,poster,host,destination){
 const write=destination?.write||((name,body,type)=>saveFile(name,body,type,host,poster.closest("dialog")));
 const name=titleOf(doc).replace(/[\\/:*?"<>|]/g,'_').slice(0,70);
 if(!doc.sections.every(s=>s.title.trim()))throw Error('请填写所有栏目主标题');
 if(kind==='md'){return write(name+'.md',markdown(doc),'text/markdown;charset=utf-8')}
 if(kind==='editable'||kind==='posterMail'){
  const {html,images}=await mailContent(doc,poster,kind==='posterMail');
  return write(name+(kind==='editable'?'·正文可编辑':'·海报')+'.eml',message(doc,html,images),'message/rfc822');
 }
 if(kind==='png'){
  const canvas=await capture(poster);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob)throw Error('图片生成失败，请缩短内容后重试');
  return write(name+'.png',blob,'image/png');
 }
 // A4 width at 300 DPI. Capture bounded strips rather than a huge full-height canvas.
 await document.fonts.ready;
 await Promise.all([...poster.querySelectorAll('img')].map(img=>img.decode()));
 const logicalWidth=poster.offsetWidth,logicalHeight=poster.scrollHeight,w=210;
 const scale=Math.max(3.3,Math.ceil((300*w/25.4)/logicalWidth*100)/100);
 const longPage=kind==='longPDF';
 const bounds=poster.getBoundingClientRect(),zoom=bounds.width/logicalWidth;
 const breakpoints=[...poster.querySelectorAll('.ps-body > *, .ps-body tr, .ps-body li')].map(node=>{
  return Math.ceil((node.getBoundingClientRect().bottom-bounds.top)/zoom);
 });
 const pages=pdfPages(logicalWidth,logicalHeight,longPage,breakpoints);
 const pdf=new jsPDF({unit:'mm',orientation:pages[0].height>=w?'portrait':'landscape',format:[w,pages[0].height],compress:true});
 for(const [index,page] of pages.entries()){
  if(index)pdf.addPage([w,page.height],page.height>=w?'portrait':'landscape');
  for(let offset=0;offset<page.pixels;offset+=1400){
   const height=Math.min(1400,page.pixels-offset);
   const canvas=await capture(poster,{scale,width:logicalWidth,height,y:page.y+offset});
   pdf.addImage(canvas.toDataURL('image/png'),'PNG',0,offset*w/logicalWidth,w,height*w/logicalWidth,undefined,'FAST');
   canvas.width=canvas.height=0;
  }
 }
 const saved=await write(name+(longPage?'·长页':'·A4')+'.pdf',pdf.output('blob'),'application/pdf');
 return saved+(longPage&&pages.length>1?'（超长内容已自动分为 '+pages.length+' 张连续长页）':'');
}

// Tile the background without placing fixed-height images beside editable text.
async function mailPaper(source,width,attachment){
 const texture=new Image();texture.src=source;await texture.decode();
 const canvas=document.createElement('canvas');
 const period=Math.max(1,Math.round(width*texture.naturalHeight/texture.naturalWidth));
 canvas.width=width;
 canvas.height=Math.min(period,4096);
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='#113847';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.drawImage(texture,0,0,canvas.width,period);
 const [r,g,b]=ctx.getImageData(Math.round(width*.03),Math.floor(canvas.height/2),1,1).data;
 const color='#'+[r,g,b].map(x=>x.toString(16).padStart(2,'0')).join('');
 return {cid:attachment(canvas.toDataURL('image/png')),color};
}

function mailTable(width,content){
 return '<table role="presentation" width="'+width+'" align="center" border="0" cellpadding="0" cellspacing="0" style="width:'+width+'px;max-width:100%;margin:0 auto;table-layout:fixed;border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt;font-family:\'PingFang SC\',\'Microsoft YaHei\',SimHei,sans-serif"><tr>'+content+'</tr></table>';
}

function mailImageRow(width,image){
 return mailTable(width,'<td style="padding:0;font-size:0;line-height:0;mso-line-height-rule:exactly">'+image+'</td>');
}

const mailBlockHeight=1000;
function splitMailTable(source,copy,relative,ratio){
 const tableBounds=relative(source);
 if((tableBounds.bottom-tableBounds.top)*ratio<=mailBlockHeight||
    source.tBodies.length!==1||source.tFoot||source.caption)return [{node:copy,...tableBounds}];
 const body=source.tBodies[0],copyBody=copy.tBodies[0];
 const rows=[...body.rows],copies=[...copyBody.rows];
 const parts=[];
 let table=copy,top=tableBounds.top,end=0;
 for(const [i,row] of rows.entries()){
  const bounds=relative(row);
  if(i>0&&i>=end&&(bounds.bottom-top)*ratio>mailBlockHeight){
   parts.push({node:table,top,bottom:bounds.top});
   table=copy.cloneNode(false);
   table.append(copyBody.cloneNode(false));
   top=bounds.top;
  }
  if(table!==copy)table.tBodies[0].append(copies[i]);
  // Leave vertical merges together, including a rowspan of zero (the rest of the body).
  end=Math.max(end,...[...row.cells].map(cell=>cell.rowSpan===0?rows.length:i+cell.rowSpan));
 }
 return [...parts,{node:table,top,bottom:tableBounds.bottom}];
}

// Keep Word's layout tables short by breaking between complete editable blocks.
function mailBodyBlocks(body,clone,relative,ratio){
 const sourceNodes=[...body.childNodes],copies=[...clone.childNodes],groups=[];
 const blocks=sourceNodes.flatMap((node,i)=>node.nodeType!==Node.ELEMENT_NODE
  ?[{node:copies[i]}]
  :node.matches('table')?splitMailTable(node,copies[i],relative,ratio):[{node:copies[i],...relative(node)}]);
 let group=document.createElement('div'),top=relative(body).top;
 groups.push({group,top});
 for(const block of blocks){
  if(group.children.length&&(block.bottom-top)*ratio>mailBlockHeight){
   top=block.top;
   group=document.createElement('div');
   groups.push({group,top});
  }
  group.append(block.node);
 }
 clone.append(...groups.map(({group})=>group));
 return groups;
}

function mailCard(width,paper,offset,gutter,content){
 const edge='<td width="'+gutter+'" style="width:'+gutter+'px;padding:0;font-size:0;line-height:0"></td>';
 const inner='<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="width:100%;table-layout:fixed;border-collapse:collapse"><tr>'+edge+content+edge+'</tr></table>';
 const wordOpen='<!--[if mso]><v:rect xmlns:v="urn:schemas-microsoft-com:vml" fill="true" stroke="false" style="width:'+width*.75+'pt"><v:fill type="tile" src="'+paper.cid+'" color="'+paper.color+'"/><v:textbox inset="0,0,0,0" style="mso-fit-shape-to-text:true"><![endif]-->';
 const wordClose='<!--[if mso]><p style="margin:0;mso-hide:all"><o:p>&nbsp;</o:p></p></v:textbox></v:rect><![endif]-->';
 return mailTable(width,'<td bgcolor="'+paper.color+'" background="'+paper.cid+'" style="padding:0;vertical-align:top;background-image:url(\''+paper.cid+'\');background-repeat:repeat-y;background-size:100% auto;background-position:0 '+(-offset)+'px">'+wordOpen+inner+wordClose+'</td>');
}

function mailHTML(content){
 return '<html xmlns:o="urn:schemas-microsoft-com:office:office"><head><meta charset="UTF-8">'+
  '<!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->'+
  '</head><body style="margin:0;padding:0">'+content+'</body></html>';
}

function mailProjectField(paragraph,labelWidth){
 const label=paragraph.firstElementChild;
 const {paddingTop,paddingBottom,paddingLeft,paddingRight}=paragraph.style;
 const table=document.createElement('table');
 table.setAttribute('role','presentation');
 table.setAttribute('width','100%');
 table.cellPadding='0';
 table.cellSpacing='0';
 table.style.cssText=paragraph.style.cssText;
 Object.assign(table.style,{padding:'0',width:'100%',tableLayout:'fixed',borderCollapse:'separate'});
 const row=table.insertRow();
 const labelCell=row.insertCell(),bodyCell=row.insertCell();
 const inset=Math.max(0,parseFloat(paddingLeft)-labelWidth);
 labelCell.setAttribute('width',Math.ceil(labelWidth+inset));
 labelCell.style.padding=paddingTop+' .35em '+paddingBottom+' '+inset+'px';
 bodyCell.style.padding=paddingTop+' '+paddingRight+' '+paddingBottom+' 0';
 // Give Word a real paragraph with its own typography instead of relying on
 // the presentation table to style an anonymous run of text.
 const textStyles=['font-family','font-size','font-weight','font-style','line-height','color','text-align'];
 const writeCell=(cell,content)=>{
  cell.setAttribute('valign','top');
  const line=document.createElement('p');
  line.style.margin='0';
  for(const key of textStyles){
   const value=paragraph.style.getPropertyValue(key);
   line.style.setProperty(key,value==='start'?'left':value);
   cell.style.setProperty(key,value==='start'?'left':value);
  }
  line.append(...content);
  for(const inline of line.querySelectorAll('strong,b,span,em,i,u,s,a'))inline.style.removeProperty('line-height');
  cell.append(line);
 };
 label.style.removeProperty('margin-left');
 writeCell(labelCell,[label]);
 writeCell(bodyCell,[...paragraph.childNodes]);
 paragraph.replaceWith(table);
}

async function mailContent(doc,poster,posterMode){
 const desktopWidth=posterMode?960:1100;
 const images=[];
 const attachment=data=>{const key='asset'+images.length+'@poster';images.push([key,data]);return 'cid:'+key};
 function image(canvas,alt,width,format='image/png'){
  const height=Math.max(1,Math.round(canvas.height*width/canvas.width));
  const cid=attachment(canvas.toDataURL(format,.94));
  return '<img width="'+width+'" height="'+height+'" style="width:100%;max-width:'+width+'px;height:auto;display:block;border:0" alt="'+escapeHTML(alt)+'" src="'+cid+'">';
 }
 if(!posterMode){
  // Measure the same layout as the preview, then scale it for desktop mail.
  const desktop=poster.cloneNode(true),sourceWidth=poster.offsetWidth;
  desktop.style.cssText+=';position:fixed;left:-16000px;top:0;width:'+sourceWidth+'px;zoom:1;max-width:none;margin:0;';
  document.body.append(desktop);poster=desktop;
  try{
  const ratio=desktopWidth/poster.offsetWidth,rect=poster.getBoundingClientRect(),zoom=rect.width/poster.offsetWidth;
  const relative=node=>({top:Math.round((node.getBoundingClientRect().top-rect.top)/zoom),bottom:Math.round((node.getBoundingClientRect().bottom-rect.top)/zoom)});
  const paper=await mailPaper(doc.theme.middle,desktopWidth,attachment);
  const middleTop=relative(poster.querySelector('.ps-middle')).top;
  const top=poster.querySelector('.ps-top'),bottom=poster.querySelector('.ps-bottom');
  const head=image(await capture(top,{scale:2}),'封面',desktopWidth);
  const tail=image(await capture(bottom,{scale:2}),'刊尾',desktopWidth);
  const rows=[mailImageRow(desktopWidth,head)];let cursor=relative(top).bottom;
  async function strip(start,end,alt){
   if(end<=start)return;
   const canvas=await capture(poster,{scale:2,width:poster.offsetWidth,y:start,height:end-start});
   rows.push(mailImageRow(desktopWidth,image(canvas,alt,desktopWidth)));canvas.width=canvas.height=0;
  }
  for(const [index,section] of doc.sections.entries()){
   const card=poster.querySelector('[data-section="'+index+'"]'),body=card?.querySelector('.ps-body');
   if(!body)throw Error('未找到栏目预览，请重新打开周报后导出');
   const bounds=relative(body),cardBounds=relative(card);await strip(cursor,bounds.top,section.title+(section.sub?' · '+section.sub:''));
   const clone=body.cloneNode(true),sourceNodes=[body,...body.querySelectorAll('*')],targetNodes=[clone,...clone.querySelectorAll('*')];
   const properties=['font-family','font-size','font-weight','font-style','text-decoration','line-height','color','background-color','text-align','vertical-align','white-space','overflow-wrap','padding-top','padding-right','padding-bottom','padding-left','margin-top','margin-right','margin-bottom','margin-left','border-top','border-right','border-bottom','border-left','border-radius','border-collapse','table-layout','list-style-type'];
   const projectFields=[];
   sourceNodes.forEach((source,i)=>{
    const target=targetNodes[i],style=getComputedStyle(source);
    target.removeAttribute('style');
    for(const key of properties){
     const value=style.getPropertyValue(key).replace(/(-?\d*\.?\d+)px/g,(_,n)=>(Number(n)*ratio).toFixed(2)+'px');
     if(value)target.style.setProperty(key,value);
    }
    if(source.matches('img')){
     const rect=source.getBoundingClientRect();
     const width=Math.round(rect.width/zoom*ratio),height=Math.round(rect.height/zoom*ratio);
     if(width>0&&height>0){target.setAttribute('width',width);target.setAttribute('height',height);target.style.width=width+'px'}
    }
    if(source.matches(projectFieldSelector)){
     projectFields.push([target,parseFloat(getComputedStyle(source.firstElementChild).width)*ratio]);
    }
    if(source.matches('[data-report-style$="-practice"] > strong:first-child')&&source.nextSibling){
     target.after(document.createElement('br'));
    }
    if(source.matches('td,th')){
     const row=source.parentElement.getBoundingClientRect().width;
     if(row)target.style.width=(source.getBoundingClientRect().width/row*100).toFixed(3)+'%';
    }
   });
   const blocks=mailBodyBlocks(body,clone,relative,ratio);
   for(const [field,width] of projectFields)mailProjectField(field,width);
   for(const chart of body.querySelectorAll('.ps-chart')){
    const destination=clone.querySelectorAll('.ps-chart')[0];const picture=await capture(chart,{scale:2});
    destination.outerHTML=image(picture,chart.querySelector('h4')?.textContent||'项目进展图',Math.round(chart.offsetWidth*ratio));
   }
   for(const img of clone.querySelectorAll('img')){
    const data=img.getAttribute('src');if(data?.startsWith('cid:'))continue;
    if(!/^data:image\//.test(data||'')){img.remove();continue}
    img.setAttribute('src',attachment(data));img.style.maxWidth='100%';img.style.height='auto';
   }
   for(const table of clone.querySelectorAll('table')){table.setAttribute('width','100%');table.style.width='100%'}
   // Replace flex-only insight rows with email-compatible tables, keeping their inline styles.
   for(const insight of clone.querySelectorAll('.ps-news-insight')){
    const table=document.createElement('table');table.setAttribute('role','presentation');table.style.width='100%';table.cellPadding='0';table.cellSpacing='0';
    const row=table.insertRow();for(const child of [...insight.children]){const cell=row.insertCell();cell.style.verticalAlign='top';cell.style.paddingRight='12px';cell.append(child)}insight.replaceWith(table);
   }
   const cardStyle=getComputedStyle(card),bodyStyle=getComputedStyle(body);
   const outer=Math.round((card.getBoundingClientRect().left-rect.left)/zoom*ratio);
   const horizontalPadding=parseFloat(cardStyle.paddingLeft)*ratio;
   const cell='<td valign="top" bgcolor="'+doc.theme.card+'" style="background-color:'+doc.theme.card+';border-left:'+(parseFloat(cardStyle.borderLeftWidth)*ratio)+'px solid '+cardStyle.borderLeftColor+';border-right:'+(parseFloat(cardStyle.borderRightWidth)*ratio)+'px solid '+cardStyle.borderRightColor+';padding:0 '+horizontalPadding+'px;font-size:'+(parseFloat(bodyStyle.fontSize)*ratio)+'px;line-height:'+(parseFloat(bodyStyle.lineHeight)*ratio)+'px;color:'+doc.theme.ink+'">';
   for(const {group,top} of blocks)rows.push(mailCard(desktopWidth,paper,Math.round((top-middleTop)*ratio),outer,cell+group.innerHTML+'</td>'));
   await strip(bounds.bottom,cardBounds.bottom,section.title+' · 栏目收尾');cursor=cardBounds.bottom;
  }
  await strip(cursor,relative(bottom).top,'信纸收尾背景');
  rows.push(mailImageRow(desktopWidth,tail));
  return {html:mailHTML(rows.join('')),images};
  }finally{desktop.remove()}
 }
 const canvas=await capture(poster);if(!canvas.width||!canvas.height)throw Error('海报渲染失败');
 const strips=parts(canvas,Math.max(1,Math.floor(mailBlockHeight*canvas.width/desktopWidth)));
 return {html:mailHTML(strips.map((c,i)=>mailImageRow(desktopWidth,image(c,'双周同步 '+(i+1),desktopWidth,'image/jpeg'))).join('')),images};
}
