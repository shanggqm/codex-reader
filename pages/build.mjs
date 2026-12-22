// Publish only public assets and bundled themes. Never copy the working tree or a local theme library.
import fs from 'node:fs'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import Ajv from 'ajv/dist/2020.js'
import standalone from 'ajv/dist/standalone/index.js'
import {schema,bundledThemes} from '../design-tokens.mjs'
import {card,readTheme,resolveTheme} from '../theme.mjs'

const root=dirname(dirname(fileURLToPath(import.meta.url)))
const site=join(root,'dist/pages')
const read=file=>fs.readFileSync(join(root,file),'utf8')
function write(file,data){
  const dest=join(site,file)
  fs.mkdirSync(dirname(dest),{recursive:true})
  fs.writeFileSync(dest,data)
}
function copy(file,dest=file){
  write(dest,fs.readFileSync(join(root,file)))
}
fs.rmSync(site,{recursive:true,force:true})
const themes=bundledThemes.map(readTheme)
const catalog=themes.map((theme,i)=>resolveTheme(theme,bundledThemes[i]))
write('swatches.html',card(catalog))
write('index.html',read('landing/index.html').replaceAll('href="https://shanggqm.github.io/codex-reader/','href="./'))
for(const file of ['page.js','page.css','book.webp','mist.webp','spring.webp',
  '0.png','1.png','2.png','3.png','4.png','brand/favicon.svg','brand/mark.svg','brand/horizontal.svg',
  'brand/social.png','brand/OFL-Lora.txt'])copy('landing/'+file,file)
for(const file of ['preview.css','diagrams.css','editor/markdown.css','editor/landscape.webp',
  'editor/folio-a.webp','editor/folio-b.webp','editor/lake.webp'])copy(file)

const csp="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; base-uri 'none'; form-action 'none'"
write('editor/index.html',read('editor/index.html')
  .replace('<meta charset="utf-8">',`<meta charset="utf-8">\n  <meta http-equiv="Content-Security-Policy" content="${csp}">`)
  .replace(/(href|src|srcset)="\/(?:landing\/)?/g,'$1="../')
  .replace('editor/studio.mjs','editor/studio.js')
  .replace('<picture>', '<a href="../" title="返回 AI Reader 首页"><picture>').replace('</picture>','</picture></a>'))
for(const file of ['editor/studio.css','editor/folio.css']){
  write(file,read(file).replaceAll('url(/landing/','url(../').replaceAll('url(/editor/','url(./'))
}

copy('node_modules/@highlightjs/cdn-assets/highlight.min.js','vendor/highlight.min.js')
copy('node_modules/katex/dist/katex.min.css','vendor/katex.min.css')
for(const font of fs.readdirSync(join(root,'node_modules/katex/dist/fonts'))){
  if(font.endsWith('.woff2'))copy('node_modules/katex/dist/fonts/'+font,'vendor/fonts/'+font)
}
for(const name of ['@highlightjs/cdn-assets','katex','marked','dompurify','ajv']){
  const license=name==='marked'?'LICENSE.md':'LICENSE'
  copy('node_modules/'+name+'/'+license,'vendor/'+name.split('/').at(-1)+'-license.txt')
}

// Compile the same JSON Schema used by the local service without runtime eval.
const ajv=new Ajv({strict:true,allErrors:true,code:{source:true,esm:true}})
const validator=standalone(ajv,ajv.compile(schema))
const imports=new Map([
  ['./backend.mjs','pages/browser.mjs'],
  ['/vendor/katex.mjs','node_modules/katex/dist/katex.mjs'],
  ['/vendor/marked.esm.js','node_modules/marked/lib/marked.esm.js'],
  ['/vendor/purify.es.mjs','node_modules/dompurify/dist/purify.es.mjs']
])
await build({
  absWorkingDir:root,entryPoints:['editor/studio.mjs'],outfile:join(site,'editor/studio.js'),
  bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,
  plugins:[{name:'reader-pages',setup(build){
    build.onResolve({filter:/^(\.\/backend\.mjs|\/vendor\/)/},({path})=>({path:join(root,imports.get(path))}))
    build.onResolve({filter:/^reader:catalog$/},()=>({path:'catalog',namespace:'reader'}))
    build.onLoad({filter:/.*/,namespace:'reader'},()=>({
      contents:validator+'\nexport const themes='+JSON.stringify(themes),resolveDir:root
    }))
  }}]
})
console.log('已构建 dist/pages · '+themes.length+' 套内置主题')
