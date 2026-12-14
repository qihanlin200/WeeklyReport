import {headingText} from '../heading';
// Shared, bounded design tokens: used by Quill, saved HTML and every preview.
export const reportPalettes={
 ocean:{ink:'#164358',accent:'#267b87',soft:'#edf5f6',line:'#b8d7dc'},
 forest:{ink:'#305a49',accent:'#3c7c63',soft:'#eef5ef',line:'#bed7c6'},
 indigo:{ink:'#343a64',accent:'#616ca4',soft:'#f0f1f8',line:'#ccd1e7'}
};
export const reportRoles=['heading','body','lead','note','source','insight','action','person','metric','comparison','decision','progress','risk'];
export const reportValues=Object.keys(reportPalettes).flatMap(p=>reportRoles.map(r=>p+'-'+r));
const properties=['color','background-color','border-left','border-bottom','border-radius','padding','margin','line-height','font-size','font-weight'];
export function applyReportStyle(node,value){
 if(!reportValues.includes(value)){node.removeAttribute('data-report-style');return false}
 const [palette,role]=value.split('-'),p=reportPalettes[palette];
 const styles={color:p.ink,'line-height':'1.8',margin:'0 0 12px',padding:'12px 18px','background-color':p.soft,'border-radius':'5px','font-size':'1em','font-weight':'400','border-left':'3px solid transparent','border-bottom':'1px solid '+p.line};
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
 for(const [key,val] of Object.entries(styles))node.style.setProperty(key,val);
 return true;
}
export function removeReportStyle(node){for(const key of properties)node.style.removeProperty(key)}
export function designText(html,role,palette='ocean'){
 const box=document.createElement('div');box.innerHTML=html;
 for(const node of box.children){
  if(!node.textContent.trim()||!node.matches('p,h3,h4,ol,ul,blockquote'))continue;
  const linkOnly=node.querySelector('a')&&node.textContent.trim()===[...node.querySelectorAll('a')].map(a=>a.textContent).join('').trim();
  const kind=linkOnly?'source':node.matches('h3,h4')?'heading':reportRoles.includes(role)?role:'body';
  if(['metric','comparison'].includes(kind)&&!node.querySelector('strong,b,a')){
   const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT),nodes=[];
   while(walker.nextNode())nodes.push(walker.currentNode);
   for(const t of nodes){
    const pattern=/\d+(?:\.\d+)?\s*(?:Gbps|Mbps|Mpps|Kpps|TPS|ms|μs|µs|GB|人天|毫秒|%|％|项|条|次)/g;
    for(const m of [...t.data.matchAll(pattern)].reverse()){
     const value=t.splitText(m.index);value.splitText(m[0].length);
     const b=document.createElement('strong');value.replaceWith(b);b.append(value);
    }
   }
  }
  const targets=node.matches('ol,ul')?[...node.querySelectorAll('li')]:[node];
  for(const target of targets){if(kind==='heading'){const walker=document.createTreeWalker(target,NodeFilter.SHOW_TEXT);let textNode=walker.nextNode();while(textNode&&!textNode.textContent.trim())textNode=walker.nextNode();if(textNode)textNode.textContent=headingText(textNode.textContent)}const value=palette+'-'+kind;target.setAttribute('data-report-style',value);applyReportStyle(target,value)}
 }
 return box.innerHTML;
}
