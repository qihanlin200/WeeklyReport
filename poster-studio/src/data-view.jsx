import React from 'react';
import {views} from './table-insights';
const hues=['#217d85','#d29640','#5867a5','#43976c','#b56153','#776090'];
export function DataView({plan}){
 const {points,view,title,colors}=plan;
 const max=Math.max(...points.map(p=>p.value))||1;
 const xy=(angle,r)=>[110+Math.sin(angle)*r,110-Math.cos(angle)*r];
 const dot=(p,i)=>xy(i*2*Math.PI/points.length,88*p.value/100);
 const line=p=>[18+464*(p.x-points[0].x)/(points.at(-1).x-points[0].x),134-114*p.value/max];
 const legend=<div className="ps-data-legend">{points.map((p,i)=><div key={i}><b style={{color:view==='donut'||view==='stack'?hues[i]:colors.accent}}>{i+1}</b> {p.label}　<strong>{p.raw}</strong></div>)}</div>;
 let content;
 if(view==='kpi'||view==='pair')content=<div className="ps-data-grid">{points.map((p,i)=><div key={i} style={{background:colors.soft}}>{p.label}<div>{p.before&&<span>{p.before} → </span>}<strong style={{color:colors.accent}}>{p.raw}</strong></div></div>)}</div>;
 if(view==='bar')content=points.map((p,i)=><div className="ps-data-bar" key={i}><span>{p.label}</span><div><div style={{width:p.value/max*100+'%',background:colors.accent,height:'100%'}}/></div><strong>{p.raw}</strong></div>);
 if(view==='column')content=<div className="ps-data-columns">{points.map((p,i)=><div key={i}><strong>{p.raw}</strong><div style={{height:110*p.value/max,background:colors.accent}}/><span>{p.label}</span></div>)}</div>;
 if(view==='line')content=<><svg viewBox="0 0 500 160" width="100%" xmlns="http://www.w3.org/2000/svg">
 {[20,77,134].map(y=><path key={y} d={'M18 '+y+' H482'} stroke={colors.line}/>)}
 <polyline points={points.map(line).join(' ')} fill="none" stroke={colors.accent} strokeWidth="3"/>
 {points.map((p,i)=><circle key={i} cx={line(p)[0]} cy={line(p)[1]} r="4" fill={colors.ink}/>)}
 </svg>{legend}</>;
 if(view==='radar'||view==='donut')content=<div className="ps-data-round"><svg width="200" height="200" viewBox="0 0 220 220" xmlns="http://www.w3.org/2000/svg">
 {view==='radar'?<>
 {[22,44,66,88].map(r=><polygon key={r} points={points.map((p,i)=>xy(i*2*Math.PI/points.length,r)).join(' ')} stroke={colors.line} fill="none"/>)}
 <polygon points={points.map(dot).join(' ')} stroke={colors.accent} strokeWidth="2" fill={colors.accent} fillOpacity=".2"/>
 {points.map((p,i)=>{const [x,y]=xy(i*2*Math.PI/points.length,101);return <text key={i} x={x} y={y+5} textAnchor="middle" fontSize="14" fill={colors.ink}>{i+1}</text>})}
 </>:points.map((p,i)=><circle key={i} cx="110" cy="110" r="78" fill="none" stroke={hues[i]} strokeWidth="37" transform="rotate(-90 110 110)" strokeDasharray={p.value*1.56*Math.PI+' '+156*Math.PI} strokeDashoffset={-points.slice(0,i).reduce((s,v)=>s+v.value,0)*1.56*Math.PI}/>)}
 </svg>{legend}</div>;
 if(view==='stack')content=<><div style={{display:'flex',height:22}}>{points.map((p,i)=><div key={i} style={{background:hues[i],width:p.value+'%'}}/>)}</div>{legend}</>;
 if(view==='matrix')content=<div className="ps-data-matrix">{[2,1,0].map(y=><React.Fragment key={y}><strong>{'低中高'[y]}概率</strong>{[0,1,2].map(x=><div key={x} style={{background:colors.soft}}>{points.flatMap((p,i)=>p.x===x&&p.y===y?[i+1]:[]).join('、')}</div>)}</React.Fragment>)}<span/><span>低影响</span><span>中影响</span><span>高影响</span></div>;
 return <div className="ps-chart ps-data-view" style={{color:colors.ink,borderColor:colors.line}}><h4>{title} <small>{views[view]} · {view==='matrix'?'序号对应下表数据行':'数据见下表'}</small></h4>{content}</div>;
}
