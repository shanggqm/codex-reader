import test from 'node:test'
import assert from 'node:assert/strict'
import {protectedThemes} from './design-tokens.mjs'
import fs from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {get} from 'node:http'
import {spawn,spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {listenEditor} from './editor-server.mjs'
import {compile,readTheme,resolveTheme,styleFor} from './theme.mjs'
import {resolveValues} from './theme-values.mjs'

const base=readTheme('spring-breeze')
const custom={...base,id:'local-ink',zh:'墨色',en:'Ink'}
const read=file=>fs.readFileSync(file,'utf8')
async function fixture(t,options={}){
  const dir=fs.mkdtempSync(join(tmpdir(),'reader-studio-'))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  const folder=join(dir,'themes'),css=join(dir,'reader.css')
  fs.mkdirSync(folder)
  fs.writeFileSync(join(folder,'spring-breeze.json'),JSON.stringify(base))
  fs.writeFileSync(css,compile('spring-breeze'))
  const server=await listenEditor({dir,...options})
  t.after(()=>server.close())
  const {address,port}=server.address()
  assert.equal(address,'127.0.0.1')
  const origin='http://'+address+':'+port
  const request=(path,options)=>fetch(origin+path,options)
  const post=(data,path='/api/save')=>request(path,{
    method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(data)
  })
  return {dir,folder,css,origin,request,post}
}

test('编辑器仅提供白名单资源和同源 JSON 接口',async t=>{
  const {folder,origin,request,post}=await fixture(t,{requested:base.id})
  const data=await (await request('/api/themes')).json()
  assert.deepEqual(data,{themes:[base],requested:base.id,current:base.id,selected:base.id,issues:[]})
  for(const path of ['/','/editor/landscape.webp','/editor/markdown.mjs','/theme-values.mjs','/preview.css',
    '/landing/brand/horizontal.svg','/landing/brand/mark.svg','/landing/brand/favicon.svg',
    '/editor/backend.mjs','/editor/engine.mjs','/editor/deck.mjs','/editor/discover.mjs','/editor/inspiration.mjs',
    '/editor/folio.css','/editor/folio-a.webp','/editor/folio-b.webp','/editor/lake.webp',
    '/vendor/purify.es.mjs','/vendor/marked.esm.js','/vendor/highlight.min.js','/vendor/katex.mjs',
    '/vendor/katex.min.css','/vendor/fonts/KaTeX_Main-Regular.woff2']){
    const r=await request(path)
    assert.equal(r.status,200,path)
    if(path.endsWith('.svg'))assert.equal(r.headers.get('Content-Type'),'image/svg+xml')
    assert.equal(r.headers.get('Cache-Control'),'no-store')
    assert.ok((await r.arrayBuffer()).byteLength>0)
  }
  for(const path of ['/cli.mjs','/editor/%2E%2E%2Fcli.mjs','/themes/spring-breeze.json','/package.json','/vendor/fonts/../package.json'])
    assert.equal((await request(path)).status,404,path)
  const rebinding=await new Promise((resolve,reject)=>{
    get(origin+'/api/themes',{headers:{Host:'example.org'}},res=>{res.resume();resolve(res.statusCode)}).on('error',reject)
  })
  assert.equal(rebinding,403)
  for(const headers of [{},{origin:'null'},{origin:'https://example.org'}])
    assert.equal((await request('/api/save',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({theme:custom})})).status,403)
  assert.equal((await request('/api/save',{method:'POST',headers:{origin},body:'{}'})).status,415)
  assert.equal((await post({theme:'x'.repeat(1<<20)})).status,413)
  assert.deepEqual(fs.readdirSync(folder),['spring-breeze.json'])
})

test('先校验再保存，亮暗预览与实际编译结果一致，冲突保留磁盘版本',async t=>{
  const {folder,css,request,post}=await fixture(t)
  const file=join(folder,'local-ink.json')
  const current=read(css)
  assert.deepEqual(await (await post({theme:custom},'/api/validate')).json(),{ok:true})
  assert.equal(fs.existsSync(file),false)
  for(const id of protectedThemes)
    assert.equal((await post({theme:{...custom,id},original:base,apply:true})).status,409)
  for(const theme of [{...custom,id:'../bad'},{...custom,tokens:{text:{body:'{text.body}'}}},{...custom,version:2}])
    assert.equal((await post({theme,apply:true})).status,400)
  assert.equal(fs.existsSync(file),false)
  assert.equal((await post({theme:custom})).status,200)
  assert.deepEqual(JSON.parse(read(file)),custom)
  assert.equal(read(css),current)
  const changed={...custom,tokens:{typography:{'body-size':21},text:{body:'{text.heading}'}}}
  assert.equal((await post({theme:changed,apply:true})).status,409)
  assert.equal((await post({theme:changed,original:custom,apply:true})).status,200)
  const compiled=resolveTheme(changed)
  assert.deepEqual(resolveValues(changed),{light:compiled.light,dark:compiled.dark})
  assert.equal(read(css),styleFor(compiled))
  assert.equal((await (await request('/api/themes')).json()).current,custom.id)
  assert.equal((await post({theme:custom,original:custom,apply:true})).status,409)
  assert.deepEqual(JSON.parse(read(file)),changed)
  assert.equal(read(css),styleFor(compiled))
})

