import React, {useLayoutEffect, useRef} from 'react';

export function Separator() {
  const active = useRef(null);
  function resize(bar, x) {
    const layout = bar.parentElement;
    const rect = layout.getBoundingClientRect();
    const width = Math.max(290, Math.min(rect.width - 310, rect.right - x - bar.offsetWidth / 2));
    layout.style.setProperty('--editor-width', width + 'px');
  }
  return <div className="ps-divider" role="separator" aria-label="调整预览和编辑区宽度"
    aria-orientation="vertical" tabIndex={0}
    onPointerDown={e=>{
      if(e.button!==0)return;
      e.preventDefault();
      active.current=e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
    }}
    onPointerMove={e=>{if(active.current===e.pointerId)resize(e.currentTarget,e.clientX)}}
    onLostPointerCapture={()=>active.current=null}
    onKeyDown={e=>{
      if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
      e.preventDefault();
      const bar=e.currentTarget;
      resize(bar,bar.getBoundingClientRect().left+bar.offsetWidth/2+(e.key==='ArrowLeft'?-24:24));
    }}/>
}

export function useFitPreview(pane,paper){
  useLayoutEffect(()=>{
    const viewport=pane.current, sheet=paper.current;
    const observer=new ResizeObserver(([entry])=>{
      const old=sheet.getBoundingClientRect().width/760;
      const scale=entry.contentRect.width/760;
      if(scale<=0)return;
      const offset=viewport.scrollTop;
      sheet.style.zoom=String(scale);
      if(old>0)viewport.scrollTop=offset*scale/old;
    });
    observer.observe(viewport);
    return ()=>observer.disconnect();
  },[]);
}

export function alignSection(viewport,index){
  const heading=viewport.querySelector('[data-section="'+index+'"] .ps-btitle');
  if(!heading)return;
  const top=viewport.scrollTop+heading.getBoundingClientRect().top-viewport.getBoundingClientRect().top-10;
  const gap=viewport.querySelector('.ps-tail-space');
  const end=gap.getBoundingClientRect().top-viewport.getBoundingClientRect().top+viewport.scrollTop;
  gap.style.height=Math.max(0,Math.ceil(top+viewport.clientHeight-end))+'px';
  viewport.scrollTop=top;
}

export function revealActiveColumn(sidebar){
  const row=sidebar.querySelector('.cp-row.active');
  if(!row)return;
  const list=row.closest('.cp-list');
  const listTop=list.getBoundingClientRect().top+list.clientTop;
  revealRow(list,row,listTop);

  const tabsBottom=sidebar.querySelector('.ps-tabs').getBoundingClientRect().bottom;
  revealRow(sidebar,row,tabsBottom,sidebar.getBoundingClientRect().top+sidebar.clientHeight);
}

function revealRow(scroller,row,top,bottom=top+scroller.clientHeight){
  const bounds=row.getBoundingClientRect();
  if(bounds.top<top)scroller.scrollTop+=bounds.top-top;
  else if(bounds.bottom>bottom)scroller.scrollTop+=bounds.bottom-bottom;
}
