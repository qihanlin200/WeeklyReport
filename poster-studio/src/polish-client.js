import {inspectTable,markTable} from './table-design';
import {clean,id,escapeHTML} from './model';
import {newsCardHTML} from './news-card';
import {leadingNumberMarker} from './paragraph-structure';
import {designText,keepSourceList,reportFieldLabels,reportPeerRoles,reportProjectGroups,splitReportParagraph} from './report-design';
export function snapshotPolish(q,section,range,theme){
 const full=q.root.innerHTML,selection=range?.length?{index:range.index,length:range.length}:null;
 const selected=selection?q.getContents(selection.index,selection.length):null;
 const blocked=!!selected?.ops.some(op=>typeof op.insert!=='string'||op.attributes?.table);
 function collect(html){
  const box=document.createElement('div');box.innerHTML=html;
  const blocks=[...box.children].flatMap((original,index)=>
   splitReportParagraph(original).map((node,line)=>({original,index,node,line})));
  const nodes=blocks.map(block=>block.node);
  const labels=reportFieldLabels(nodes),peerRoles=reportPeerRoles(nodes,labels),projects=reportProjectGroups(nodes);
  return blocks.map(({original,index,node,line},i)=>{
    const readable=node.cloneNode(true);for(const br of readable.querySelectorAll('br'))br.replaceWith(document.createTextNode('\n'));for(const image of readable.querySelectorAll('img[alt]'))image.replaceWith(document.createTextNode(image.alt));for(const boundary of readable.querySelectorAll('td,th,p,li,tr'))boundary.appendChild(document.createTextNode('\n'));
    const source={id:'block-'+index+(line?'-line-'+line:''),originalHTML:line?'':original.outerHTML,kind:'text',heading:node.matches('h1,h2,h3,h4'),html:node.outerHTML,text:readable.textContent,links:[...node.querySelectorAll('a[href]')].map(a=>a.getAttribute('href')),quoted:node.tagName==='BLOCKQUOTE'};
    if(labels[i])source.fieldLabel=labels[i];
    if(projects[i]){
     const {index,...project}=projects[i];
     source.project={...project,id:section.id+'-project-'+index};
    }else if(peerRoles[i])source.peerRole=peerRoles[i];
    const marker=node.matches('p')&&leadingNumberMarker(source.text);
    if(marker)source.numberMarker=marker;
    if(node.matches('ol,ul'))source.listItems=node.querySelectorAll('li').length;
    if(node.matches('.ps-news-card[data-news-card]')){try{source.kind='news';source.fields=JSON.parse(node.getAttribute('data-news-card'))}catch{source.kind='locked'}}
    else if(node.matches('table,img,[data-chart-id],.ps-word-table')||node.querySelector('table,img,[data-chart-id],.ps-word-table,.ps-news-card')){source.kind='locked';const anchor=node.matches('[data-chart-id]')?node:node.querySelector('[data-chart-id]');if(anchor){source.protectedType='chart';source.existingChart=section.charts.find(c=>c.id===anchor.getAttribute('data-chart-id'))}}
    if(node.matches('table')){
     const plan=inspectTable(node);
     if(plan){
      source.tablePlan={...plan,points:undefined,previous:node.rows[0].cells[0].getAttribute('data-weekly-view')?.split('-')[1]};
      source.text=[...readable.rows].map(row=>[...row.cells].map(c=>c.textContent.trim().replace(/\s+/g,' ')).join(' | ')).join('\n');
     }
    }
    if(source.project&&source.project.part!=='field')source.kind='locked';
    return source;
  });
 }
 const column=collect(full);
 return {headings:[{id:section.id,title:section.title,sub:section.sub,text:column.map(x=>x.text).join('\n')}],palette:theme?.ink==='#305a49'?'forest':theme?.ink==='#343a64'?'indigo':'ocean',q,sectionId:section.id,title:section.title,sub:section.sub,charts:structuredClone(section.charts),full,delta:q.getContents(),selection,blocked,column,selected:selection&&!blocked?collect(q.getSemanticHTML(selection.index,selection.length)):null};
}
function uniformFonts(html){
 const box=document.createElement('div');box.innerHTML=html;
 for(const node of box.querySelectorAll('[style*="font-family"],[class*="ql-font-"]')){
  node.style.removeProperty('font-family');
  for(const cls of [...node.classList])if(cls.startsWith('ql-font-'))node.classList.remove(cls);
 }
 return box.innerHTML;
}
export function previewPolish(snapshot,result,scope,addCharts,choices={}){
 const sources=scope==='selection'?snapshot.selected:snapshot.column;
 if(result.fallback){
  const html=clean(sources.map(source=>source.originalHTML??source.html).join(''));
  const title=scope==='column'&&!snapshot.report?'<h2>'+escapeHTML(snapshot.title)+'</h2>':'';
  const sub=title&&snapshot.sub?'<p class="ps-polish-heading-sub">'+escapeHTML(snapshot.sub)+'</p>':'';
  return {html,displayHTML:title+sub+html,charts:[]};
 }
 const charts=[];const anchors=new Map();
 if(addCharts)for(const proposal of result.charts.filter(c=>c.ready)){
  const chart={id:id(),type:proposal.type,title:proposal.title,layout:'horizontal',placement:'inline',rows:proposal.rows};charts.push(chart);
  const target=proposal.sourceIds.at(-1);anchors.set(target,(anchors.get(target)||'')+'<div class="ps-chart-anchor" data-chart-id="'+chart.id+'">▤ 项目图表 · 在预览中查看，点击跳转到编辑</div>');
 }
 const headingFor=id=>result.headings?.find(h=>h.id===id);
 const headingHTML=h=>'<h2>'+escapeHTML(h.title)+'</h2>'+(h.sub?'<p class="ps-polish-heading-sub">'+escapeHTML(h.sub)+'</p>':'');
 const preserve=new Set(result.preserveItems);
 const parts=new Map(sources.map(source=>{
  if(source.project&&source.project.part!=='field')return [source.id,clean(designText(source.html,undefined,snapshot.palette,source))+(anchors.get(source.id)||'')];
  const kept=preserve.has(source.id);
  if(kept&&(source.kind!=='text'||!(source.peerRole||source.project)))return [source.id,source.html+(anchors.get(source.id)||'')];
  const edit=kept?undefined:result.items.find(x=>x.id===source.id);let text=source.html;if(source.protectedType==='section'){const heading=headingFor(source.sectionId);if(heading)text=headingHTML(heading)}
  if(source.tablePlan&&!result.skipTables?.includes(source.id)){
   const choice=tableChoice(source,choices);
   if(choice!=='plain')text=markTable(text,addCharts?choice:'table',snapshot.palette);
  }
  if(edit&&source.kind==='news'){
   const node=document.createElement('div'),value={...source.fields,...edit.fields};node.className='ps-news-card';node.setAttribute('data-news-card',JSON.stringify(value));node.innerHTML=newsCardHTML(value);text=node.outerHTML;
  }else if(source.kind==='text')text=clean(designText(edit?keepSourceList(source.html,edit.html):source.html,(/^<h[34]\b/i.test(source.html)?'heading':edit?.presentation),snapshot.palette,source));
  return [source.id,uniformFonts(text)+(anchors.get(source.id)||'')];
 }));
 const sections=snapshot.sections?.map(section=>({...section,...headingFor(section.id),html:clean(section.sourceIds.map(key=>parts.get(key)||'').join(''),{trimEnd:true}),charts:[...section.charts,...charts.filter(chart=>section.sourceIds.some(key=>(anchors.get(key)||'').includes(chart.id)))]}));
 const html=sections?sections.map(section=>headingHTML(section)+section.html).join(''):clean(sources.map(source=>parts.get(source.id)).join(''),{trimEnd:scope!=='selection'});
 const heading=scope==='selection'?null:headingFor(snapshot.sectionId);
 return {html,charts,sections,heading,displayHTML:heading?headingHTML(heading)+html:html};
}

