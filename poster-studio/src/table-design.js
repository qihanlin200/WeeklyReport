import {analyzeTable,measure,views} from './table-insights.js';
import {reportPalettes} from './report-design';

export function inspectTable(table){
 if(!table||table.querySelector('table,[rowspan],[colspan]')||table.closest('.ps-news-card,.ps-word-table'))return null;
 const grid=[...table.rows].map(row=>[...row.cells].map(cell=>cell.textContent.trim()));
 const plan=analyzeTable(grid);
 if(!plan)return null;
 if(table.querySelector('img,br:not(:only-child),p+p'))return {...plan,options:['table'],reason:'含图片或多段文字，保留明细。'};
 return plan;
}
export function markTable(html,view,palette){
 const holder=document.createElement('div');holder.innerHTML=html;
 const first=holder.querySelector('tr')?.cells[0];
 if(first)first.setAttribute('data-weekly-view',palette+'-'+view);
 return holder.innerHTML;
}
// Only style the presentation copy. Quill keeps original cell values, backgrounds and widths.
export function presentTable(table){
 const rows=[...table.rows],cells=[...rows[0].cells],marker=cells[0]?.getAttribute('data-weekly-view');
 if(!marker)return;
 const [palette,view]=marker.split('-'),plan=inspectTable(table);
 if(!plan||!Object.hasOwn(reportPalettes,palette)||!Object.hasOwn(views,view)||view==='plain')return;
 const colors=reportPalettes[palette],heads=cells.map(c=>c.textContent.trim());
 const weights=heads.map(s=>/描述|原因|成因|措施|进展|内容|说明|贡献|计划安排/.test(s)?3:/^(负责人|责任人|姓名|等级|级别|序号|风险等级)$/.test(s)?1:1.7);
 const sum=weights.reduce((a,b)=>a+b,0);
 table.style.tableLayout='fixed';table.style.width='100%';
 rows.forEach((row,i)=>[...row.cells].forEach((cell,j)=>{
  const raw=cell.textContent.trim(),head=heads[j],n=measure(raw),s=cell.style;
  if(!i&&!s.width)s.width=weights[j]/sum*100+'%';
  if(!s.backgroundColor&&!cell.hasAttribute('data-cell-background'))s.backgroundColor=!i?colors.soft:i%2?'#ffffff':'#f7fafb';
  if(!i){s.fontWeight='700';s.borderBottom='2px solid '+colors.accent;return}
  if(!s.textAlign&&!cell.matches('[class*=ql-align-],[data-source-align]')&&!cell.querySelector('[style*="text-align"]'))s.textAlign=/等级|负责人|责任人|姓名|状态|级别/.test(head)?'center':n?'right':'left';
  if(/状态/.test(head)&&!cell.querySelector('img,a')){
   const color=/^(已完成|已关闭|已交付|已解决)$/.test(raw)?'#147458':/^(进行中|跟踪中|处理中|验证中)$/.test(raw)?'#2169a3':/^(延期|已延期|阻塞|待确认)$/.test(raw)?'#96500d':'';
   if(color&&!s.color){s.color=color;s.fontWeight='700'}
  }
  if(n&&n.value<=100&&/^(完成率|完成度|进度|项目进度|任务进度|通过率)([（(]%[）)])?$/.test(head)&&(n.unit==='%'||!n.unit&&head.includes('%'))){
   const track=document.createElement('div'),fill=document.createElement('div');
   track.style.cssText='height:5px;background:#dbe6ea;border-radius:4px;margin:5px 0';
   fill.style.cssText='height:100%;border-radius:4px;background:'+colors.accent+';width:'+n.value+'%';
   track.append(fill);cell.append(track);
  }
 }));
 if(view!=='table'&&plan.options.includes(view))return {...plan,view,colors};
}
