#!/usr/bin/env node
import {bundledThemes as shortcuts} from './design-tokens.mjs'
import fs from 'node:fs'
import {homedir} from 'node:os'
import {join,dirname,relative,basename} from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawn,execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {createInterface} from 'node:readline/promises'
import {setTimeout as sleep} from 'node:timers/promises'
import {findApp,appRunning,clients} from './app.mjs'

process.umask(0o077)
const source=dirname(fileURLToPath(import.meta.url))
const read=file=>fs.readFileSync(file,'utf8')
const json=file=>JSON.parse(read(file))
const pkg=json(join(source,'package.json'))
const home=homedir()
const apps=join(home,'Applications')
const root=join(apps,'Codex Reader')
const runtime=join(root,'.reader')
const marker='.codex-reader.json'
const defaultTheme=shortcuts[0]
const digest=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const type=file=>fs.lstatSync(file,{throwIfNoEntry:false})
const present=file=>type(file)?.isFile()===true
const packDirs=['@highlightjs/cdn-assets','ajv','fast-deep-equal','fast-uri','json-schema-traverse','require-from-string',
  'marked','dompurify','katex']

function installed(){
  const stat=type(root)
  if(!stat)return null
  const meta=join(root,marker)
  if(stat.isDirectory()&&type(runtime)?.isDirectory()&&present(meta)){
    const data=json(meta)
    // The original ZIP installer used the unscoped name in its receipt.
    if([pkg.name,'codex-md-reader'].includes(data.name)&&data.files&&data.format===1)return data
  }
  throw Error('同名目录不属于本工具，已保留原状。请检查 '+root)
}
function locate(client){
  const saved=join(runtime,client.path)
  return findApp(process.env[client.env]||(present(saved)?read(saved):undefined),client)
}
function launchArgs(client){
  return [join(runtime,'launch.mjs'),...client.args]
}
function running(client){
  const processes=execFileSync('/bin/ps',['-axww','-o','args='],{encoding:'utf8'}).split('\n')
  return (client?[client]:Object.values(clients)).some(item=>{
    const suffix=' '+launchArgs(item).join(' ')
    return processes.some(line=>line.endsWith(suffix))
  })
}
function active(dir){
  const file=join(dir,'reader.css')
  if(!present(file))return defaultTheme
  const id=read(file).split('\n',1)[0].split(' | ').at(-2)
  return id?.match(/^[a-z][a-z0-9-]*$/)?id:defaultTheme
}
function theme(dir,args){
  try{
    return execFileSync(process.execPath,[join(dir,'theme.mjs'),...args],{encoding:'utf8',cwd:dir,stdio:['ignore','pipe','pipe']})
  }catch(e){throw Error(e.stderr?.trim()||e.message)}
}
function copyTree(src,dst){
  if(!type(src)?.isDirectory())throw Error('缺少运行依赖 '+src)
  fs.cpSync(src,dst,{recursive:true,filter:f=>{
    if(type(f).isSymbolicLink())throw Error('依赖中含有未预期的符号链接 '+f)
    return true
  }})
}
function copyRuntime(dir){
  for(const file of ['package.json','README.md',...pkg.files]){
    const target=join(dir,file)
    fs.mkdirSync(dirname(target),{recursive:true})
    fs.copyFileSync(join(source,file),target)
    if(file==='reader-spawn')fs.chmodSync(target,0o755)
  }
  for(const name of packDirs){
    const src=join(source,'node_modules',name),dest=join(dir,'node_modules',name)
    if(name==='@highlightjs/cdn-assets'){
      fs.mkdirSync(dest,{recursive:true})
      for(const f of ['package.json','highlight.min.js','LICENSE'])fs.copyFileSync(join(src,f),join(dest,f))
    }else copyTree(src,dest)
  }
}
// Track only files installed by the package. Do not follow links or delete
// unknown files, including a user's edited copies of the supplied themes.
function inventory(dir,current=dir,files={}){
  for(const f of fs.readdirSync(current,{withFileTypes:true})){
    const full=join(current,f.name)
    if(f.isDirectory())inventory(dir,full,files)
    else if(f.isFile())files[relative(dir,full)]=digest(full)
  }
  return files
}
function retire(folder,manifest){
  function prune(dir){
    for(const item of fs.readdirSync(dir,{withFileTypes:true})){
      const file=join(dir,item.name),key=relative(folder,file)
      if(item.isDirectory())prune(file)
      else if(item.isFile()&&(key===marker||key==='.reader/reader.log'||key==='.reader/antigravity.log'||manifest.files[key]===digest(file)))fs.unlinkSync(file)
    }
    if(!fs.readdirSync(dir).length)fs.rmdirSync(dir)
  }
  prune(folder)
  if(type(folder)){
    const custom=join(folder,'.reader','themes')
    if(type(join(folder,'.reader'))?.isDirectory()&&type(custom)?.isDirectory()&&!type(join(folder,'themes'))){
      fs.renameSync(custom,join(folder,'themes'))
      if(!fs.readdirSync(join(folder,'.reader')).length)fs.rmdirSync(join(folder,'.reader'))
    }
    console.log('已保留用户新增或修改的文件',folder)
  }
}
function updateHashes(names){
  const data=installed()
  for(const name of names)data.files[name]=digest(join(root,name))
  const temp=join(root,marker+'.'+process.pid)
  fs.writeFileSync(temp,JSON.stringify(data),{flag:'wx'})
  fs.renameSync(temp,join(root,marker))
}
function install(id,quiet=false){
  const old=installed()
  if(old&&running())throw Error('请先用 ⌘Q 退出所有通过阅读模式启动的客户端，再更新。')
  const overrides=new Map()
  let available=false
  for(const client of Object.values(clients)){
    const saved=join(runtime,client.path)
    const preferred=process.env[client.env]||(old&&present(saved)?read(saved):undefined)
    try{
      const app=findApp(preferred,client)
      if(preferred)overrides.set(client.path,app.bundle)
      available=true
    }catch(error){
      if(process.env[client.env])throw error
    }
  }
  if(!available)throw Error('找不到 Codex 或 Antigravity 独立客户端，请先安装其中一个。')
  const selected=id||(old?active(runtime):defaultTheme)
  fs.mkdirSync(apps,{recursive:true})
  const stage=fs.mkdtempSync(join(apps,'.codex-reader-install-'))
  const dir=join(stage,'.reader')
  let backup
  try{
    copyRuntime(dir)
    fs.writeFileSync(join(dir,'node-path'),process.execPath)
    for(const [file,bundle] of overrides)fs.writeFileSync(join(dir,file),bundle)
    for(const name of ['启动阅读模式.command','启动Antigravity阅读模式.command','切换主题.command','卸载阅读模式.command','reader']){
      const file=join(stage,name)
      fs.copyFileSync(join(dir,'install.command'),file)
      fs.chmodSync(file,0o755)
    }
    fs.copyFileSync(join(dir,'USAGE.md'),join(stage,'使用说明.md'))
    const files=inventory(stage)
    const carried=[]
    if(old){
      const themes=join(runtime,'themes')
      if(!type(themes)?.isDirectory())throw Error('主题目录缺失或已替换，未更新。')
      for(const f of fs.readdirSync(themes,{withFileTypes:true})){
        if(!f.isFile()||!f.name.endsWith('.json'))continue
        const key=join('.reader','themes',f.name)
        if(old.files[key]===digest(join(root,key)))continue
        fs.copyFileSync(join(root,key),join(stage,key))
        carried.push(key)
      }
    }
    theme(dir,['build'])
    theme(dir,['use',selected])
    fs.copyFileSync(join(dir,'swatches.html'),join(stage,'主题色谱.html'))
    for(const name of ['.reader/theme.schema.json','.reader/reader.css','.reader/swatches.html','主题色谱.html']){
      files[name]=digest(join(stage,name))
    }
    fs.writeFileSync(join(stage,marker),JSON.stringify({name:pkg.name,version:pkg.version,format:1,files}))
    if(old){
      backup=fs.mkdtempSync(join(apps,'Codex Reader 保留文件-'))
      fs.renameSync(root,backup)
    }
    try{fs.renameSync(stage,root)}
    catch(e){if(backup)fs.renameSync(backup,root);throw e}
    if(backup){
      // These files have been transferred byte-for-byte to the new install.
      for(const key of carried)old.files[key]=digest(join(root,key))
      retire(backup,old)
    }
  }finally{if(type(stage))fs.rmSync(stage,{recursive:true,force:true})}
  if(quiet)return
  console.log(old?'已更新':'已安装','AI Reader',pkg.version,'·',selected)
  console.log('目录',root)
  console.log('完全退出目标客户端后，Codex 请双击「启动阅读模式.command」，Antigravity 请双击「启动Antigravity阅读模式.command」。')
}
function uninstall(){
  const old=installed()
  if(!old){console.log('未安装，无需卸载。');return}
  if(running())throw Error('请先用 ⌘Q 退出所有通过阅读模式启动的客户端，再卸载。')
  const backup=fs.mkdtempSync(join(apps,'Codex Reader 保留文件-'))
  fs.renameSync(root,backup)
  retire(backup,old)
  console.log('已卸载阅读入口。下次直接从原图标启动客户端。')
}
// Reserve the bundled slots even if a custom theme sorts ahead of them.
function choices(){
  const dir=installed()?runtime:source
  const available=fs.readdirSync(join(dir,'themes')).filter(name=>name.endsWith('.json')).map(name=>name.slice(0,-5))
  const ids=[...shortcuts,...available.filter(id=>!shortcuts.includes(id)).sort()]
  return ids.map((id,i)=>{
    const file=join(dir,'themes',id+'.json')
    if(!present(file))return null
    try{
      const t=json(file)
      if(t.id!==id||typeof t.zh!=='string'||typeof t.en!=='string')throw Error('主题元数据无效')
      return {id,zh:t.zh,en:t.en,number:i+1}
    }catch(e){
      console.error('已跳过 '+id+'，'+e.message)
      return null
    }
  }).filter(Boolean)
}
function list(){
  const selected=installed()?active(runtime):defaultTheme
  for(const t of choices())console.log(t.number,t.id===selected?'*':' ',t.id,t.zh+' · '+t.en)
}
function resolveTheme(input){
  const normal=s=>s.trim().toLowerCase().replace(/\s+/g,' ')
  const key=normal(input)
  const themes=choices()
  const exact=themes.find(t=>String(t.number)===key||t.id===key)
  if(exact)return exact
  const matches=themes.filter(t=>key===normal(t.zh)||key===normal(t.en))
  if(matches.length===1)return matches[0]
  if(matches.length>1)throw Error('主题重名，请使用编号或 ID。运行 cmr list 查看。')
  throw Error('找不到主题「'+input+'」。运行 cmr list 查看编号和名称。')
}
function prepare(id,client){
  const data=installed()
  const version=s=>s.split('.').reduce((v,n)=>v*100000+Number(n),0)
  const pending=data&&version(data.version)<version(pkg.version)
  const busy=pending&&running()
  if(busy&&client===clients.antigravity&&!present(join(runtime,'antigravity.mjs'))){
    throw Error('旧版阅读模式正在运行。请先退出通过阅读模式启动的 Codex，再运行 cmr antigravity。')
  }
  if(!data||(pending&&!busy)){
    install(id,true)
  }else if(id){
    theme(runtime,['use',id])
    updateHashes(['.reader/reader.css'])
  }
}
async function start(input,client=clients.codex){
  const selected=input===undefined?null:resolveTheme(input)
  const {exe,bundle}=locate(client)
  const live=installed()&&running(client)
  if(!live&&appRunning(exe))throw Error(client.name+' 已通过其他方式启动。请保存工作，按 ⌘Q 完全退出后再运行 cmr '+client.name.toLowerCase()+(selected?' '+selected.number:'')+'。')
  prepare(selected?.id,client)
  const label=(selected||choices().find(t=>t.id===active(runtime)))?.zh||active(runtime)
  if(live){
    if(appRunning(exe))execFileSync('/usr/bin/open',[bundle])
    console.log((selected?'已切换主题':'阅读模式正在运行')+' · '+label)
    return
  }
  const log=join(runtime,client.log)
  const fd=fs.openSync(log,fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_TRUNC|fs.constants.O_NOFOLLOW,0o600)
  let child
  try{
    child=spawn(process.execPath,launchArgs(client),{cwd:home,stdio:['ignore',fd,fd],
      detached:true,env:{...process.env,[client.env]:bundle}})
  }finally{fs.closeSync(fd)}
  let failed
  child.on('error',error=>{failed=error})
  child.unref()
  for(let i=0;i<60;i++){
    await sleep(250)
    if(failed)throw failed
    if(child.exitCode!==null||child.signalCode){
      const reason=read(log).split('\n').find(line=>line.startsWith('启动失败'))
      throw Error(reason||'启动失败，请检查 '+log)
    }
    if(read(log).includes('等待登录')){console.log(client.name+' 已启动，登录后将自动应用共享主题。');return}
    if(read(log).includes('已加载 reader.css')){
      console.log(client.name+' 阅读模式已启动 · '+label)
      return
    }
  }
  throw Error('尚未确认加载，请检查 '+log)
}
async function editor(args){
  const {startEditor}=await import('./editor-server.mjs')
  return startEditor(args,input=>{
    const requested=input===undefined?undefined:resolveTheme(input).id
    // A package cache or a global npm directory is not durable user storage.
    if(!installed()&&!source.includes('/node_modules/'))return {dir:source,requested}
    prepare()
    return {dir:runtime,requested,afterApply:()=>updateHashes(['.reader/reader.css'])}
  })
}
function manage(args){
  const [action,...params]=args
  if(action==='list')return list()
  if(action==='use'){
    if(!params.length)throw Error('用法  cmr use <编号或名称>')
    const selected=resolveTheme(params.join(' '))
    prepare(selected.id)
    console.log('已选择 '+selected.zh+' · '+selected.id)
    return
  }
  if(!['new','validate','build','export'].includes(action))throw Error('可用主题命令为 editor、list、use、new、validate、build、export')
  prepare()
  const result=theme(runtime,args)
  if(action==='build'){
    fs.copyFileSync(join(runtime,'swatches.html'),join(root,'主题色谱.html'))
    updateHashes(['.reader/theme.schema.json','.reader/swatches.html','主题色谱.html'])
  }
  process.stdout.write(result)
  if(action==='new')console.log(join(runtime,'themes',args[1]+'.json'))
}
async function choose(){
  list()
  const prompt=createInterface({input:process.stdin,output:process.stdout})
  try{
    const answer=(await prompt.question('输入主题序号或名称，回车取消  ')).trim()
    if(answer)manage(['use',answer])
  }finally{prompt.close()}
}
const help='AI Reader '+pkg.version+' · macOS\n'+
  '  cmr / cmr codex [主题]  启动 Codex，默认沿用上次主题\n'+
  '  cmr antigravity [主题]  启动 Antigravity 独立客户端\n'+
  '  两个客户端共享当前主题，首次默认烟雨江南。\n'+
  '  cmr 1                  烟雨江南 · Misty Jiangnan\n'+
  '  cmr 2                  如沐春风 · Spring Breeze\n'+
  '  cmr 3 至 7             长安暮鼓、松间晨露、紫夜星图、雪落无声、海棠花笺\n'+
  '  cmr <名称或 ID>        启动阅读模式，已启动时切换主题\n'+
  '  cmr list               查看编号、名称和当前主题\n'+
  '  cmr use <编号或名称>   只切换主题，不启动客户端\n'+
  '  cmr status             查看安装状态和客户端\n'+
  '  cmr editor [主题]      打开本地主题编辑器，可加 --port N、--no-open\n'+
  '  cmr theme <命令>       editor、list、use、new、validate、export、build\n'+
  '  cmr test [客户端] [主题] 在临时配置中验证预览\n'+
  '  cmr install / update   初始化或更新阅读入口\n'+
  '  cmr uninstall          卸载阅读入口，保留自定义文件'
