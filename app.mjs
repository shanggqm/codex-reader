import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import {homedir} from 'node:os'
import {join,basename,resolve} from 'node:path'

// Keep the original command line and file names for existing codexU installations.
export const clients={
  codex:{name:'Codex',id:'com.openai.codex',apps:['Codex.app','ChatGPT.app'],
    env:'CODEX_READER_APP',path:'app-path',log:'reader.log',args:[]},
  antigravity:{name:'Antigravity',id:'com.google.antigravity',apps:['Antigravity.app'],
    env:'ANTIGRAVITY_READER_APP',path:'antigravity-path',log:'antigravity.log',args:['--antigravity']}
}
export function findApp(explicit,client=clients.codex){
  if(process.platform!=='darwin')throw Error('阅读模式当前仅支持 macOS。')
  explicit??=process.env[client.env]
  const options=explicit?[resolve(explicit)]:['/Applications',join(homedir(),'Applications')]
    .flatMap(dir=>client.apps.map(name=>join(dir,name)))
  for(const bundle of options){
    const plist=join(bundle,'Contents/Info.plist')
    if(!fs.existsSync(plist))continue
    const field=name=>execFileSync('/usr/bin/plutil',['-extract',name,'raw','-o','-',plist],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()
    try{
      if(field('CFBundleIdentifier')!==client.id)continue
      const name=field('CFBundleExecutable')
      if(!name||basename(name)!==name||name==='..'||name==='.')continue
      const exe=join(bundle,'Contents/MacOS',name)
      if(!fs.statSync(exe).isFile())continue
      fs.accessSync(exe,fs.constants.X_OK)
      return {bundle,exe}
    }catch{continue}
  }
  throw Error('找不到 '+client.name+' 桌面端。请将它放进“应用程序”，或用 '+client.env+' 指定 .app 路径。')
}
export function appRunning(exe){
  return execFileSync('/bin/ps',['-axo','comm='],{encoding:'utf8'}).split('\n').includes(exe)
}