export function tableChoice(source,choices){
 const plan=source.tablePlan,choice=choices[source.id]??plan.previous;
 return choice==='plain'||plan.options.includes(choice)?choice:plan.options[0];
}
export function snapshotReport(doc){
 const sections=structuredClone(doc.sections),column=[],charts=[];
 const indexed=sections.map((section,i)=>{
  const part=snapshotPolish({root:{innerHTML:section.html},getContents:()=>null},section,null,doc.theme);
  column.push({id:'section-'+i,kind:'locked',text:section.title,html:'<h2>'+escapeHTML(section.title)+'</h2>'+(section.sub?'<p>'+escapeHTML(section.sub)+'</p>':''),protectedType:'section',sectionId:section.id});
  const sources=part.column.map(source=>({...source,id:'s'+i+'-'+source.id}));column.push(...sources);charts.push(...section.charts);
  return {...section,sourceIds:sources.map(source=>source.id)};
 });
 return {report:true,headings:indexed.map(s=>({id:s.id,title:s.title,sub:s.sub,text:column.filter(x=>s.sourceIds.includes(x.id)).map(x=>x.text).join('\n')})),title:'全文 · '+sections.length+' 个栏目',sections:indexed,before:JSON.stringify(doc.sections),column,charts,selection:null,palette:doc.theme.ink==='#305a49'?'forest':doc.theme.ink==='#343a64'?'indigo':'ocean'};
}
