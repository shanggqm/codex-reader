import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {join,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {tmpdir} from 'node:os'
import {spawnSync} from 'node:child_process'

const dir=dirname(fileURLToPath(import.meta.url))
function sandbox(t){
  const home=fs.mkdtempSync(join(tmpdir(),'reader-test 临时-'))
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}))
  const root=join(home,'Applications','Codex Reader')
  // Exercise bundle discovery without launching or requiring the desktop client.
  const app=join(home,'Fixture.app')
  fs.mkdirSync(join(app,'Contents/MacOS'),{recursive:true})
  fs.writeFileSync(join(app,'Contents/Info.plist'),
    '<plist version="1.0"><dict><key>CFBundleIdentifier</key><string>com.openai.codex</string><key>CFBundleExecutable</key><string>fixture</string></dict></plist>')
  fs.writeFileSync(join(app,'Contents/MacOS/fixture'),'#!/bin/sh\nexit 1\n',{mode:0o755})
  const run=(args,ok=true,extra={})=>{
    const r=spawnSync(process.execPath,[join(dir,'cli.mjs'),...args],{
      cwd:home,env:{...process.env,HOME:home,CODEX_READER_APP:app,...extra},timeout:30000,encoding:'utf8'
    })
    assert.equal(r.status,ok?0:1,r.stderr||r.stdout)
    return r.stdout+r.stderr
  }
  return {home,root,run}
}
test('拒绝错误的应用标识，不创建安装目录',t=>{
  const {root,home,run}=sandbox(t)
  const app=join(home,'ChatGPT.app')
  fs.mkdirSync(join(app,'Contents'),{recursive:true})
  fs.writeFileSync(join(app,'Contents/Info.plist'),'<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>org.example.other</string><key>CFBundleExecutable</key><string>ChatGPT</string></dict></plist>')
  assert.match(run(['install'],false,{CODEX_READER_APP:app}),/找不到 Codex/)
  assert.equal(fs.existsSync(root),false)
})
test('同名目录和符号链接保持不动',t=>{
  const {home,root,run}=sandbox(t)
  fs.mkdirSync(root,{recursive:true})
  fs.writeFileSync(join(root,'note.txt'),'do not delete')
  for(const cmd of ['install','uninstall'])assert.match(run([cmd],false),/同名目录/)
  assert.equal(fs.readFileSync(join(root,'note.txt'),'utf8'),'do not delete')
  fs.renameSync(root,join(home,'saved'))
  fs.symlinkSync(join(home,'saved'),root)
  assert.match(run(['uninstall'],false),/同名目录/)
  assert.equal(fs.readFileSync(join(root,'note.txt'),'utf8'),'do not delete')
})
test('安装失败可回退，卸载保留用户文件和自定义主题',t=>{
  const {home,root,run}=sandbox(t)
  run(['install','--theme','spring-breeze'])
  const css=()=>fs.readFileSync(join(root,'.reader','reader.css'),'utf8')
  assert.equal(fs.readFileSync(join(root,'.reader','LICENSE'),'utf8'),fs.readFileSync(join(dir,'LICENSE'),'utf8'))
  const before=css()
  assert.match(before,/spring-breeze/)
  assert.match(run(['update','--theme','missing'],false),/未知主题/)
  assert.equal(css()===before,true)
  fs.writeFileSync(join(root,'用户笔记'),'保留')
  run(['theme','new','dusk','暮色','Dusk'])
  run(['use','dusk'])
  const receipt=join(root,'.codex-reader.json')
  const legacy=JSON.parse(fs.readFileSync(receipt,'utf8'))
  fs.writeFileSync(receipt,JSON.stringify({...legacy,name:'codex-md-reader'}))
  run(['update'])
  assert.equal(JSON.parse(fs.readFileSync(receipt,'utf8')).name,'@easyuseai/codex-md-reader')
  assert.match(css(),/dusk/)
  run(['uninstall'])
  assert.equal(fs.existsSync(root),false)
  const saved=fs.readdirSync(join(home,'Applications')).map(d=>join(home,'Applications',d))
  assert.ok(saved.some(d=>fs.existsSync(join(d,'themes','dusk.json'))))
  assert.ok(saved.some(d=>fs.existsSync(join(d,'用户笔记'))))
  assert.match(run(['uninstall']),/无需卸载/)
})
test('cmr 主题编号固定，名称与 ID 通用，无效输入保留上次选择',t=>{
  const {root,run}=sandbox(t)
  const css=()=>fs.readFileSync(join(root,'.reader','reader.css'),'utf8').split('\n')[0]
  const first=run(['list'])
  assert.match(first,/1 \* misty-jiangnan/)
  assert.match(first,/2 +spring-breeze/)
  assert.match(run(['999'],false),/找不到主题/)
  assert.equal(fs.existsSync(root),false)
  run(['use','2'])
  assert.match(css(),/spring-breeze/)
  run(['theme','new','a-first','疏影','Early Shade'])
  run(['use','1'])
  assert.match(css(),/misty-jiangnan/)
  run(['use','如沐春风'])
  assert.match(css(),/spring-breeze/)
  run(['use','MISTY','Jiangnan'])
  assert.match(css(),/misty-jiangnan/)
  run(['use','spring-breeze'])
  assert.match(css(),/spring-breeze/)
  for(const [i,name] of ['长安暮鼓','松间晨露','紫夜星图','雪落无声','海棠花笺'].entries()){
    run(['use',String(i+3)])
    assert.ok(css().startsWith('/* '+name))
  }
  run(['use','8'])
  assert.match(css(),/a-first/)
  run(['theme','new','another','疏影','Other Shade'])
  assert.match(run(['疏影'],false),/主题重名/)
  assert.match(run(['10'],false),/找不到主题/)
  assert.match(css(),/a-first/)
  run(['use','Early Shade'])
  assert.match(css(),/a-first/)
  run(['uninstall'])
})
test('原生助手仅传递 Pipe，保留双向通信和退出码，拒绝端口参数',t=>{
  const {home}=sandbox(t)
  const fixture=join(home,'模拟客户端')
  fs.writeFileSync(fixture,`#!/bin/sh
printf '%s\\n' "$@"
read -r message <&3
printf '%s' "$message" >&4
exit 37
`,{mode:0o755})
  const input=join(home,'input')
  fs.writeFileSync(input,'pipe-ok\n')
  const fd=fs.openSync(input,'r')
  t.after(()=>fs.closeSync(fd))
  const run=(...args)=>spawnSync(join(dir,'reader-spawn'),[fixture,...args],{
    encoding:'utf8',timeout:5000,stdio:['ignore','pipe','pipe',fd,'pipe']
  })
  const r=run()
  assert.equal(r.status,37,r.stderr)
  assert.equal(r.stdout,'--remote-debugging-pipe\n')
  assert.equal(r.output[4],'pipe-ok')
  assert.match(run('--remote-debugging-port=0').stderr,/启动参数无效/)
  fs.unlinkSync(fixture)
  assert.match(run().stderr,/无法启动客户端/)
})
test('安装后助手缺失时明确报错，保留安装和主题',t=>{
  const {root,run}=sandbox(t)
  run(['install'])
  const helper=join(root,'.reader','reader-spawn')
  fs.accessSync(helper,fs.constants.X_OK)
  fs.unlinkSync(helper)
  assert.match(run(['start'],false),/无法运行原生助手/)
  assert.match(run(['status']),/misty-jiangnan/)
})

