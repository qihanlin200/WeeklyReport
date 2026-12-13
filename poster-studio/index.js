import {installPolish} from './polish.js';
import {createExportStore} from './save-dialog.js';
import {installHotspots} from './hotspots.js';
import {open,access} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

const run=promisify(execFile);
export const inject=['commands'];
const outlookScript=`on run args
  tell application "Microsoft Outlook"
    set draftMessage to make new outgoing message with properties {subject:item 1 of args, content:item 2 of args}
    open draftMessage
    activate
  end tell
end run`;

// Only the fixed script is executed. The message and its images travel via stdin.
const windowsDraft=String.raw`
$ErrorActionPreference = 'Stop'
$payload = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd())) | ConvertFrom-Json
try { $outlook = New-Object -ComObject Outlook.Application } catch { Write-Output 'web'; exit 0 }
$mail = $outlook.CreateItem(0)
$mail.Subject = $payload.subject
if ($null -eq $payload.rich) {
  $mail.Body = $payload.body
} else {
  $temp = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
  [IO.Directory]::CreateDirectory($temp) | Out-Null
  try {
    $mail.BodyFormat = 2
    $index = 0
    foreach ($pair in $payload.rich.images) {
      $cid = $pair[0]
      $img = $pair[1]
      if ($img -notmatch '^data:image/(jpeg|png|webp|gif);base64,') { throw 'Unsupported image' }
      $path = Join-Path $temp ("image" + $index + "." + $Matches[1])
      [IO.File]::WriteAllBytes($path, [Convert]::FromBase64String($img.Split(',')[1]))
      $attachment = $mail.Attachments.Add($path, 1)
      $attachment.PropertyAccessor.SetProperty('http://schemas.microsoft.com/mapi/proptag/0x3712001F', [string]$cid)
      $index++
    }
    $mail.HTMLBody = $payload.rich.html
  } finally {
    [IO.Directory]::Delete($temp, $true)
  }
}
$mail.Display($false)
Write-Output 'draft'
`;

export function openWindowsDraft(payload, execute=execFile){
  const input=Buffer.from(JSON.stringify(payload),'utf8').toString('base64');
  return new Promise((resolve,reject)=>{
    const child=execute('powershell.exe',['-NoLogo','-NoProfile','-NonInteractive','-Command',windowsDraft],
      {windowsHide:true,timeout:60000},(error,stdout)=>{
        if(error)return reject(Error('Outlook 未能打开草稿，请检查经典 Outlook 配置或导出 EML。'));
        resolve(stdout.trim()==='draft'?'draft':'web');
      });
    child.stdin.on('error',reject);
    child.stdin.end(input);
  });
}

async function draft({subject,body,rich}){
  if(typeof subject!=='string'||typeof body!=='string'||body.length>100000)throw Error('邮件正文过长，请导出 EML');
  if(process.platform==='win32')return openWindowsDraft({subject,body,rich});
  if(process.platform!=='darwin')return 'web';
  try{await access('/Applications/Microsoft Outlook.app')}catch{return 'web'}
  await run('/usr/bin/osascript',['-e',outlookScript,'--',subject,body],{timeout:30000});
  return 'draft';
}
async function save({name,data}){
  if(typeof name!=='string'||!/^.{1,100}\.(pdf|eml|md)$/.test(name)||/[\/\\:\x00-\x1f]/.test(name)||name.startsWith('.'))throw Error('文件名不合法');
  if(typeof data!=='string'||data.length>64000000||!/^[A-Za-z0-9+/]+=*$/.test(data))throw Error('文件过大或内容无效');
  const bytes=Buffer.from(data,'base64');
  for(let i=0;i<500;i++){
    const filename=i?name.replace(/\.[^.]+$/,ext=>' ('+i+')'+ext):name;
    const target=join(homedir(),'Downloads',filename);
    let handle;
    try{handle=await open(target,'wx',0o600)}catch(e){if(e.code==='EEXIST')continue;throw e}
    try{await handle.writeFile(bytes)}finally{await handle.close()}
    return filename;
  }
  throw Error('同名文件过多');
}
export function apply(ctx){
  const exports=createExportStore();
  installHotspots(ctx);
  installPolish(ctx);
  ctx.commands.register({
    name:'poster-studio-output',description:'保存双周海报文件或打开 Outlook 草稿',recordInput:false,
    async handler({rawInput,agent}){
      try{
        const request=JSON.parse(rawInput);
        if(request.action==='capabilities')return {kind:'success',text:JSON.stringify({exportProtocol:1})};
        if(request.action==='export-dialog')return {kind:'success',text:JSON.stringify(await exports.choose(agent.session.id,request.name))};
        if(request.action==='export-write')return {kind:'success',text:await exports.write(agent.session.id,request.token,request.data)};
        if(!['draft','save'].includes(request.action))throw Error('不支持此操作');
        const text=await (request.action==='draft'?draft(request):save(request));
        return {kind:'success',text};
      }catch(e){return {kind:'error',text:e.message}}
    }
  });
}