test('符号链接、无效文件和目录替换均不会写入外部文件',async t=>{
  const {dir,folder,css,request,post}=await fixture(t)
  const outside=join(dir,'keep.json')
  const content=JSON.stringify(custom)
  fs.writeFileSync(outside,content)
  fs.symlinkSync(outside,join(folder,'local-ink.json'))
  fs.writeFileSync(join(folder,'broken.json'),'{')
  const data=await (await request('/api/themes')).json()
  assert.deepEqual(data.themes,[base])
  assert.equal(data.issues.length,2)
  assert.equal((await post({theme:{...custom,zh:'已修改'},original:custom})).status,400)
  fs.unlinkSync(css)
  fs.symlinkSync(outside,css)
  const other={...custom,id:'test-other'}
  assert.equal((await post({theme:other,apply:true})).status,400)
  assert.equal(fs.existsSync(join(folder,'test-other.json')),false)
  fs.renameSync(folder,folder+'-backup')
  fs.symlinkSync(dir,folder)
  assert.equal((await post({theme:other})).status,400)
  assert.equal(fs.existsSync(join(dir,'test-other.json')),false)
  assert.equal(read(outside),content)
})

test('应用失败还原主题与 reader.css',async t=>{
  const {folder,css,post}=await fixture(t,{afterApply(){throw Error('模拟安装记录更新失败')}})
  const previous=read(css)
  const file=join(folder,'local-ink.json')
  assert.equal((await post({theme:custom,apply:true})).ok,false)
  assert.equal(fs.existsSync(file),false)
  fs.writeFileSync(file,JSON.stringify(custom))
  assert.equal((await post({theme:{...custom,zh:'正墨'},apply:true,original:custom})).ok,false)
  assert.equal(read(file),JSON.stringify(custom))
  assert.equal(read(css),previous)
})

test('三种命令入口都支持编辑器帮助和端口检查',()=>{
  for(const args of [['theme.mjs','editor'],['cli.mjs','editor'],['cli.mjs','theme','editor']]){
    args[0]=fileURLToPath(new URL(args[0],import.meta.url))
    const run=(...extra)=>spawnSync(process.execPath,[...args,...extra],{encoding:'utf8',timeout:5000})
    assert.match(run('--help').stdout,/--no-open/)
    assert.match(run('--port','65536').stderr,/--port/)
  }
})

test('cmr 从安装目录编辑并应用，安装记录只跟踪生成的 CSS',{timeout:10000},async t=>{
  const home=fs.mkdtempSync(join(tmpdir(),'reader-cli-editor-'))
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}))
  const root=join(home,'Applications','Codex Reader'),dir=join(root,'.reader')
  const marker=join(root,'.codex-reader.json')
  const {name,version}=JSON.parse(read(new URL('package.json',import.meta.url)))
  fs.mkdirSync(join(dir,'themes'),{recursive:true})
  fs.writeFileSync(join(dir,'themes','spring-breeze.json'),JSON.stringify(base))
  fs.writeFileSync(marker,JSON.stringify({name,version,format:1,files:{}}))
  const cli=fileURLToPath(new URL('cli.mjs',import.meta.url))
  const child=spawn(process.execPath,[cli,'editor','2','--port','0','--no-open'],{env:{...process.env,HOME:home}})
  t.after(()=>child.kill())
  const origin=await new Promise((resolve,reject)=>{
    let text=''
    child.on('error',reject)
    child.on('exit',()=>reject(Error(text)))
    child.stderr.on('data',chunk=>{text+=chunk})
    child.stdout.on('data',chunk=>{
      text+=chunk
      const m=text.match(/http:\/\/127\.0\.0\.1:\d+/)
      if(m)resolve(m[0])
    })
  })
  const info=await (await fetch(origin+'/api/themes')).json()
  assert.deepEqual(info.themes,[base])
  assert.equal(info.requested,'spring-breeze')
  const saved=await fetch(origin+'/api/save',{
    method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({theme:custom,apply:true})
  })
  assert.equal(saved.status,200)
  assert.deepEqual(JSON.parse(read(join(dir,'themes','local-ink.json'))),custom)
  const hash=createHash('sha256').update(read(join(dir,'reader.css'))).digest('hex')
  assert.deepEqual(JSON.parse(read(marker)).files,{'.reader/reader.css':hash})
})
