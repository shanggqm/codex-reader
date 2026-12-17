import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import {homedir} from 'node:os'
import {join,basename,resolve} from 'node:path'

// Both display names have shipped with this identifier. Never use a name alone.
export function findApp(explicit=process.env.CODEX_READER_APP){
  if(process.platform!=='darwin')throw Error('阅读模式当前仅支持 macOS。')
  const options=explicit?[resolve(explicit)]:['/Applications',join(homedir(),'Applications')]
    .flatMap(dir=>['Codex.app','ChatGPT.app'].map(name=>join(dir,name)))
  for(const bundle of options){
    const plist=join(bundle,'Contents/Info.plist')
    if(!fs.existsSync(plist))continue
    const field=name=>execFileSync('/usr/bin/plutil',['-extract',name,'raw','-o','-',plist],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()
    try{
      if(field('CFBundleIdentifier')!=='com.openai.codex')continue
      const name=field('CFBundleExecutable')
      if(!name||basename(name)!==name)continue
      const exe=join(bundle,'Contents/MacOS',name)
      fs.accessSync(exe,fs.constants.X_OK)
      return {bundle,exe}
    }catch{continue}
  }
  throw Error('找不到 Codex 桌面端。请将它放进“应用程序”，或用 CODEX_READER_APP 指定 .app 路径。')
}
export function appRunning(exe){
  return execFileSync('/bin/ps',['-axo','comm='],{encoding:'utf8'}).split('\n').includes(exe)
}
