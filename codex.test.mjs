import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {setTimeout as sleep} from 'node:timers/promises'
import {listenEditor} from './editor-server.mjs'
import {createDirector} from './editor-codex.mjs'
import {styles} from './editor/engine.mjs'

const ideas=styles.slice(0,3).map(({id,zh,en,description,traits})=>
  ({id,zh,en,description,traits,colors:['#2b635f','#cb5124','#fff8ea']}))
const request={prompt:'京都的旧书店',stats:{length:512,cjkRatio:.81,codeRatio:0,headings:4},preferences:{density:.3}}
async function until(ready){
  for(let i=0;i<150;i++){
    if(ready())return
    await sleep(20)
  }
  assert.fail('等待 Codex 测试进程超时')
}

// Only a temporary CLI fixture is ever executed. No user account or model calls.
function stub(t,mode='ok'){
  const root=fs.mkdtempSync(join(tmpdir(),'reader-director-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const command=join(root,'codex'),log=join(root,'input.json')
  fs.writeFileSync(command,`#!/usr/bin/env node
const fs=require('node:fs')
const args=process.argv.slice(2),mode=${JSON.stringify(mode)}
if(args.join(' ')==='exec --help'){
  if(mode!=='old')console.log('--ignore-rules --ignore-user-config --output-schema --ephemeral --skip-git-repo-check --strict-config')
  process.exit(0)
}
if(args.join(' ')==='login status'){
  console.error('private local account details')
  process.exit(mode==='signed-out'?1:0)
}
const data=JSON.parse(fs.readFileSync(0,'utf8'))
const schema=JSON.parse(fs.readFileSync(args[args.indexOf('--output-schema')+1],'utf8'))
const log=${JSON.stringify(log)}
fs.writeFileSync(log+'.tmp',JSON.stringify({args,cwd:process.cwd(),env:Object.keys(process.env),data,schema,pid:process.pid}))
fs.renameSync(log+'.tmp',log)
const ideas=${JSON.stringify(ideas)}
switch(data.prompt){
  case 'malformed':console.log('private response');process.exit(0)
  case 'unknown':ideas[0].id='unknown';break
  case 'colors':ideas[0].colors[0]='url(bad)';break
  case 'unexpected':ideas[0].unknown=true;break
  case 'range':ideas[0].traits.warmth=1.1;break
  case 'duplicate':ideas[1].id=ideas[0].id;break
  case 'empty':ideas[0].zh=' ';break
  case 'exit':console.error('private error');process.exit(1)
  case 'sleep':setInterval(()=>{},1000);break
}
console.log(JSON.stringify({ideas}))
`,{mode:0o700})
  return {command,log,read:()=>JSON.parse(fs.readFileSync(log,'utf8'))}
}
async function fixture(t){
  const files=stub(t)
  const server=await listenEditor({director:createDirector({command:files.command})})
  t.after(()=>{server.close();server.closeAllConnections()})
  const origin='http://127.0.0.1:'+server.address().port
  const post=(data,options={})=>fetch(origin+'/api/direct',{
    method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(data),...options
  })
  return {...files,origin,post}
}

test('Codex 缺失、版本不兼容或未登录时说明原因，保留本地生成',async t=>{
  for(const [mode,expected] of [['missing',/未找到/],['old',/升级/],['signed-out',/登录/]]){
    const {command,log}=stub(t,mode)
    if(mode==='missing')fs.unlinkSync(command)
    const d=createDirector({command})
    const status=await d.status()
    assert.equal(status.available,false)
    assert.match(status.reason,expected)
    await assert.rejects(d.direct(request),e=>e.status===503&&!e.message.includes('private'))
    assert.equal(fs.existsSync(log),false)
  }
})

test('艺术指导只接收同源请求、灵感文字与限定数字，不向命令行传入文稿',async t=>{
  const {origin,post,log,read}=await fixture(t)
  assert.deepEqual(await (await fetch(origin+'/api/codex')).json(),{available:true,reason:''})
  for(const headers of [{},{origin:'https://other.example','Content-Type':'application/json'}]){
    assert.equal((await post(request,{headers})).status,403)
  }
  assert.equal((await post(request,{headers:{origin,'Content-Type':'text/plain'}})).status,415)
  assert.equal((await post({prompt:'a'.repeat(8192)})).status,413)
  for(const invalid of [{prompt:''},{prompt:'a'.repeat(501)},{prompt:'  '},{markdown:'全文'},{stats:{body:'全文'}},
    {stats:{headings:'5'}},{stats:{cjkRatio:1.1}},{stats:{name:1}},{preferences:{density:-.1}},{preferences:{source:1}}]){
    assert.equal((await post({...request,...invalid})).status,400)
  }
  assert.equal(fs.existsSync(log),false)
  const result=await post(request)
  assert.equal(result.status,200)
  assert.deepEqual(await result.json(),{ideas})
  const {args,data,cwd,env,schema}=read()
  assert.deepEqual(data,request)
  assert.equal(args[0],'exec')
  assert.ok(!args.join(' ').includes(request.prompt))
  for(const flag of ['--ignore-rules','--ignore-user-config','--output-schema','--ephemeral','--strict-config',
    'features.shell_tool=false','features.hooks=false','features.apps=false','features.plugins=false',
    'features.view_image=false','web_search="disabled"','permissions.reader.filesystem={":workspace_roots"="read"}',
    'permissions.reader.network.enabled=false','approval_policy="never"'])assert.ok(args.includes(flag),flag)
  assert.ok(!env.includes('OPENAI_API_KEY')&&!env.includes('CODEX_API_KEY'))
  assert.deepEqual(schema.properties.ideas.items.properties.id.enum,styles.map(t=>t.id))
  assert.equal(fs.existsSync(cwd),false)
})

test('校验三套方案及其设计参数，不回显模型错误信息',async t=>{
  const {command}=stub(t)
  const d=createDirector({command})
  for(const prompt of ['malformed','unknown','colors','unexpected','range','duplicate','empty','exit']){
    await assert.rejects(d.direct({prompt}),e=>e.status===(prompt==='exit'?503:502)&&!e.message.includes('private'))
  }
})

test('并发请求限流，浏览器取消时停止 CLI 并清理临时文件',{timeout:8000},async t=>{
  const {post,log,read}=await fixture(t)
  const controller=new AbortController()
  const pending=post({prompt:'sleep'},{signal:controller.signal})
  try{
    await until(()=>fs.existsSync(log))
    const {cwd,pid}=read()
    assert.equal((await post(request)).status,429)
    controller.abort()
    await assert.rejects(pending,{name:'AbortError'})
    await until(()=>!fs.existsSync(cwd))
    assert.throws(()=>process.kill(pid,0),{code:'ESRCH'})
    assert.equal((await post(request)).status,200)
  }finally{controller.abort()}
})

test('超时的 Codex 调用自动终止',async t=>{
  const {command}=stub(t)
  const d=createDirector({command,timeout:150})
  await assert.rejects(d.direct({prompt:'sleep'}),e=>e.status===504)
})