test('Antigravity 独立入口、安装路径与 Codex 共享主题，拒绝 IDE',t=>{
  const {home,root,run}=sandbox(t)
  const bundle=join(home,'Antigravity.app')
  const env={ANTIGRAVITY_READER_APP:bundle}
  fs.cpSync(join(home,'Fixture.app'),bundle,{recursive:true})
  const plist=join(bundle,'Contents/Info.plist')
  const original=fs.readFileSync(plist,'utf8')
  const setId=id=>fs.writeFileSync(plist,original.replace('com.openai.codex',id))
  setId('com.google.antigravity-ide')
  assert.match(run(['antigravity'],false,env),/找不到 Antigravity/)
  assert.ok(!fs.existsSync(root))
  setId('com.google.antigravity')
  run(['install'],true,env)
  fs.accessSync(join(root,'启动Antigravity阅读模式.command'),fs.constants.X_OK)
  assert.match(run(['status']),/Antigravity 阅读进程 未启动 .*Antigravity.app/)
  // Both stub clients exit immediately. Only the matching log may change.
  run(['antigravity','2'],false)
  const log=name=>fs.existsSync(join(root,'.reader',name))
  assert.ok(log('antigravity.log')&&!log('reader.log'))
  assert.match(run(['list']),/2 \* spring-breeze/)
  run(['codex','4'],false)
  assert.ok(log('reader.log'))
  assert.match(run(['status']),/pine-dew/)
  run(['update'])
  assert.match(run(['status']),/pine-dew/)
  run(['uninstall'])
  assert.ok(!fs.existsSync(root))
})

