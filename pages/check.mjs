import assert from 'node:assert/strict'
import fs from 'node:fs'
import {bundledThemes} from '../design-tokens.mjs'

const base=new URL('https://example.org/codex-reader/')
const output=new URL('../dist/pages/',import.meta.url)
const read=name=>fs.readFileSync(new URL(name,output),'utf8')

// Resolve local links exactly as a project site would, including the repository prefix.
function check(file,link){
  if(link.startsWith('data:')||link.startsWith('#'))return
  const url=new URL(link,new URL(file,base))
  if(url.origin!==base.origin)return
  assert.ok(url.pathname.startsWith(base.pathname),file+' points outside site: '+link)
  const path=url.pathname.slice(base.pathname.length)+(url.pathname.endsWith('/')?'index.html':'')
  assert.ok(fs.existsSync(new URL(path,output)),file+' missing asset: '+path)
}
for(const file of ['index.html','editor/index.html','swatches.html']){
  for(const [,link] of read(file).matchAll(/(?:href|src|srcset)="([^"]+)"/g))check(file,link)
}
for(const file of ['page.css','editor/folio.css','editor/studio.css']){
  for(const [,quoted,plain] of read(file).matchAll(/url\((?:"([^"]+)"|([^)]+))\)/g))check(file,quoted??plain)
}
const bundle=read('editor/studio.js')
assert.doesNotMatch(bundle,/\/api\/|127\.0\.0\.1|localhost/)
const data=read('swatches.html').match(/<script[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/)
assert.deepEqual(JSON.parse(data[1]).themes.map(t=>t.id),bundledThemes)
for(const id of bundledThemes)assert.ok(bundle.includes(id),id)
console.log('页面路径、编辑器资源与公开主题清单检查通过')
