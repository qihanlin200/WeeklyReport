import React,{useLayoutEffect,useRef,useState} from 'react';
export function SnakeTimeline({rows}){
 const root=useRef(),[cols,C]=useState(3),[path,P]=useState('');
 useLayoutEffect(()=>{
  const box=root.current;
  function measure(){
   const width=box.clientWidth,next=Math.max(1,Math.floor(width/175));
   if(next!==cols){C(next);return}
   const origin=box.getBoundingClientRect(),scale=origin.width/box.offsetWidth||1;
   const points=[...box.querySelectorAll('.ps-snake-dot')].map(el=>{const r=el.getBoundingClientRect();return {x:(r.left+r.width/2-origin.left)/scale,y:(r.top+r.height/2-origin.top)/scale}});
   let d='';
   points.forEach((p,i)=>{
    if(!i){d='M '+Math.max(6,p.x-80)+' '+p.y+' L '+p.x+' '+p.y;return}
    const prev=points[i-1];
    if(Math.floor(i/cols)===Math.floor((i-1)/cols))d+=' L '+p.x+' '+p.y;
    else {
     const right=Math.floor((i-1)/cols)%2===0;
     const radius=(p.y-prev.y)/2;
     const room=right?box.clientWidth-prev.x:prev.x;
     const horizontalRadius=Math.min(radius,Math.max(12,room-6));
     d+=' A '+horizontalRadius+' '+radius+' 0 0 '+(right?1:0)+' '+p.x+' '+p.y;
    }
   });
   if(points.length){
    const last=points[points.length-1];
    const direction=Math.floor((points.length-1)/cols)%2===0?1:-1;
    const end=last.x+direction*Math.min(80,direction>0?box.clientWidth-last.x-6:last.x-6);
    d+=' L '+end+' '+last.y;
    d+=' M '+(end-direction*9)+' '+(last.y-5)+' L '+end+' '+last.y+' L '+(end-direction*9)+' '+(last.y+5);
   }
   P(d);
  }
  const observer=new ResizeObserver(measure);observer.observe(box);
  box.querySelectorAll('.ps-snake-row').forEach(el=>observer.observe(el));
  measure();return()=>observer.disconnect();
 },[rows,cols]);
 const lines=Array.from({length:Math.ceil(rows.length/cols)},(_,i)=>rows.slice(i*cols,(i+1)*cols));
 return <div className="ps-snake" ref={root}>
 <svg className="ps-snake-path" width="100%" height="100%" aria-hidden="true"><path d={path} fill="none" stroke="#5d9e9b" strokeWidth="2.5" strokeLinejoin="round"/></svg>
 {lines.map((line,row)=><div className="ps-snake-row" key={row} style={{gridTemplateColumns:'repeat('+cols+',minmax(0,1fr))'}}>
 {line.map((r,i)=>{
  const column=row%2===0?i+1:cols-i;
  return <React.Fragment key={i}>
   <strong className="ps-snake-name" style={{gridColumn:column,gridRow:1}}>{r.name}</strong>
   <span className="ps-snake-dot" data-step={row*cols+i} style={{gridColumn:column,gridRow:2}}/>
   <time className="ps-snake-date" style={{gridColumn:column,gridRow:3}}>{r.start}</time>
   <span className="ps-snake-note" style={{gridColumn:column,gridRow:4}}>{r.note}</span>
  </React.Fragment>
 })}
 </div>)}
 </div>
}
