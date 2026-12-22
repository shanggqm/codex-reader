import {protectedThemes} from './design-tokens.mjs'
import fs from 'node:fs'
import {dirname,extname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createServer} from 'node:http'
import {randomUUID} from 'node:crypto'
import {execFile} from 'node:child_process'
import {isDeepStrictEqual,parseArgs} from 'node:util'
import {checkId,resolveTheme,styleFor} from './theme.mjs'
import {createDirector} from './editor-codex.mjs'

const source=dirname(fileURLToPath(import.meta.url))
const host='127.0.0.1'
const builtin=new Set(protectedThemes)
const assets=new Map([
  ['/','editor/index.html'],
  ['/vendor/highlight.min.js','node_modules/@highlightjs/cdn-assets/highlight.min.js'],
  ['/vendor/marked.esm.js','node_modules/marked/lib/marked.esm.js'],
  ['/vendor/purify.es.mjs','node_modules/dompurify/dist/purify.es.mjs'],
  ['/vendor/katex.mjs','node_modules/katex/dist/katex.mjs'],
  ['/vendor/katex.min.css','node_modules/katex/dist/katex.min.css']
])
const {files}=JSON.parse(fs.readFileSync(join(source,'package.json'),'utf8'))
const sharedAssets=new Set([
  'design-tokens.mjs','theme-values.mjs','preview.css','diagrams.css','landing/mist.webp','landing/spring.webp',
  'landing/brand/favicon.svg','landing/brand/mark.svg','landing/brand/horizontal.svg'
])
for(const name of files){
  if(name.startsWith('editor/')||sharedAssets.has(name))assets.set('/'+name,name)
}
const mime={
  '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
  '.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.woff2':'font/woff2','.webp':'image/webp','.svg':'image/svg+xml','.png':'image/png'
}
const headers={
  'Cache-Control':'no-store',
  'X-Content-Type-Options':'nosniff',
  'Cross-Origin-Resource-Policy':'same-origin',
  'Referrer-Policy':'same-origin',
  'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
}

const stat=file=>fs.lstatSync(file,{throwIfNoEntry:false})
function regular(file){
  const info=stat(file)
  if(!info)return null
  if(!info.isFile())throw Error('只允许读写普通文件')
  const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW)
  try{return fs.readFileSync(fd,'utf8')}finally{fs.closeSync(fd)}
}
function themeFolder(dir){
  const folder=join(dir,'themes')
  if(!stat(dir)?.isDirectory()||!stat(folder)?.isDirectory())throw Error('主题目录缺失或已替换')
  return folder
}
function catalog(dir,requested){
  const folder=themeFolder(dir)
  const themes=[],issues=[]
  for(const file of fs.readdirSync(folder).sort()){
    if(!file.endsWith('.json'))continue
    try{
      const id=file.slice(0,-5)
      checkId(id)
      const theme=JSON.parse(regular(join(folder,file)))
      resolveTheme(theme,id)
      themes.push(theme)
    }catch(e){issues.push(file+' · '+e.message)}
  }
  const id=regular(join(dir,'reader.css'))?.split('\n',1)[0].split(' | ').at(-2)
  const current=themes.find(t=>t.id===id)?.id??themes.find(t=>t.id==='misty-jiangnan')?.id??themes[0]?.id
  return {themes,current,issues,requested,selected:requested??current}
}

// Publish a complete file. New IDs never replace another writer's creation.
function publish(file,content,replace){
  const temp=file+'.'+randomUUID()
  try{
    fs.writeFileSync(temp,content,{flag:'wx',mode:0o600})
    if(replace)fs.renameSync(temp,file)
    else fs.linkSync(temp,file)
  }finally{fs.rmSync(temp,{force:true})}
}
function conflict(message){throw Object.assign(Error(message),{status:409})}
function save(dir,{theme,original,apply=false},css,afterApply){
  if(typeof apply!=='boolean')throw Error('apply 需要布尔值')
  const file=join(themeFolder(dir),theme.id+'.json')
  const old=regular(file)
  const existing=old===null?null:JSON.parse(old)
  const unchanged=isDeepStrictEqual(existing,theme)
  if(builtin.has(theme.id)&&!(apply&&unchanged))conflict('内置主题只读，请换一个 ID 另存')
  if(old!==null&&!(apply&&unchanged)&&(existing?.id!==theme.id||!isDeepStrictEqual(existing,original)))
    conflict('ID 已存在或主题已在其他位置修改，请换一个 ID 或刷新后重试')
  if(old===null&&original?.id===theme.id)conflict('原主题已移除，请刷新后重试')
  const target=join(dir,'reader.css')
  const before=apply?regular(target):null
  // Restore both files if activation or the install receipt update fails.
  const undo=[]
  function put(path,previous,content){
    publish(path,content,previous!==null)
    undo.push(()=>previous===null?fs.unlinkSync(path):publish(path,previous,true))
  }
  try{
    if(!unchanged)put(file,old,JSON.stringify(theme,null,2)+'\n')
    if(apply){
      put(target,before,css)
      afterApply?.()
    }
  }catch(e){
    for(const restore of undo.reverse())restore()
    throw e
  }
}

