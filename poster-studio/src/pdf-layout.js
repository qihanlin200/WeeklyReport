// PDF viewers cap a page at 14,400 points (~5,080 mm). Keep a safety margin.
export function pdfPages(width,height,longPage,breakpoints=[]){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw Error('导出页面尺寸无效');
 const maxHeight=longPage?5000:297,step=Math.max(1,Math.floor(width*maxHeight/210));
 const pages=[];
 let y=0;
 while(y<height){
  const limit=Math.min(y+step,height);
  let end=limit;
  if(limit<height){
   // Prefer the latest paragraph or row boundary near the end of the page.
   const lowerBound=y+Math.floor(step*.88);
   end=breakpoints.reduce((best,point)=>point>lowerBound&&point<=limit?Math.max(best,point):best,0)||limit;
  }
  const pixels=end-y;
  pages.push({y,pixels,height:longPage?pixels*210/width:297});
  y=end;
 }
 return pages;
}
