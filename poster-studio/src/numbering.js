// Match a marker family, not numbers inside a metric or a decimal value.
const markers=[/^\d+[、)）]/,/^\d+[.．](?!\d)/,/^[一二三四五六七八九十百]+[、.．]/,/^[（(]\d+[)）]/,/^[（(][一二三四五六七八九十]+[)）]/,/^[①-⑳❶-❿]/,/^\d{1,3}\s+(?=[\u4e00-\u9fff])/];
export function sameNumbering(a,b){
 const marker=markers.find(pattern=>pattern.test(a.trimStart()));
 return !!marker&&marker.test(b.trimStart());
}
export function spaceNumberedItems(holder){
 const indent=p=>p.className.match(/\bql-indent-\d+/)?.[0]||p.style.paddingLeft;
 for(const p of holder.querySelectorAll('p+p,p.ps-number-gap')){
  const prev=p.previousElementSibling;
  const spaced=prev?.tagName==='P'&&indent(prev)===indent(p)&&sameNumbering(prev.textContent,p.textContent);
  p.classList.toggle('ps-number-gap',spaced);
 }
}