async function payload(req,direct=false){
  const chunks=[]
  let bytes=0
  for await(const chunk of req.iterator({destroyOnReturn:false})){
    bytes+=chunk.length
    if(bytes>(direct?8192:1024*1024))throw Object.assign(Error(direct?'灵感请求超过 8 KB':'主题数据超过 1 MB'),{status:413})
    chunks.push(chunk)
  }
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'))}
  catch{throw Error('JSON 格式无效')}
}
function handler({dir,requested,afterApply,director=createDirector()}){
  return async (req,res)=>{
    const send=(status,data,type='application/json; charset=utf-8')=>{
      if(res.destroyed)return
      res.writeHead(status,{...headers,'Content-Type':type})
      res.end(Buffer.isBuffer(data)?data:JSON.stringify(data))
    }
    try{
      const authority=host+':'+req.socket.localPort
      const {method,headers:h}=req
      const path=req.url.split('?',1)[0]
      // Reject cross-origin writes and DNS rebinding, including for loopback clients.
      if(h.host!==authority||(h.origin!==undefined||method==='POST')&&h.origin!=='http://'+authority)
        return send(403,{error:'仅接受本机编辑器请求'})
      if(method==='GET'){
        if(path==='/api/themes')return send(200,catalog(dir,requested))
        if(path==='/api/codex')return send(200,await director.status())
        let asset=assets.get(path)
        if(/^\/vendor\/fonts\/KaTeX_[a-zA-Z0-9_-]+\.woff2$/.test(path))asset='node_modules/katex/dist'+path.slice(7)
        if(asset){
          const file=join(source,asset)
          if(stat(file)?.isFile()&&fs.realpathSync(file)===file)
            return send(200,fs.readFileSync(file),mime[extname(asset)])
        }
      }
      if(method==='POST'&&(path==='/api/validate'||path==='/api/save'||path==='/api/direct')){
        if(h['content-type']?.split(';',1)[0].trim().toLowerCase()!=='application/json')
          return send(415,{error:'请使用 application/json'})
        const data=await payload(req,path==='/api/direct')
        if(path==='/api/direct'){
          if(res.destroyed)return
          const controller=new AbortController()
          res.once('close',()=>controller.abort())
          return send(200,await director.direct(data,controller.signal))
        }
        const css=styleFor(resolveTheme(data?.theme))
        if(path==='/api/save')save(dir,data,css,afterApply)
        return send(200,{ok:true})
      }
      send(404,{error:'找不到资源'})
    }catch(e){
      if(e.code)return send(500,{error:'无法读写编辑器文件 · '+e.code})
      send(e.status||400,{error:e.message})
    }
  }
}

export async function listenEditor({dir=source,port=0,requested,afterApply,director}={}){
  const {themes}=catalog(dir,requested)
  if(requested!==undefined&&!themes.some(t=>t.id===requested))throw Error('未知或无效的主题 '+requested)
  const server=createServer({requestTimeout:15000},handler({dir,requested,afterApply,director}))
  await new Promise((resolve,reject)=>{
    server.once('error',reject)
    server.listen(port,host,resolve)
  })
  return server
}
export async function startEditor(args,setup){
  const usage='用法  editor [主题 ID] [--port 0-65535] [--no-open]'
  const {positionals,values}=parseArgs({args,allowPositionals:true,options:{
    port:{type:'string'},'no-open':{type:'boolean'},help:{type:'boolean',short:'h'}
  }})
  if(values.help)return console.log(usage)
  const port=values.port??'4177'
  if((!setup&&positionals.length>1)||!/^\d{1,5}$/.test(port)||Number(port)>65535)throw Error(usage)
  const options=setup?setup(positionals.length?positionals.join(' '):undefined):{requested:positionals[0]}
  let server
  try{server=await listenEditor({...options,port:Number(port)})}
  catch(e){
    if(e.code!=='EADDRINUSE'||values.port!==undefined)throw e
    server=await listenEditor(options)
  }
  const url='http://'+host+':'+server.address().port+'/'
  console.log('AI Reader 主题编辑器',url,'· 按 Ctrl+C 退出')
  console.log('主题目录',themeFolder(options.dir??source))
  if(!values['no-open']&&process.platform==='darwin')
    execFile('/usr/bin/open',[url],error=>{if(error)console.error('请在浏览器中打开',url)})
  return server
}
