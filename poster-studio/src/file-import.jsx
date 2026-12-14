import React,{useEffect,useRef,useState} from 'react';
import {parseWord,applyWord} from './word';
import {clean,escapeHTML,importMD} from './model';
import {headingText} from '../heading';
const supported=/\.(docx|md|markdown)$/i;
function markdownPreview(text,current,filename){
 const warnings=[];
 const imported=importMD(text,current,count=>warnings.push('有 '+count+' 张 Markdown 图片使用外部地址或相对路径，已保留图片名称或链接。文档中的内嵌图片可直接导入。')),embedded=/<!-- poster-studio-v1 /.test(text);
 const title=text.match(/^#\s+(.+)$/m)?.[1]?.trim()||filename.replace(/\.(md|markdown)$/i,'');
 return {title,subtitle:embedded?imported.top.find(l=>l.role==='report-subtitle')?.text||'':'',period:embedded?imported.top.find(l=>l.role==='report-period')?.text||'':'',sections:imported.sections,warnings};
}
export function FileImport({doc,commit}){
 const picker=useRef(),sequence=useRef(0),[preview,P]=useState(null),[file,F]=useState(null),[error,E]=useState(''),[busy,B]=useState(false),[hover,H]=useState(false),[editing,V]=useState(null);
 useEffect(()=>()=>{sequence.current++},[]);
 async function load(candidate){
  if(!candidate)return;
  const token=++sequence.current;P(null);F(null);E('');H(false);V(null);B(false);
  if(!supported.test(candidate.name))return E('请选择 .docx、.md 或 .markdown 文件；旧版 .doc 请先另存为 .docx。');
  B(true);
  try{
   const word=/\.docx$/i.test(candidate.name);
   const parsed=word?parseWord(await candidate.arrayBuffer(),candidate.name):markdownPreview(await candidate.text(),doc,candidate.name);
   if(sequence.current!==token)return;
   const sections=parsed.sections.map(section=>({
    ...section,
    title:headingText(section.title)||section.title,
   }));
   P({...parsed,sections});
   F({name:candidate.name,word});
  }catch(error){if(sequence.current===token)E(error.message||'文件解析失败，请检查文件格式')}
  finally{if(sequence.current===token)B(false)}
 }
 function drop(e){e.preventDefault();H(false);const files=e.dataTransfer.files;if(files.length!==1){cancel();E('请每次导入一个文件');return}load(files[0])}
 function cancel(){sequence.current++;P(null);F(null);E('');B(false);V(null)}
 function patch(i,key,value){P(old=>({...old,sections:old.sections.map((s,n)=>i===n?{...s,[key]:value}:s)}))}
 function merge(i){P(old=>{const sections=structuredClone(old.sections),[row]=sections.splice(i,1),previous=sections[i-1];previous.html+='<h3>'+escapeHTML(row.title)+'</h3>'+(row.sub?'<p>'+escapeHTML(row.sub)+'</p>':'')+row.html;previous.charts.push(...row.charts);return {...old,sections}});V(null)}
 function confirm(){
  if(!preview?.title.trim()||preview.sections.some(s=>!s.title.trim()))return E('请填写封面标题和全部栏目标题');
  try{commit(applyWord(preview,doc),file.word?'Word':'Markdown');cancel()}catch(error){E(error.message)}
 }
 const tables=preview?.sections.reduce((n,s)=>{const box=document.createElement('div');box.innerHTML=s.html;return n+box.querySelectorAll('table').length},0)||0;
 return <div className="ip ps-file-import" onDragOver={e=>{e.preventDefault();e.dataTransfer.dropEffect='copy'}} onDrop={drop}>
 <h3>导入文档</h3><p>将已有文档整理成可编辑的周报</p>
 <input type="file" ref={picker} hidden style={{display:'none'}} accept=".docx,.md,.markdown" onChange={e=>{const file=e.target.files[0];e.target.value='';load(file)}}/>
 {error&&<div className="ip-error" role="alert">{error}</div>}
 {!preview?<><div className={'ip-upload'+(hover?' hovering':'')} tabIndex={0} aria-label="拖拽或选择导入文件" role="group" onDragEnter={()=>H(true)} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget))H(false)}} onKeyDown={e=>{if(e.target===e.currentTarget&&['Enter',' '].includes(e.key)){e.preventDefault();picker.current.click()}}}>
 <div className="ip-upload-symbol">↥</div><h4>{busy?'正在解析文件…':'拖拽文件到这里'}</h4><p>{busy?'识别标题、章节与正文内容':'也可以从电脑中选择文档'}</p><button type="button" className="primary" disabled={busy} onClick={()=>picker.current.click()}>{busy?'解析中…':'导入文件'}</button><small>支持 Word（.docx）和 Markdown（.md、.markdown）</small></div>
 <div className="ip-guide"><h4>文档将如何转换</h4>{[['T','文档主标题 → 封面标题','报告周期与周次合并，封面文字分区排列'],['▤','一级章节 / 标题 → 独立栏目','Word 一级章节、Markdown 二级标题作为栏目'],['⊞','表格、编号与图片 → 保留原内容','按文件类型自动解析；Word 自动跳过目录提示']].map(([icon,title,description])=><div className="ip-guide-row" key={title}><span>{icon}</span><div><b>{title}</b><small>{description}</small></div></div>)}</div>
 <div className="ip-notice"><span>ⓘ</span><div>导入前可预览和调整章节。确认后将替换封面文字和全部栏目，沿用当前信纸风格。</div></div><div className="ip-note">原始文档不会被修改；旧版 .doc 请先另存为 .docx</div></>:<>
 <div className="ip-supported">支持 Word（.docx）和 Markdown（.md、.markdown）</div><div className="ip-selected"><span className="ip-fileicon">{file.word?'W':'M↓'}</span><div><b title={file.name}>{file.name}</b><small>文档已解析，可以核对导入结果</small></div><button type="button" onClick={()=>picker.current.click()}>重新选择</button></div>
 <div className="ip-summary"><span>✓ 识别到 {preview.sections.length} 个栏目</span><span>保留 {tables} 个表格与正文编号</span>{preview.warnings.some(w=>w.includes('目录'))&&<span>已跳过目录</span>}</div>
 <div className="ip-preview-heading"><b>预览与调整</b><span>内容尚未替换</span></div>
 <label className="ip-label" htmlFor="ip-title">封面标题</label><input id="ip-title" className="ip-field" aria-label="封面标题" value={preview.title} onChange={e=>P({...preview,title:e.target.value})}/>
 <label className="ip-label" htmlFor="ip-period">报告周期 <small>选填</small></label><input id="ip-period" className="ip-field" aria-label="报告周期" placeholder="未识别到周期，可留空" value={preview.period||''} onChange={e=>P({...preview,period:e.target.value})}/>
 <label className="ip-label" htmlFor="ip-subtitle">封面副标题 <small>选填</small></label><input id="ip-subtitle" className="ip-field" aria-label="封面副标题" placeholder="可留空，不占位" value={preview.subtitle||''} onChange={e=>P({...preview,subtitle:e.target.value})}/>
 <div className="ip-sectionhead"><span>章节划分</span><small>一级章节独立成栏 · 可编辑</small></div>
 <div className="ip-chapters">{preview.sections.map((s,i)=><article className="ip-chapter-item" key={s.id}><div className="ip-chapter"><span>{String(i+1).padStart(2,'0')}</span><div><b title={s.title}>{s.title||'待填写标题'}</b><small>{s.sub||'暂无副标题'}</small></div><button type="button" aria-expanded={editing===s.id} aria-label={'编辑栏目 '+(i+1)} onClick={()=>V(editing===s.id?null:s.id)}>{editing===s.id?'收起':'编辑'}</button>{i>0&&<button type="button" aria-label={'栏目 '+(i+1)+' 并入上一章'} onClick={()=>merge(i)}>并入上一章</button>}</div>{editing===s.id&&<div className="ip-edit"><label>栏目主标题<input aria-label={'栏目 '+(i+1)+' 主标题'} value={s.title} onChange={e=>patch(i,'title',e.target.value)}/></label><label>栏目副标题<input aria-label={'栏目 '+(i+1)+' 副标题'} value={s.sub} onChange={e=>patch(i,'sub',e.target.value)}/></label><details><summary>查看正文内容</summary><div className="ip-body-preview" dangerouslySetInnerHTML={{__html:clean(s.html)}}/>{s.charts.length>0&&<small>保留 {s.charts.length} 个可编辑图表</small>}</details></div>}</article>)}</div>
 {preview.warnings.length>0&&<details className="ip-warnings" open={preview.warnings.some(w=>w.includes('张图片'))||undefined}><summary>查看解析提示（{preview.warnings.length}）</summary>{preview.warnings.map((w,i)=><p key={i}>{w}</p>)}</details>}
 <div className="ip-success">✓ 标题与章节已识别，请核对后导入</div><div className="ip-notice"><span>ⓘ</span><div>确认后替换当前封面文字和全部栏目，信纸风格保持不变。</div></div><div className="ip-actions"><button type="button" onClick={cancel}>取消</button><button type="button" className="primary" disabled={busy} onClick={confirm}>确认替换导入</button></div>
 </>}
 </div>
}
