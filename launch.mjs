import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {spawn} from 'node:child_process'
import {tmpdir,homedir} from 'node:os'
import {setTimeout as sleep} from 'node:timers/promises'
import {findApp,appRunning,clients} from './app.mjs'
const ag=process.argv[2]==='--antigravity'
const client=ag?clients.antigravity:clients.codex
const adapter=ag?await import('./antigravity.mjs'):null
const {exe}=findApp(undefined,client)
const args=process.argv.slice(ag?3:2)
const test=args[0]==='--test'
// Test a theme in a temporary profile without replacing the active reader.css.
const testCss=test&&args[1]?(await import('./theme.mjs')).compile(args[1]):null
const dir=test?fs.mkdtempSync(tmpdir()+'/reader-'):null
const css=new URL('./reader.css',import.meta.url)
if(testCss===null)fs.accessSync(css)
const readLocal=path=>fs.readFileSync(new URL(path,import.meta.url),'utf8')
const library=ag?null:readLocal('./node_modules/@highlightjs/cdn-assets/highlight.min.js')
if(!test&&appRunning(exe)){
 console.error(client.name+' 正在运行，请先用 ⌘Q 完全退出，再启动阅读模式。');process.exit(1)
}
const env={...process.env}
for(const k of Object.keys(env))if(k.startsWith('CODEX_'))delete env[k]
delete env.ANTIGRAVITY_READER_APP
if(test&&ag){
 env.HOME=dir+'/home'
 env.TMPDIR=dir+'/'
 fs.mkdirSync(env.HOME)
}else if(test)env.CODEX_HOME=dir+'/home'
// Only the helper constructs Chromium switches. Never retry via TCP or direct spawn.
const helper=fileURLToPath(new URL('./reader-spawn',import.meta.url))
const app=spawn(helper,dir?[exe,'--user-data-dir='+dir+'/profile']:[exe],{
 env,cwd:homedir(),stdio:['ignore','ignore','inherit','pipe','pipe']
})
let stopping=false,loaded=false,waitingForLogin=false
function stop(){
 stopping=true
 app.kill()
}
for(const signal of ['SIGTERM','SIGINT','SIGHUP'])process.once(signal,stop)
let seq=0,buf='',waiting=new Map()
function call(method,params={},sessionId){
 return new Promise((resolve,reject)=>{
 const id=++seq
 const t=setTimeout(()=>{waiting.delete(id);reject(Error(method+' 超时'))},6000)
 waiting.set(id,msg=>{clearTimeout(t);msg.error?reject(Error(msg.error.message)):resolve(msg.result)})
 app.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0')
 })
}
app.stdio[4].setEncoding('utf8').on('data',chunk=>{
 buf+=chunk
 let end
 while((end=buf.indexOf('\0'))!==-1){
 const m=JSON.parse(buf.slice(0,end));buf=buf.slice(end+1)
 waiting.get(m.id)?.(m);waiting.delete(m.id)
 }
})
app.stdio[3].on('error',()=>{})
app.stdio[4].on('error',error=>console.error('读取调试管道失败',error.message))
app.on('error',error=>{
 console.error('启动失败：无法运行原生助手，请重新安装 Reader。源码用户请运行 npm run build。',error.message)
 process.exitCode=1
})
app.on('close',(code,signal)=>{
 if(dir)fs.rmSync(dir,{recursive:true,force:true,maxRetries:3})
 if(!stopping&&(code!==0||!loaded)){
   console.error('启动失败或客户端异常退出',signal||code)
   process.exitCode=1
 }
 process.exit(process.exitCode||0)
})
const sessions=new Map()
async function evaluate(sessionId,expression){
 const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},sessionId)
 if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||'页面执行失败')
 return r.result.value
}
async function apply(){
 const style=testCss??fs.readFileSync(css,'utf8')
 const helper=ag?null:readLocal('./highlight.js')
 const {targetInfos}=await call('Target.getTargets')
 for(const id of sessions.keys())if(!targetInfos.some(t=>t.targetId===id))sessions.delete(id)
 for(const t of targetInfos){
 if(ag&&!test&&!waitingForLogin&&adapter.mainPage(t,true)&&new URL(t.url).pathname==='/onboarding'){
   waitingForLogin=true
   console.log('等待登录 Antigravity')
 }
 const eligible=ag?adapter.mainPage(t,test):t.type==='page'&&/^app:\/\/-\/index\.html(?:[?#]|$)/.test(t.url)
 if(!eligible)continue
 const id=t.targetId
 try{
 let entry=sessions.get(id)
 if(!entry){
 const {sessionId}=await call('Target.attachToTarget',{targetId:id,flatten:true})
 sessions.set(id,entry={sessionId})
 }
 const sid=entry.sessionId
 if(ag){
   if(!await adapter.applyPreview(evaluate,sid,t,style,entry,test))continue
   loaded=true
   console.log('已加载 reader.css · Antigravity')
   return sid
 }
 const ready=await evaluate(sid,'!!document.getElementById("local-codex-reader") && typeof window.__readerStop==="function"')
 if(ready&&entry.css===style&&entry.helper===helper)continue
 const ok=await evaluate(sid,`(()=>{
 if(location.protocol!=="app:"||location.hostname!=="-"||!document.head)return false
 const el=document.getElementById("local-codex-reader")||document.createElement("style")
 el.id="local-codex-reader"
 el.textContent=${JSON.stringify(style)}
 document.head.append(el)
 return !!el.sheet && (!el.textContent.trim()||el.sheet.cssRules.length>0)
 })()`)
 if(!ok)continue
 // Replacing the stylesheet discards the selectors bound to CodeMirror tokens.
 await evaluate(sid,'(()=>{\n'+library+'\n'+helper+'\ninstallReader(hljs)})()')
 entry.helper=helper
 entry.css=style
 loaded=true
 console.log('已加载 reader.css，修改并保存即可刷新。')
 return sid
 }catch(e){const prev=sessions.get(id);sessions.delete(id);if(prev)await call('Target.detachFromTarget',{sessionId:prev.sessionId}).catch(()=>{});throw e}
 }
}
if(test){
 try{
 let sid
 for(let i=0;i<30&&!sid;i++){await sleep(500);sid=await apply()}
 if(!sid)throw Error('未找到 '+client.name+' 窗口')
 if(ag){
   await evaluate(sid,'('+adapter.checkPreview.toString()+')()')
 }else{
 const result=await evaluate(sid,`(async()=>{
 if(typeof window.__readerStats!=='function')throw Error('未加载阅读模式状态检查')
 // Let MutationObserver queue discovery and paint first. A new root can
 // schedule another frame, so wait for the actual queue to drain.
 const settled=(stage,roots=1)=>new Promise((resolve,reject)=>{
   let frame
   const timeout=setTimeout(()=>{
     cancelAnimationFrame(frame)
     reject(Error(stage+' 等待渲染超时 '+JSON.stringify(window.__readerStats())))
   },1500)
   const check=()=>{
     const state=window.__readerStats()
     if(state.roots!==roots||state.pending){frame=requestAnimationFrame(check);return}
     clearTimeout(timeout)
     resolve(state)
   }
   queueMicrotask(()=>{frame=requestAnimationFrame(check)})
 })
 const wrap=document.createElement('div')
 wrap.innerHTML='<div class="relative rounded-lg overflow-auto h-full bg-surface"><div class="px-4 py-3"><div class="text-size-chat"><h2>标题</h2><p>文件</p></div></div></div><div class="text-size-chat"><div data-editor-search-surface="true"><div class="cm-editor"><div class="cm-scroller"><div class="cm-content" data-language="markdown"><div class="cm-line"><span class="file-editor-heading file-editor-heading-1">标题</span></div></div></div></div></div><h2>标题</h2><p>对话</p></div>'
 wrap.querySelector('.cm-content').insertAdjacentHTML('beforeend','<div class="cm-markdown-table"><div class="cm-markdown-table-header"><span class="cm-markdown-table-cell">表头</span></div></div><div class="cm-line cm-markdown-code-line cm-markdown-code-line-first" data-language="bash"></div><div class="cm-line cm-markdown-code-line">mkdir "$HOME"</div><div class="cm-line cm-markdown-code-line cm-markdown-code-line-last"></div>')
 const sample=wrap.querySelector('.cm-content')
 const table=document.createElement('div')
 table.className='cm-markdown-table'
 table.style.width='420px'
 for(const cells of [['ID','说明','状态'],['01','这是用于检查自适应列宽的长说明，短标签和数字列应让出更多空间。','完成']]){
   const tr=document.createElement('div')
   tr.className='cm-line cm-markdown-table-row'
   for(const text of cells){
     const cell=document.createElement('span')
     cell.className='cm-markdown-table-cell'
     cell.textContent=text
     tr.append(cell)
   }
   table.append(tr)
 }
 sample.append(table)
 const diagramTest=document.createElement('div')
 diagramTest.innerHTML=[
   '<svg id="chatgpt-mermaid-test-flow" aria-roledescription="flowchart-v2"><g class="node"><rect class="label-container"/></g><g class="node mermaid-decision"><rect class="label-container"/></g></svg>',
   '<svg id="chatgpt-mermaid-test-pie"><path class="pieCircle"/><path class="pieCircle"/><g class="legend"><rect/></g><g class="legend"><rect/></g></svg>',
   '<svg id="plain-svg"><g class="node"><rect class="label-container" fill="#123456"/></g></svg>',
   '<span class="katex"><span class="katex-html">v</span></span>',
   '<span class="katex-display"><span class="katex"><span class="katex-html">x</span></span></span>'
 ].join('')
 sample.append(diagramTest)
 const editorRules=document.createElement('style')
 editorRules.textContent='.ͼtestStrong {font-weight:600} .ͼtestStrike {text-decoration:line-through} .ͼtestInline {background-color:var(--color-codex-editor-inline-code-background)}'
 wrap.append(editorRules)
 const prose=document.createElement('div')
 prose.className='cm-line'
 prose.style.width='120px'
 prose.innerHTML='正文<span class="ͼtestStrong">跨行的重点文字需要每行都显示底纹。</span><span class="ͼtestStrike">忽略</span>'
 sample.append(prose)
 const legacy=wrap.querySelector('p')
 legacy.insertAdjacentHTML('afterend','<blockquote>引用<blockquote>嵌套引用</blockquote></blockquote>')
 for(const text of ['第一行','第二行','最后一行']){
   const row=document.createElement('div')
   row.className='cm-line cm-markdown-blockquote'
   row.innerHTML='<span>'+text+'</span>'
   sample.append(row)
 }
 const alerts=['note','tip','important','warning','caution'].map(kind=>{
   const gap=document.createElement('div')
   gap.style.height='12px'
   const marker=document.createElement('div')
   marker.className='cm-line cm-markdown-blockquote'
   marker.innerHTML='<span>[!</span><span>'+kind.toUpperCase()+'</span><span>]</span>'
   const message=marker.cloneNode(false)
   message.innerHTML='<span>观测站 · '+kind+'</span>'
   sample.append(gap,marker,message)
   return {kind,marker,message}
 })
 legacy.innerHTML='正文<strong>加粗</strong><del>忽略</del>'
 legacy.insertAdjacentHTML('afterend','<ul><li>项目<ol><li>子项</li></ol></li></ul>')
 sample.insertAdjacentHTML('beforeend','<div class="cm-line"><span class="cm-markdown-list-marker">1.</span>列表</div><div class="cm-line"><span class="cm-markdown-list-marker">•</span>子项</div>')
 legacy.insertAdjacentHTML('afterend','<div class="inline-test"><code>value</code></div><pre><code>block</code></pre>')
 sample.insertAdjacentHTML('beforeend','<div class="cm-line"><span class="ͼtestInline">value</span><span class="ͼtestStrong ͼtestInline">bold</span></div>')
 const blockToken=document.createElement('span')
 blockToken.className='ͼtestInline'
 blockToken.textContent=' --help'
 sample.querySelector('.cm-markdown-code-line-first + div').append(blockToken)
 const chatStrong=document.createElement('strong')
 chatStrong.innerHTML='<span>聊天区</span>'
 wrap.querySelectorAll('p')[1].append(chatStrong)
 // Use CodeMirror source offsets. Pre-tagging spans would hide failures in link detection.
 const cases=[
   ['普通链接','[普通链接](https://example.com "示例站点")','link'],
   ['手册','[手册](./README.md)','local'],
   ['目录','[目录](#目录)','anchor'],
   ['crew@example.org','<crew@example.org>','mail'],
   ['引用式链接','[引用式链接][station]','link'],
   ['短引用','[短引用][]','link'],
   ['隐式引用','[隐式引用]','link'],
 ]
 const links=cases.map(([label,text],index)=>{
   const row=document.createElement('div')
   row.className='cm-line'
   const span=document.createElement('span')
   span.className='test-token'
   const labelNode=index===0?span.appendChild(document.createElement('span')):span
   labelNode.textContent=label
   const source=[text,'[station]: https://example.org','[短引用]: https://example.org','[隐式引用]: https://example.org'].join('\\n')
   const doc={length:source.length,lineAt:()=>({text,from:0}),toString:()=>source}
   span.cmTile={posAtStart:text.indexOf(label),root:{view:{state:{doc}}}}
   row.append(span)
   sample.append(row)
   return span
 })
 const swatch=document.createElement('span')
 wrap.append(swatch)
 const token=name=>{
   swatch.style.color='var(--cr-'+name+')'
   return getComputedStyle(swatch).color
 }
 const first=wrap.querySelector('.file-editor-heading').parentElement
 for(let i=2;i<=6;i++){
   const row=first.cloneNode(true)
   row.firstElementChild.className='file-editor-heading file-editor-heading-'+Math.min(4,i)
   const text='#'.repeat(i)+' 标题'
   row.cmTile={posAtStart:0,root:{view:{state:{doc:{length:text.length,lineAt:()=>({text})}}}}}
   if(i===2||i===3){
     const headings=['## 第一节','~~~','## 代码','~~~','## 第二节','### 子节']
     const doc={length:100,lineAt:()=>({number:i+3}),line:n=>({text:headings[n-1]})}
     row.cmTile={posAtStart:0,root:{view:{state:{doc}}}}
   }
   first.parentElement.append(row)
 }
 document.body.append(wrap)
 try{
 await settled('首次挂载')
 const sheet=document.getElementById('local-codex-reader').sheet
 if(sheet.disabled)throw Error('首次挂载后未启用阅读主题')
 const read=()=>Array.from(wrap.querySelectorAll('p'),n=>[getComputedStyle(n).fontSize,getComputedStyle(n).lineHeight])
 const chatStyle=()=>['fontWeight','backgroundImage','textDecorationLine'].map(k=>getComputedStyle(chatStrong)[k]).join(';')
 // Compare with the client's own style in the same frame. Its styles can
 // finish loading between scrolling frames in a fresh profile.
 const withoutTheme=measure=>{
   sheet.disabled=true
   try{return measure()}finally{sheet.disabled=false}
 }
 const chatIsolated=()=>chatStyle()===withoutTheme(chatStyle)
 const setting=name=>getComputedStyle(sample).getPropertyValue('--cr-'+name).trim()
 const amount=name=>parseFloat(setting(name))
 const quoteIndent=(amount('quote-pad-x')+34)+'px'
 const emphasis=[legacy,prose].every(row=>{
   const strong=getComputedStyle(row.firstElementChild)
   const strike=getComputedStyle(row.lastElementChild)
   return getComputedStyle(row).fontWeight===setting('body-weight')&&strong.fontWeight===setting('strong-weight')&&strike.fontWeight===setting('body-weight')&&
     strong.backgroundImage.includes('linear-gradient')&&strong.textDecorationLine==='underline'&&
     strong.textDecorationStyle===setting('strong-style')&&strong.boxDecorationBreak==='clone'&&
     strike.textDecorationLine==='line-through'&&strike.backgroundImage==='none'
 })&&prose.firstElementChild.getClientRects().length>1&&chatIsolated()
 // Simulate replacing a visible row after scrolling; the old Range is no longer usable.
 const replacement=links[0].cloneNode(true)
 replacement.cmTile=links[0].cmTile
 links[0].replaceWith(replacement)
 links[0]=replacement
 await settled('替换链接行')
 const colors=()=>Array.from(wrap.querySelectorAll('h2'),n=>getComputedStyle(n).color)
 const scroller=sample.closest('.cm-scroller')
 const widths=()=>[...table.children].map(row=>[...row.children].map(c=>c.offsetWidth))
 const [top,bottom]=widths()
 const autoTable=top[1]>top[0]*2 && String(top)===String(bottom) && table.clientWidth===table.scrollWidth
 table.style.width=amount('table-column-min')*2.5+'px'
 const scrollTable=table.scrollWidth>table.clientWidth && widths()[0].every(w=>w>=amount('table-column-min'))
 table.style.width='420px'
 const gutters=[0,32].every(gap=>{
   scroller.style.setProperty('--file-action-gutter',gap+'px')
   const c=getComputedStyle(scroller)
   return parseFloat(c.paddingLeft)===amount('page-padding')&&parseFloat(c.paddingRight)+gap===amount('page-padding')&&
     parseFloat(getComputedStyle(legacy.parentElement).paddingLeft)>=30
 })
 // Ask the actual text node's parent for its color. CodeMirror can nest a
 // token inside spans or place its text directly in the line.
 const highlightColor=(el,key,word)=>{
   const name='reader-'+key
   const range=[...CSS.highlights.get(name)??[]].find(r=>el.contains(r.startContainer)&&r.toString()===word)
   if(!range)throw Error('高亮范围缺失 '+key)
   return getComputedStyle(range.startContainer.parentElement,'::highlight('+name+')').color
 }
 const modes=['light','dark']
 const shades=modes.map(mode=>{
 wrap.style.colorScheme=mode
 sheet.disabled=true;const original=colors();sheet.disabled=false
 const [heading,chat]=colors()
 const linkColors=links.map((n,i)=>highlightColor(n,cases[i][2],n.textContent))
 const same=chat===original[1] && getComputedStyle(sample.querySelector('.file-editor-heading')).color===heading
 const body=getComputedStyle(sample).color
 const list=[...wrap.querySelectorAll('li,.cm-line:has(> .cm-markdown-list-marker)')].map(n=>getComputedStyle(n))
 const header=sample.querySelector('.cm-markdown-table-cell')
 const paper=getComputedStyle(sample.closest('.cm-editor')).backgroundColor
 const strike=getComputedStyle(prose.lastElementChild).color
 const quoteRows=[...sample.querySelectorAll('.cm-markdown-blockquote')].slice(0,3)
 const quotes=[...quoteRows,...wrap.querySelectorAll('blockquote')].every(row=>{
   const c=getComputedStyle(row)
   return c.backgroundColor===token('quote-bg') && c.paddingLeft===setting('quote-pad-x') && c.boxShadow==='none' &&
     c.borderLeftWidth==='0px' && getComputedStyle(row.firstElementChild||row).color===token('quote')
 })&&quoteRows.every((row,i)=>{
   const c=getComputedStyle(row)
   return c.paddingTop===(i===0?setting('quote-pad-y'):'0px') && c.paddingBottom===(i===2?setting('quote-pad-y'):'0px')
 })
 const alertStyles=alerts.every(({kind,marker,message})=>{
   const a=getComputedStyle(marker),b=getComputedStyle(message),icon=getComputedStyle(message,'::before')
   return a.backgroundColor===token(kind+'-bg') && a.backgroundColor===b.backgroundColor &&
     a.borderTopLeftRadius===setting('quote-radius') && b.borderBottomLeftRadius===setting('quote-radius') &&
     b.borderLeftWidth==='0px' && b.paddingLeft===quoteIndent && b.paddingBottom===setting('quote-pad-y') &&
     getComputedStyle(marker.firstChild).visibility==='hidden' && icon.maskImage.startsWith('url(') &&
     icon.backgroundColor===token(kind+'-icon') && icon.content!=='none'
 })
 const inline=[...wrap.querySelectorAll('.inline-test code,.cm-line:not(.cm-markdown-code-line) .ͼtestInline')].every(n=>{
   const c=getComputedStyle(n)
   return c.fontWeight===setting('inline-weight') && c.color===token('inline') && c.boxShadow!=='none' &&
     c.backgroundColor===token('inline-bg')&&c.paddingLeft===setting('inline-padding')&&c.paddingRight===setting('inline-padding')&&c.boxDecorationBreak==='clone'
 })&&getComputedStyle(blockToken).paddingLeft==='0px'&&getComputedStyle(wrap.querySelector('pre code')).backgroundColor!==token('inline-bg')
 const fills=q=>Array.from(diagramTest.querySelectorAll(q),x=>getComputedStyle(x).fill)
 const nodes=fills('.node rect'),pie=fills('.pieCircle'),legend=fills('.legend rect')
 const diagrams=nodes[0]===token('diagram-blue-wash') && nodes[1]===token('diagram-gold-wash') &&
   nodes[2]==='rgb(18, 52, 86)' && pie[0]!==pie[1] && pie.every((c,i)=>c===legend[i])
 const math=[...diagramTest.querySelectorAll('.katex')].every((el,i)=>{
   const c=getComputedStyle(el)
   return c.fontSize===setting(i?'math-display':'math-inline')&&c.fontWeight===setting('math-weight')&&Math.abs(parseFloat(getComputedStyle(el.firstChild).webkitTextStrokeWidth)-parseFloat(c.fontSize)*amount('math-stroke'))<0.01
 })
 const valid=gutters && math && diagrams && inline && quotes && alertStyles && list.length===4 && list.every(c=>c.color===token('list')&&c.fontWeight===setting('list-weight')) &&
   paper===token('paper') && getComputedStyle(wrap.firstElementChild).backgroundColor===paper &&
   strike===token('strike') && strike!==body && getComputedStyle(header).fontWeight===setting('strong-weight') &&
   heading===token('heading') && body===token('body') &&
   getComputedStyle(header).backgroundColor===token('table-head') &&
   getComputedStyle(header).color===token('table-title') &&
   linkColors.every((c,i)=>c===token(cases[i][2]))
 return {mode,gutters,diagrams,math,inline,quotes,alertStyles,heading,body,list:list[0].color,listWeight:list[0].fontWeight,paper,strike,link:linkColors[0],same,valid}
 })
 const bg=s=>getComputedStyle(wrap.querySelector(s)).backgroundColor
 const syntax=['call','string','var'].every(k=>CSS.highlights.get('reader-'+k)?.size)
 // Recycle rows and shift every sibling index before each paint.
 const gap=document.createElement('div')
 const smallHeading=sample.querySelectorAll('.file-editor-heading')[5]
 const codeLine=sample.querySelector('.cm-markdown-code-line-first + div')
 const painted=(kind,node)=>[...CSS.highlights.get('reader-'+kind)??[]].some(r=>node.contains(r.startContainer))
 const lines=['|ID|说明|状态|','|---|---|---|','|01|'+table.lastChild.children[1].textContent+'|完成|','|02|短|完成|']
 const doc={length:400,lines:lines.length,lineAt:pos=>({number:pos+1}),line:i=>({text:lines[i-1]})}
 let previous,tracks
 for(let pass=0;pass<8;pass++){
   const tail=pass%2===1
   if(tail)sample.prepend(gap)
   else gap.remove()
   const fragment=table.cloneNode(true)
   fragment.cmTile={posAtStart:tail?3:0,root:{view:{state:{doc}}}}
   if(tail){
     fragment.firstChild.remove()
     fragment.firstChild.children[1].textContent='短'
   }
   if(previous)previous.replaceWith(fragment)
   else sample.append(fragment)
   previous=fragment
   const next=links[0].cloneNode(true)
   next.cmTile=links[0].cmTile
   links[0].replaceWith(next)
   links[0]=next
   codeLine.firstChild.replaceWith(codeLine.firstChild.cloneNode())
   await settled('滚动第 '+pass+' 轮')
   const grid=getComputedStyle(fragment).gridTemplateColumns
   tracks??=grid
   const problems=[
     ['长表格',grid===tracks&&parseFloat(grid.split(' ')[1])>2*parseFloat(grid)],
     ['表格',getComputedStyle(table).display==='grid'&&String(widths()[0])===String(top)],
     ['标题',getComputedStyle(smallHeading).fontSize===setting('h6')],
     ['引用',alerts.every(a=>getComputedStyle(a.marker).fontSize==='0px'&&getComputedStyle(a.message).backgroundColor===token(a.kind+'-bg'))],
     ['链接',painted('link',next)],
     ['代码',painted('call',codeLine)&&painted('string',codeLine)],
     ['对话',chatIsolated()],
   ].filter(([,ok])=>!ok)
   if(problems.length)throw Error('滚动第 '+pass+' 轮样式变化 '+problems.map(([name])=>name))
 }
 previous.remove()
 gap.remove()
 // The beginning of a block may have been unmounted several pages ago.
 const mount=(row,lines,index)=>{
   const source=lines.join('\\n')
   const starts=lines.map((_,i)=>i?lines.slice(0,i).join('\\n').length+1:0)
   const line=i=>({number:i,from:starts[i-1],text:lines[i-1]})
   const doc={lines:lines.length,length:source.length,line,lineAt:()=>line(index+1),
     sliceString:(a,b)=>source.slice(a,b)}
   row.cmTile={posAtStart:starts[index],root:{view:{state:{doc}}}}
 }
 const excerpt=codeLine.cloneNode(false)
 excerpt.textContent='second line */ const n = 42'
 mount(excerpt,['~~~js','/* first line',excerpt.textContent,'~~~'],2)
 const message=alerts[0].message.cloneNode(false)
 message.textContent='中间一行'
 mount(message,['> [!TIP]','> 开始','> 中间一行','> 结束'],2)
 sample.append(gap,excerpt,message)
 await settled('长代码和引用')
 if(!painted('comment',excerpt)||!painted('number',excerpt))throw Error('长代码块首行移出视口后丢失高亮')
 const middle=getComputedStyle(message)
 if(middle.backgroundColor!==token('tip-bg')||middle.paddingTop!=='0px'||middle.paddingBottom!=='0px'||middle.paddingLeft!==quoteIndent)throw Error('长引用被截断后底色或留白变化')
 excerpt.remove()
 message.remove()
 gap.remove()
 // A viewport containing only prose must keep the same vertical rhythm.
 const rhythm=()=>[getComputedStyle(sample).fontSize,getComputedStyle(sample).lineHeight,prose.offsetHeight].join('/')
 const baseline=rhythm()
 const rows=[...sample.children]
 sample.replaceChildren(prose)
 await settled('纯正文视口')
 if(rhythm()!==baseline)throw Error('滚动时正文字号或行高变化')
 sample.replaceChildren(...rows)
 await settled('恢复可见行')
 // Measure the line-to-line distance, including the separator represented
 // by a real CodeMirror blank row, and the other preview's adjacent p tags.
 const makeLine=text=>{
   const line=document.createElement('div')
   line.className='cm-line'
   if(text)line.textContent=text
   else line.append(document.createElement('br'))
   return line
 }
 const [a,b,blank,c,sectionGap]=['段内第一行','段内第二行','','下一段',''].map(makeLine)
 const afterGap=first.cloneNode(true)
 sample.append(a,b,blank,c,sectionGap,afterGap)
 const p=legacy.cloneNode(false),q=legacy.cloneNode(false)
 p.textContent='第一段'
 q.textContent='第二段'
 legacy.parentElement.append(p,q)
 const codeHeader=sample.querySelector('.cm-markdown-code-line-first').cloneNode(false)
 codeHeader.dataset.language='typescript'
 const example=codeLine.cloneNode(false)
 example.innerHTML='type Report = { tide: number }; const data = { tide: 1.5, id: <span><span>"north"</span></span> }; function check() { return /ab/.test("xy") } // comment'
 const codeEnd=sample.querySelector('.cm-markdown-code-line-last').cloneNode(false)
 sample.append(codeHeader,example,codeEnd)
 await settled('段落与语法颜色')
 const box=el=>el.getBoundingClientRect()
 const lineStep=box(b).top-box(a).top
 const paragraphStep=box(c).top-box(b).top
 const near=(x,y)=>Math.abs(x-y)<0.1
 if(!near(lineStep,parseFloat(getComputedStyle(sample).lineHeight))||
    !near(paragraphStep-lineStep,amount('paragraph-gap'))||!near(box(q).top-box(p).bottom,amount('paragraph-gap'))||
    !near(box(sectionGap).height,lineStep))throw Error('段落间距或普通行距检查失败 '+[lineStep,paragraphStep,box(q).top-box(p).bottom,box(sectionGap).height])
 const swatches={key:'const',type:'Report',property:'tide',number:'1.5',string:'"north"',call:'check',regexp:'/ab/',comment:'// comment',var:'$HOME'}
 // Even a range registered under a Reader name must not style chat text.
 const names=[...new Set([...Object.keys(swatches),...cases.map(item=>item[2])])]
 const chatToken=chatStrong.firstElementChild
 const chatColors=()=>names.map(key=>getComputedStyle(chatToken,'::highlight(reader-'+key+')').color)
 const probe=new Range()
 probe.selectNodeContents(chatToken.firstChild)
 const groups=names.map(key=>{
   const group=CSS.highlights.get('reader-'+key)
   if(!group||[...group].some(r=>!sample.contains(r.startContainer)))throw Error('高亮范围缺失或超出预览 '+key)
   return group
 })
 try{
   for(const group of groups)group.add(probe)
   for(const mode of modes){
     wrap.style.colorScheme=mode
     sheet.disabled=true
     const unstyled=chatColors()
     sheet.disabled=false
     chatColors().forEach((color,i)=>{
       if(color!==unstyled[i])throw Error('阅读高亮影响聊天区 '+mode+' '+names[i])
     })
     const codeColors=Object.entries(swatches).map(([key,word])=>{
       const color=highlightColor(key==='var'?codeLine:example,key,word)
       if(color!==token(key==='var'?'variable':key))throw Error('语法颜色检查失败 '+mode+' '+key)
       return color
     })
     if(new Set(codeColors).size!==codeColors.length)throw Error('代码颜色重复 '+mode)
   }
 }finally{
   sheet.disabled=false
   for(const group of groups)group.delete(probe)
 }
 for(const el of [a,b,blank,c,sectionGap,afterGap,p,q,codeHeader,example,codeEnd])el.remove()
 await settled('移除测试段落')
 const marks=[...wrap.querySelectorAll('.file-editor-heading')].map(el=>{
   const c=getComputedStyle(el)
   return c.backgroundImage.includes('gradient')?parseFloat(c.backgroundSize):0
 })
 const headings=[...wrap.querySelectorAll('.file-editor-heading')].map(n=>{
   const c=getComputedStyle(n),r=getComputedStyle(n.parentElement)
   return [c.fontSize,c.fontWeight,r.paddingTop,r.paddingBottom].map(parseFloat)
 })
 if(marks.some((m,i)=>m!==amount('mark'+(i+1))))throw Error('标题荧光笔检查失败')
 if(headings.length!==6||headings.some(([s,w,t,b],i)=>{
   const [top,bottom]=setting('pad'+(i+1)).split(' ').map(parseFloat)
   return s!==amount('h'+(i+1))||w!==amount('heading-weight')||t!==top||b!==bottom
 }))throw Error('标题排版检查失败')
 const font=s=>s.replaceAll('"','').replaceAll(' ','')
 if(read()[0][0]!==setting('body-size')||font(getComputedStyle(sample).fontFamily)!==font(setting('body-font'))||
    font(getComputedStyle(smallHeading).fontFamily)!==font(setting('heading-font'))||
    getComputedStyle(codeLine).fontSize!==setting('code-size')||
    getComputedStyle(table).borderTopLeftRadius!==setting('table-radius'))throw Error('主题字体、字号或圆角不匹配')
 const motif=setting('motif')
 if(motif&&motif!=='plain'){
   const rows=[...sample.querySelectorAll('.file-editor-heading')].map(el=>el.parentElement)
   const icon=getComputedStyle(rows[0],'::after')
   if(!icon.maskImage.startsWith('url(')||icon.content==='none'||rows.some(row=>getComputedStyle(row).borderLeftWidth!=='0px'))
     throw Error('标题装饰检查失败 '+motif)
   if(['seal','orbit','snow'].includes(motif)&&
     (getComputedStyle(rows[1]).getPropertyValue('--reader-chapter').trim()!=='2'||
      getComputedStyle(rows[2]).getPropertyValue('--reader-sub').trim()!=='1'))
     throw Error('章节编号与文档不一致')
 }
 const report={before:withoutTheme(read),after:read(),shades,emphasis,syntax,codeColors:Object.keys(swatches).length,lineStep,paragraphStep,autoTable,scrollTable,marks,headings,code:bg('.cm-markdown-code-line-first + div')===token('code-bg')}

 // Exercise chat updates both alongside the editor and with all files closed.
 const updateChat=async roots=>{
   const before=window.__readerStats().renders
   const messages=document.createElement('div')
   messages.className='text-size-chat'
   messages.innerHTML='<p>消息</p>'.repeat(128)
   wrap.append(messages)
   await settled('插入聊天记录',roots)
   for(const item of messages.children){
     item.firstChild.data+='更新'
     item.className='streaming'
   }
   await settled('流式更新',roots)
   messages.remove()
   const after=await settled('移除聊天记录',roots)
   if(after.renders!==before)throw Error('聊天内容变化触发了预览排版')
   if(sheet.disabled!==(roots===0))throw Error('聊天内容变化干扰了阅读主题开关')
 }
 const idle=async stage=>{
   const state=await settled(stage,0)
   if(!sheet.disabled)throw Error(stage+' 后未停用阅读主题')
   if(state.layouts||[...CSS.highlights.keys()].some(key=>key.startsWith('reader-')))
     throw Error(stage+' 后仍有局部样式或高亮')
 }
 const legacyPanel=wrap.firstElementChild
 const surface=sample.closest('[data-editor-search-surface]')
 legacyPanel.remove()
 await settled('关闭旧版预览')
 await updateChat(1)

 // Separate editors share one CSS highlight registry.
 const second=surface.cloneNode(false)
 second.innerHTML='<div class="cm-editor"><div class="cm-scroller"><div class="cm-content" data-language="markdown"></div></div></div>'
 const other=second.querySelector('.cm-content')
 for(const node of [codeLine.previousElementSibling,codeLine,codeLine.nextElementSibling,table])other.append(node.cloneNode(true))
 const calls=CSS.highlights.get('reader-call').size
 wrap.append(second)
 const both=await settled('第二个编辑器',2)
 if(both.layouts!==2||!painted('call',codeLine)||!painted('call',other))throw Error('多编辑器高亮或排版遗漏')
 second.remove()
 const one=await settled('移除第二个编辑器')
 if(one.layouts!==1||!painted('call',codeLine)||CSS.highlights.get('reader-call').size!==calls)
   throw Error('关闭单个编辑器后高亮或样式未正确更新')

 // Move the original scroller without changing the identity of its content.
 const oldHost=scroller.parentElement
 const newHost=oldHost.cloneNode(false)
 oldHost.replaceWith(newHost)
 newHost.append(scroller)
 const moved=await settled('更换编辑器外壳')
 const layout=newHost.querySelector(':scope > style')
 if(moved.layouts!==1||!layout||oldHost.querySelector(':scope > style'))
   throw Error('局部样式未随编辑器迁移')
 layout.remove()
 await settled('恢复丢失的局部样式')
 if(!newHost.querySelector(':scope > style'))throw Error('布局样式丢失后未恢复')

 // The same editor can switch languages without replacing any child nodes.
 sample.dataset.language='text'
 await idle('切换至纯文本')
 sample.dataset.language='markdown'
 await settled('恢复 Markdown')
 if(sheet.disabled||!painted('call',codeLine))throw Error('切回 Markdown 后主题或高亮未恢复')
 surface.remove()
 await idle('关闭文件')
 await updateChat(0)
 wrap.prepend(legacyPanel)
 await settled('仅有旧版预览',0)
 if(sheet.disabled||getComputedStyle(legacy.parentElement).getPropertyValue('--reader-version').trim()!=='1')
   throw Error('旧版预览未恢复主题')
 legacyPanel.remove()
 await idle('关闭旧版预览')
 wrap.append(surface)
 const remounted=await settled('重新挂载文件')
 if(sheet.disabled||remounted.layouts!==1||!painted('call',codeLine)||!painted('link',links[0]))
   throw Error('文件重新挂载时缺少主题、排版或高亮')
 surface.remove()
 await idle('最后一个文件卸载')
 for(let i=0;i<20;i++){
   wrap.append(surface)
   const mounted=await settled('重复打开文件')
   if(mounted.layouts!==1||sheet.disabled||!painted('call',codeLine))throw Error('重复挂载失败')
   surface.remove()
   await idle('重复卸载文件')
 }
 return report
 }finally{wrap.remove()}
 })()`)
 console.log(result)
 if(!result.autoTable||!result.scrollTable)throw Error('表格自适应检查失败')
 if(!result.emphasis)throw Error('正文字重、强调、删除线或聊天隔离检查失败')
 if(!result.syntax||!result.code)throw Error('代码检查失败')
 if(result.shades.some(({same,valid})=>!same||!valid))throw Error('预览配色或聊天隔离检查失败')
 if(String(result.after[1])!==String(result.before[1]))throw Error('样式检查失败')
 if(args[2]==='--perf'){
   const {testSwitches}=await import('./reader-perf.mjs')
   await testSwitches(expression=>evaluate(sid,expression),library,readLocal('./highlight.js'))
 }
 }
 console.log('测试通过')
 }catch(e){console.error(e.message);process.exitCode=1}
 finally{stop()}
}else{
 let ready=false
 for(;;){
 try{if(await apply())ready=true}catch(e){console.error(e.message)}
 await sleep(ready?1600:500)
 }
}