test('Antigravity 匹配本地页面，主题变量限定到文档预览',async()=>{
  const {mainPage,previewCSS}=await import('./antigravity.mjs')
  const {compile}=await import('./theme.mjs')
  const {bundledThemes}=await import('./design-tokens.mjs')
  const main={type:'page',url:'http://127.0.0.1:55555/'}
  assert.ok(mainPage(main))
  for(const url of ['http://localhost:9999/','https://example.org/','data:text/html,test','app://-/index.html']){
    assert.equal(mainPage({...main,url}),false)
  }
  assert.ok(mainPage({...main,url:'http://127.0.0.1:55555/onboarding'}))
  assert.ok(mainPage({...main,url:'http://127.0.0.1:55555/other'}))
  assert.ok(!mainPage({...main,type:'webview'}))
  assert.ok(mainPage({...main,openerId:'other'}))
  for(const id of bundledThemes){
    const css=previewCSS(compile(id))
    assert.match(css,/^\[data-testid="commentable-content"\] > \.md-divider-spacing/)
    assert.doesNotMatch(css,/:root|\.cm-|pointer-events|user-select|!important|@import/)
    const keys=new Set([...css.matchAll(/(--cr-[\w-]+): /g)].map(m=>m[1]))
    for(const [,name] of css.matchAll(/var\((--cr-[\w-]+)/g))assert.ok(keys.has(name),name)
  }
  assert.throws(()=>previewCSS('body {color:red}'),/主题变量/)
})

test('两个独立 Pipe 同时运行，编辑器应用后两端接收同一主题',{timeout:30000},async t=>{
  const {listenEditor}=await import('./editor-server.mjs')
  const {readTheme}=await import('./theme.mjs')
  const {setTimeout:sleep}=await import('node:timers/promises')
  const {root,home,run}=sandbox(t)
  const ag=join(home,'Antigravity.app')
  fs.cpSync(join(home,'Fixture.app'),ag,{recursive:true})
  const plist=join(ag,'Contents/Info.plist')
  fs.writeFileSync(plist,fs.readFileSync(plist,'utf8').replace('com.openai.codex','com.google.antigravity'))
  // Stub the two renderer endpoints using only inherited file descriptors.
  for(const [client,url] of [['Fixture','app://-/index.html'],['Antigravity','http://127.0.0.1:52418/']]){
    const exe=join(home,client+'.app','Contents/MacOS/fixture')
    fs.writeFileSync(exe,`#!/usr/bin/env node
const fs=require('node:fs'),{Socket}=require('node:net')
if(process.argv.slice(2).join(' ')!=='--remote-debugging-pipe')process.exit(2)
const input=new Socket({fd:3,readable:true,writable:false})
const output=new Socket({fd:4,readable:false,writable:true})
let buffer=''
input.setEncoding('utf8').on('data',chunk=>{
  buffer+=chunk
  while(buffer.includes('\\0')){
    const i=buffer.indexOf('\\0')
    const {id,method,params}=JSON.parse(buffer.slice(0,i))
    buffer=buffer.slice(i+1)
    const expression=params.expression||''
    if(expression.includes('--cr-paper:'))fs.writeFileSync('${client}.css',expression)
    const result=method==='Target.getTargets'?{targetInfos:[{type:'page',url:'${url}',targetId:'t'}]}:
      method==='Target.attachToTarget'?{sessionId:'s'}:{result:{value:true}}
    output.write(JSON.stringify({id,result})+'\\0')
  }
})
setInterval(()=>{if(!fs.existsSync('keep-running'))process.exit()},100)
setTimeout(()=>process.exit(),25000)
`)
  }
  const keep=join(home,'keep-running')
  fs.writeFileSync(keep,'')
  try{
    run(['codex','2'],true,{ANTIGRAVITY_READER_APP:ag})
    run(['antigravity'])
    assert.equal(run(['status']).match(/阅读进程 运行中/g)?.length,2)
    assert.match(run(['uninstall'],false),/先用/)
    const server=await listenEditor({dir:join(root,'.reader')})
    try{
      const origin='http://127.0.0.1:'+server.address().port
      const theme={...readTheme('spring-breeze'),id:'sync-test',zh:'同步测试',en:'Sync Test'}
      theme.palette.paper.light='#fdfeff'
      const response=await fetch(origin+'/api/save',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({theme,apply:true})})
      assert.equal(response.status,200)
      const synced=()=>['Fixture','Antigravity'].every(c=>fs.readFileSync(join(home,c+'.css'),'utf8').includes('#fdfeff'))
      for(let i=0;i<50&&!synced();i++)await sleep(100)
      assert.ok(synced())
    }finally{server.close()}
  }finally{fs.unlinkSync(keep)}
})
