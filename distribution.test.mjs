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
  run(['use','3'])
  assert.match(css(),/a-first/)
  run(['theme','new','another','疏影','Other Shade'])
  assert.match(run(['疏影'],false),/主题重名/)
  assert.match(run(['9'],false),/找不到主题/)
  assert.match(css(),/a-first/)
  run(['use','Early Shade'])
  assert.match(css(),/a-first/)
  run(['uninstall'])
})
