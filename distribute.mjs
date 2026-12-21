import fs from 'node:fs'
import {join,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {tmpdir} from 'node:os'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {bundledThemes} from './design-tokens.mjs'
import {compile} from './theme.mjs'

const src=dirname(fileURLToPath(import.meta.url))
const pkg=JSON.parse(fs.readFileSync(join(src,'package.json'),'utf8'))
const dist=join(src,'dist')
const work=fs.mkdtempSync(join(tmpdir(),'reader-release-'))
const run=(cmd,args,cwd=work)=>execFileSync(cmd,args,{encoding:'utf8',cwd})
const sha=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const base=pkg.name.replace(/^@/,'').replace('/','-')+'-'+pkg.version
const tgz=base+'.tgz',zip=base+'-macos.zip'
try{
  run('/bin/sh',['build-native.sh'],src)
  for(const name of bundledThemes)compile(name)
  fs.mkdirSync(dist,{recursive:true})
  const [meta]=JSON.parse(run('npm',['pack','--offline','--ignore-scripts','--json','--pack-destination',work],src))
  const allow=new Set(['README.md','package.json',...pkg.files])
  for(const file of meta.files){
    if(!allow.has(file.path)&&!file.path.startsWith('node_modules/'))throw Error('包中有额外文件 '+file.path)
    allow.delete(file.path)
  }
  if(allow.size)throw Error('包内缺少 '+[...allow].join(', '))
  if(meta.filename!==tgz)throw Error('包名异常 '+meta.filename)
  run('/usr/bin/tar',['-xzf',tgz])
  const folder='Codex Reader '+pkg.version
  const tree=join(work,folder)
  fs.mkdirSync(tree)
  const runtime=join(tree,'.reader')
  fs.renameSync(join(work,'package'),runtime)
  // Keep the browser build and its license. The source package includes
  // additional stylesheet and language files that the launcher never reads.
  const hl=join(runtime,'node_modules/@highlightjs/cdn-assets')
  for(const name of fs.readdirSync(hl)){
    if(!['highlight.min.js','package.json','LICENSE'].includes(name))fs.rmSync(join(hl,name),{recursive:true,force:true})
  }
  const entry=join(tree,'安装或更新.command')
  fs.copyFileSync(join(runtime,'install.command'),entry)
  fs.chmodSync(entry,0o755)
  fs.copyFileSync(join(runtime,'USAGE.md'),join(tree,'使用说明.md'))
  run('/usr/bin/zip',['-q','-X','-r',zip,folder])
  const sums=[]
  for(const file of [zip,tgz]){
    const archive=join(work,file)
    sums.push(sha(archive)+'  '+file)
    fs.copyFileSync(archive,join(dist,file))
    console.log(file,Math.ceil(fs.statSync(archive).size/1024)+' KB')
  }
  fs.writeFileSync(join(dist,'SHA256SUMS.txt'),sums.join('\n')+'\n')
  console.log(dist)
}finally{fs.rmSync(work,{recursive:true,force:true})}
