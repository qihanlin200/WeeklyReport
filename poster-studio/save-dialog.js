import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {writeFile,rename,unlink} from 'node:fs/promises';
import {dirname,join,basename,extname} from 'node:path';
export const exportFormats=[
 {kind:'editable',label:'邮件 · 可编辑正文 (.eml)',ext:'eml'},
 {kind:'posterMail',label:'邮件 · 海报图片 (.eml)',ext:'eml'},
 {kind:'longPDF',label:'PDF · 完整长页 (.pdf)',ext:'pdf'},
 {kind:'pdf',label:'PDF · A4 分页 (.pdf)',ext:'pdf'},
 {kind:'png',label:'图片 · PNG (.png)',ext:'png'},
 {kind:'md',label:'Markdown (.md)',ext:'md'}
];
const windows=String.raw`
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms
$p=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd()))|ConvertFrom-Json
$d=New-Object System.Windows.Forms.SaveFileDialog
$d.Title='导出周报'
$d.FileName=$p.name+'.eml'
$d.Filter=($p.formats|ForEach-Object {$_.label+'|*.'+$_.ext}) -join '|'
$d.FilterIndex=1
$d.AddExtension=$true
$d.OverwritePrompt=$true
if($d.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK){Write-Output 'null';exit}
$f=$p.formats[$d.FilterIndex-1]
$path=[IO.Path]::ChangeExtension($d.FileName,$f.ext)
@{path=$path;kind=$f.kind}|ConvertTo-Json -Compress
`;
const mac=String.raw`
ObjC.import('AppKit')
ObjC.import('Foundation')
function run(argv){
 const p=JSON.parse($.NSString.alloc.initWithDataEncoding($.NSData.alloc.initWithBase64EncodedStringOptions(argv[0],0),$.NSUTF8StringEncoding).js)
 const app=$.NSApplication.sharedApplication
 app.setActivationPolicy($.NSApplicationActivationPolicyAccessory)
 const panel=$.NSSavePanel.savePanel
 panel.title='导出周报'
 panel.canCreateDirectories=true
 panel.nameFieldStringValue=p.name+'.eml'
 const view=$.NSView.alloc.initWithFrame($.NSMakeRect(0,0,390,46))
 const label=$.NSTextField.labelWithString('保存格式')
 label.frame=$.NSMakeRect(8,13,72,22)
 view.addSubview(label)
 const popup=$.NSPopUpButton.alloc.initWithFramePullsDown($.NSMakeRect(85,9,295,28),false)
 p.formats.forEach(f=>popup.addItemWithTitle(f.label))
 ObjC.registerSubclass({name:'PosterExportChoice',superclass:'NSObject',methods:{
  'formatChanged:':{types:['void',['id']],implementation:function(sender){
   const f=p.formats[Number(popup.indexOfSelectedItem)]
   panel.allowedFileTypes=$([f.ext])
   const old=panel.nameFieldStringValue.js
   panel.nameFieldStringValue=old.replace(/\.[^.]*$/,'')+'.'+f.ext
  }}
 }})
 const target=$.PosterExportChoice.alloc.init
 popup.target=target;popup.action='formatChanged:'
 view.addSubview(popup)
 panel.accessoryView=view
 panel.allowedFileTypes=$(['eml'])
 panel.extensionHidden=false
 app.activateIgnoringOtherApps(true)
 if(Number(panel.runModal)!==1)return 'null'
 const f=p.formats[Number(popup.indexOfSelectedItem)]
 return JSON.stringify({path:panel.URL.path.js,kind:f.kind})
}
`;
function runDialog(program,args,input){
 return new Promise((resolve,reject)=>{
  const proc=spawn(program,args,{windowsHide:true,stdio:['pipe','pipe','pipe']});
  let stdout='',stderr='';
  proc.stdout.on('data',b=>stdout+=b.toString());proc.stderr.on('data',b=>stderr+=b.toString());
  proc.on('error',reject);proc.on('close',code=>{
   if(code!==0)return reject(Error('无法打开保存窗口：'+stderr.slice(0,250)));
   try{resolve(JSON.parse(stdout.trim()))}catch{reject(Error('保存窗口返回结果无效'))}
  });
  proc.stdin.on('error',()=>{});
  proc.stdin.end(input||'');
 });
}
export async function chooseExport(name){
 const payload={name:String(name||'项目周报').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,70),formats:exportFormats};
 const data=Buffer.from(JSON.stringify(payload)).toString('base64');
 if(process.platform==='darwin')return runDialog('/usr/bin/osascript',['-l','JavaScript','-e',mac,data]);
 if(process.platform==='win32')return runDialog('powershell.exe',['-NoLogo','-NoProfile','-STA','-Command',windows],data);
 throw Error('当前桌面平台不支持原生保存窗口');
}
export function createExportStore(pick=chooseExport){
 const tickets=new Map();
 return {
  async choose(owner,name){
   for(const [id,item] of tickets)if(Date.now()-item.time>900000)tickets.delete(id);
   const choice=await pick(name);if(!choice)return {cancelled:true};
   const format=exportFormats.find(f=>f.kind===choice.kind);
   if(!format||typeof choice.path!=='string'||extname(choice.path).toLowerCase()!=='.'+format.ext)throw Error('请选择与保存格式一致的扩展名');
   const token=randomUUID();tickets.set(token,{...choice,owner,time:Date.now()});
   return {token,kind:choice.kind,name:basename(choice.path)};
  },
  async write(owner,token,data){
   const choice=tickets.get(token);
   if(!choice||choice.owner!==owner||Date.now()-choice.time>900000)throw Error('保存位置已失效，请重新选择');
   if(typeof data!=='string'||data.length>180000000||!/^[A-Za-z0-9+/]+=*$/.test(data))throw Error('文件数据无效或过大');
   const temporary=join(dirname(choice.path),'.poster-export-'+randomUUID());
   try{
    await writeFile(temporary,Buffer.from(data,'base64'),{flag:'wx'});
    await rename(temporary,choice.path);tickets.delete(token);
    return choice.path;
   }finally{await unlink(temporary).catch(()=>{})}
  }
 };
}