async function main([cmd,...args]){
  if(!cmd&&basename(process.argv[1])==='cmr')return start()
  if(!cmd||['-h','--help','help'].includes(cmd))console.log(help)
  else if(cmd==='--version'||cmd==='-v')console.log(pkg.version)
  else if(['install','update'].includes(cmd)){
    if(args.length&&(args.length!==2||args[0]!=='--theme'||!args[1]))throw Error('用法  install [--theme ID]')
    install(args[1])
  }else if(cmd==='uninstall'){
    if(args.length)throw Error('用法  cmr uninstall')
    uninstall()
  }else if(Object.hasOwn(clients,cmd))await start(args.length?args.join(' '):undefined,clients[cmd])
  else if(cmd==='start')await start(args.length?args.join(' '):undefined)
  else if(cmd==='choose')await choose()
  else if(cmd==='editor')await editor(args)
  else if(cmd==='theme'&&args[0]==='editor')await editor(args.slice(1))
  else if(cmd==='theme')manage(args)
  else if(['list','use'].includes(cmd))manage([cmd,...args])
  else if(cmd==='status'){
    const data=installed()
    console.log(data?'已安装 '+data.version+' · '+active(runtime)+'\n'+root:'尚未初始化。运行 cmr codex 或 cmr antigravity 即可启动。')
    for(const client of Object.values(clients)){
      let path
      try{path=locate(client).bundle}catch{path='未找到'}
      console.log(client.name,'阅读进程',running(client)?'运行中':'未启动','·',path)
    }
  }else if(cmd==='test'){
    const client=Object.hasOwn(clients,args[0])?clients[args.shift()]:clients.codex
    const {bundle}=locate(client)
    const id=args.length?resolveTheme(args.join(' ')).id:undefined
    prepare(undefined,client)
    execFileSync(process.execPath,[...launchArgs(client),'--test',id||active(runtime)],{stdio:'inherit',env:{...process.env,[client.env]:bundle}})
  }else if(cmd.startsWith('-'))throw Error('未知选项 '+cmd+'\n'+help)
  else await start([cmd,...args].join(' '))
}
try{await main(process.argv.slice(2))}catch(e){console.error(e.message);process.exitCode=1}
