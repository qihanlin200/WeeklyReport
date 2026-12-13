// PDF viewers cap a page at 14,400 points (~5,080 mm). Keep a safety margin.
export function pdfPages(width,height,longPage){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw Error('导出页面尺寸无效');
 const maxHeight=longPage?5000:297,step=Math.max(1,Math.floor(width*maxHeight/210));
 const pages=[];for(let y=0;y<height;y+=step){const pixels=Math.min(step,height-y);pages.push({y,pixels,height:longPage?pixels*210/width:297})}
 return pages;
}
