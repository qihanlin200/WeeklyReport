import {headingText} from '../heading';
// Shared, bounded design tokens: used by Quill, saved HTML and every preview.
export const reportPalettes={
 ocean:{ink:'#164358',accent:'#267b87',soft:'#edf5f6',line:'#b8d7dc'},
 forest:{ink:'#305a49',accent:'#3c7c63',soft:'#eef5ef',line:'#bed7c6'},
 indigo:{ink:'#343a64',accent:'#616ca4',soft:'#f0f1f8',line:'#ccd1e7'}
};
export const reportRoles=['heading','body','lead','note','source'];
export const reportValues=Object.keys(reportPalettes).flatMap(p=>reportRoles.map(r=>p+'-'+r));
const properties=['color','background-color','border-left','border-bottom','border-radius','padding','margin','line-height','font-size','font-weight'];
export function applyReportStyle(node,value){
 if(!reportValues.includes(value)){node.removeAttribute('data-report-style');return false}
 const [palette,role]=value.split('-'),p=reportPalettes[palette];
 const styles={color:p.ink,'line-height':'1.8',margin:'0 0 12px',padding:'12px 18px','background-color':p.soft,'border-radius':'5px','font-size':'1em','font-weight':'400','border-left':'3px solid transparent','border-bottom':'1px solid '+p.line};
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
  const targets=node.matches('ol,ul')?[...node.querySelectorAll('li')]:[node];
  for(const target of targets){if(kind==='heading'){const walker=document.createTreeWalker(target,NodeFilter.SHOW_TEXT);let textNode=walker.nextNode();while(textNode&&!textNode.textContent.trim())textNode=walker.nextNode();if(textNode)textNode.textContent=headingText(textNode.textContent)}const value=palette+'-'+kind;target.setAttribute('data-report-style',value);applyReportStyle(target,value)}
 }
 return box.innerHTML;
}
