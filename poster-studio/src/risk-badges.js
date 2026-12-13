import high from '../assets/risk/high.png';
import medium from '../assets/risk/medium.png';
import low from '../assets/risk/low.png';
export const riskBadges=[{key:'high',label:'高风险',src:high},{key:'medium',label:'中风险',src:medium},{key:'low',label:'低风险',src:low}];
export function decorateRiskTables(root){
 for(const table of root.querySelectorAll('table')){
  let context='',previous=table.previousElementSibling;
  for(let i=0;previous&&i<4;i++,previous=previous.previousElementSibling)context+=previous.textContent;
  for(const row of [...table.rows].slice(0,3)){
   const headings=[...row.cells].map(c=>c.textContent.replace(/\s/g,'')),column=headings.findIndex(text=>/^(风险等级|风险级别|等级|级别|风险)$/.test(text));
   if(column<0||!headings.some(text=>text.includes('风险'))&&!context.includes('风险'))continue;
   row.cells[column].style.width='108px';
   const start=[...table.rows].indexOf(row)+1;
   for(const data of [...table.rows].slice(start)){
    const cell=data.cells[column];if(!cell)continue;
    const level=cell.textContent.replace(/\s/g,'').match(/^(高|中|低)(?:风险)?$/);if(!level||cell.querySelector('img,table'))continue;
    const badge=riskBadges[['高','中','低'].indexOf(level[1])];
    cell.style.width='108px';
    cell.innerHTML='<p><img src="'+badge.src+'" alt="'+badge.label+'" width="92" height="32" style="width:92px;height:32px"></p>';
   }
   break;
  }
 }
 for(const image of root.querySelectorAll('img')){const badge=riskBadges.find(b=>b.src===image.getAttribute('src'));if(badge){image.alt=badge.label;image.setAttribute('width','92');image.setAttribute('height','32');image.style.width='92px';image.style.height='32px'}}
 return root;
}
