// The table is the only data store. Re-evaluate on every render, including after edits.
export const views={plain:'保留原表',table:'仅美化表格',bar:'条形图',column:'柱状图',line:'折线图',donut:'环形图',stack:'堆叠条',radar:'雷达图',kpi:'指标卡',pair:'前后对照',matrix:'风险矩阵'};
const units='Gbps|Mbps|Kbps|Mpps|Kpps|pps|TPS|GHz|MHz|ms|μs|µs|us|ns|秒|毫秒|GB|MB|%|％|人天|人月|人|天|条|项|个|次|台|分';
const number=new RegExp('^(\\d+(?:\\.\\d+)?)\\s*('+units+')?$');
export function measure(text){
 const m=text.trim().match(number);
 if(!m||!Number.isFinite(+m[1])||+m[1]>Number.MAX_SAFE_INTEGER)return null;
 return {value:+m[1],unit:(m[2]||'').replace('％','%'),raw:text.trim()};
}
const key=s=>s.replace(/\s/g,'').replace(/（/g,'(').replace(/）/g,')');
const axis=/^(日期|时间|月份|统计日期|统计月份|版本|软件版本|方案|网元|模块|工作项|项目|任务|类别|类型|阶段|维度|指标|指标名称|测试项|场景|对象|团队|状态|问题类型|缺陷类型|伙伴|人员|姓名|周期)$/;
const dateKey=/^(日期|时间|月份|统计日期|统计月份|周期)$/;
const time=s=>{
 const m=s.match(/^(\d{4})[-年/.](\d{1,2})(?:[-月/.](\d{1,2})日?|月)?$/);
 if(!m)return null;
 const d=Date.UTC(+m[1],m[2]-1,+(m[3]||1)),iso=new Date(d).toISOString().slice(0,10);
 if(iso!==[m[1],m[2].padStart(2,'0'),(m[3]||'1').padStart(2,'0')].join('-'))return null;
 return {x:m[3]?d:+m[1]*12+(+m[2]),day:!!m[3]};
};
const levels=['低','中','高'];
export function analyzeTable(grid){
 const [header,...rows]=grid;
 if(!rows.length||header.length<2||rows.some(r=>r.length!==header.length))return null;
 const h=header.map(key);
 const kind=h.some(x=>x.includes('风险'))?'风险清单':h.some(x=>/贡献|人员|姓名|曝光/.test(x))?'人员贡献':h.some(x=>/进展|进度|计划|状态|任务|完成/.test(x))?'项目跟踪':h.some(x=>/指标|吞吐|时延|用例|性能|占比|评分|缺陷/.test(x))?'指标对照':'明细表';
 const base={kind,options:['table'],reason:'保留字段和行序，未找到可直接对比的同口径数据。'};
 if(h.some(x=>!x)||new Set(h).size!==h.length||rows.length>20)return base;
 const col=i=>rows.map(r=>r[i].trim());
 const a=h.findIndex(x=>axis.test(x)),labels=col(a<0?0:a);
 const unique=labels.every(x=>x&&x.length<=40&&!/^(合计|总计|小计|汇总|平均|其他合计|全部|—|-|未知|待定)/.test(x))&&new Set(labels).size===rows.length;
 if(!unique)return base;
 const output=(options,title,points,reason)=>({...base,options:[...options,'table'],title,points,reason});
 const probability=h.findIndex(x=>/^(发生概率|概率|可能性)$/.test(x)),impact=h.findIndex(x=>/^(影响程度|影响等级)$/.test(x));
 if(kind==='风险清单'&&probability>=0&&impact>=0&&rows.every(r=>levels.includes(r[probability])&&levels.includes(r[impact])))
  return output(['matrix'],'发生概率 × 影响程度',rows.map((r,i)=>({label:labels[i],x:levels.indexOf(r[impact]),y:levels.indexOf(r[probability])})),'按原表明确的概率与影响定位，序号对应表内数据行，不推算等级。');
 if(a!==0||h.length<2)return base;
 const pair=h.length===3&&/^(优化前|改造前|计划值|目标值|上期)$/.test(h[1])&&({优化前:'优化后',改造前:'改造后',计划值:'实际值',目标值:'实际值',上期:'本期'})[h[1]]===h[2];
 if(pair&&rows.length<=6&&rows.every(r=>measure(r[1])&&measure(r[1]).unit===measure(r[2])?.unit))
  return output(['pair'],header[1]+' → '+header[2],rows.map(([label,before,raw])=>({label,before,raw})),'同一行对照原值，不计算增幅。');
 // Extra dimensions (packet size, hardware, sample population, etc.) require manual review.
 if(h.length!==2||rows.length>12)return base;
 const suffix=h[1].match(new RegExp('\\(('+units+')\\)$'))?.[1]?.replace('％','%')||'';
 const values=col(1).map(measure);
 if(values.some(x=>!x||suffix&&x.unit&&x.unit!==suffix))return base;
 const points=values.map((v,i)=>({...v,label:labels[i]})),title=header[1];
 if(/^(指标|指标名称)$/.test(h[0])&&/^(实测值|本期值|当前值|数值|实际值|结果)$/.test(h[1])&&rows.length<=6)
  return output(['kpi'],title,points,'逐项展示原值，不跨指标比较。');
 const unit=suffix||values[0].unit;
 if(/^(目标|计划|预计|预测)/.test(title)&&dateKey.test(h[0]))return base;
 if(/占比|通过率|成功率|丢包率/.test(title)&&unit==='%'&&values.some(v=>v.value>100))return base;
 if(h[1]==='评分(百分制)'&&values.some(v=>v.value>100||v.unit))return base;
 if(h[0]==='指标'||h[0]==='指标名称')return base;
 if(!suffix&&values.some(x=>x.unit!==unit)||!unit&&h[1]!=='评分(百分制)'&&!/数量|总数|用例数|缺陷数|问题数|任务数|人数|次数/.test(h[1]))return base;
 if(!/吞吐|时延|速率|带宽|容量|利用率|占用率|完成率|进度|通过率|成功率|丢包率|可靠性|可用性|转发|注册|会话|用例|缺陷|问题数|任务数|人数|次数|数量|占比|评分|CPU|内存|TPS|P95|P99/i.test(h[1]))return base;
 if(rows.length===1)return output(['kpi'],title,points,'单项观测，保留原单位。');
 if(dateKey.test(h[0])){
  const times=labels.map(time);
  if(times.some((t,i)=>!t||t.day!==times[0].day||i&&t.x<=times[i-1].x))return {...base,reason:'日期不完整、重复或未按时间递增，保留原表。'};
  if(rows.length>=3&&!/目标|计划|预测/.test(title))return output(['line','column','bar'],title,points.map((p,i)=>({...p,x:times[i].x})),'按实际时间间隔连接观测点，不补缺期。');
 }
 if(/占比/.test(title)){
  if(unit==='%'&&rows.length<=6&&['类型','类别','状态','缺陷类型','问题类型'].includes(h[0])&&Math.abs(values.reduce((sum,v)=>sum+v.value,0)-100)<1e-8)
   return output(['donut','stack','bar'],title,points,'分项占比合计 100%，请核对类别互斥及统计范围。');
  return base;
 }
 if(h[0]==='维度'&&/^评分\(百分制\)$/.test(h[1])&&rows.length>=3&&rows.length<=8&&values.every(v=>v.value<=100&&!v.unit))
  return output(['radar','bar'],title,points,'按原文百分制评分绘制，不自动打分。');
 return output(labels.every(s=>s.length<=6)&&rows.length<=6?['column','bar']:['bar','column'],title,points,'同一指标列、同一单位，按原始顺序比较，请核对测试条件。');
}
