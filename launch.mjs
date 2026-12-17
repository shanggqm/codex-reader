import fs from 'node:fs'
import {spawn} from 'node:child_process'
import {tmpdir,homedir} from 'node:os'
import {setTimeout as sleep} from 'node:timers/promises'
import {findApp,appRunning} from './app.mjs'
const {exe}=findApp()
const test=process.argv[2]==='--test'
// Test a theme in a temporary profile without replacing the active reader.css.
const testCss=test&&process.argv[3]?(await import('./theme.mjs')).compile(process.argv[3]):null
const dir=test?fs.mkdtempSync(tmpdir()+'/reader-'):null
const css=new URL('./reader.css',import.meta.url)
fs.accessSync(css)
const readLocal=path=>fs.readFileSync(new URL(path,import.meta.url),'utf8')
const library=readLocal('./node_modules/@highlightjs/cdn-assets/highlight.min.js')
if(!test&&appRunning(exe)){
 console.error('Codex 正在运行，请先用 ⌘Q 完全退出，再启动阅读模式。');process.exit(1)
}
const env={...process.env}
for(const k of Object.keys(env))if(k.startsWith('CODEX_'))delete env[k]
if(test)env.CODEX_HOME=dir+'/home'
const app=spawn(exe,['--remote-debugging-pipe',...(test?['--user-data-dir='+dir+'/profile']:[])],{env,cwd:homedir(),stdio:['ignore','ignore','ignore','pipe','pipe']})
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
app.on('error',error=>{console.error('启动失败',error.message);process.exitCode=1})
app.on('exit',()=>{
 if(dir)fs.rmSync(dir,{recursive:true,force:true,maxRetries:3})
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
 const helper=readLocal('./highlight.js')
 const {targetInfos}=await call('Target.getTargets')
 for(const id of sessions.keys())if(!targetInfos.some(t=>t.targetId===id))sessions.delete(id)
 for(const t of targetInfos){
 if(t.type!=='page'||!/^app:\/\/-\/index\.html(?:[?#]|$)/.test(t.url))continue
 const id=t.targetId
 try{
 let entry=sessions.get(id)
 if(!entry){
 const {sessionId}=await call('Target.attachToTarget',{targetId:id,flatten:true})
 sessions.set(id,entry={sessionId})
 }
 const sid=entry.sessionId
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
 console.log('已加载 reader.css，修改并保存即可刷新。')
 return sid
 }catch(e){const prev=sessions.get(id);sessions.delete(id);if(prev)await call('Target.detachFromTarget',{sessionId:prev.sessionId}).catch(()=>{});throw e}
 }
}
if(test){
 try{
 let sid
 for(let i=0;i<30&&!sid;i++){await sleep(500);sid=await apply()}
 if(!sid)throw Error('未找到窗口')
 const result=await evaluate(sid,`(async()=>{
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
 chatStrong.textContent='聊天区'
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
 const links=cases.map(([label,text])=>{
   const row=document.createElement('div')
   row.className='cm-line'
   const span=document.createElement('span')
   span.className='test-token'
   span.textContent=label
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
   first.parentElement.append(row)
 }
 document.body.append(wrap)
 await new Promise(resolve=>setTimeout(resolve,300))
 try{
 const sheet=document.getElementById('local-codex-reader').sheet
 const read=()=>Array.from(wrap.querySelectorAll('p'),n=>[getComputedStyle(n).fontSize,getComputedStyle(n).lineHeight])
 const chatStyle=()=>['fontWeight','backgroundImage','textDecorationLine'].map(k=>getComputedStyle(chatStrong)[k]).join(';')
 sheet.disabled=true;const before=read(),chatBefore=chatStyle();sheet.disabled=false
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
 })&&prose.firstElementChild.getClientRects().length>1&&chatStyle()===chatBefore
 // Simulate replacing a visible row after scrolling; the old Range is no longer usable.
 const replacement=links[0].cloneNode(true)
 replacement.cmTile=links[0].cmTile
 links[0].replaceWith(replacement)
 links[0]=replacement
 await Promise.resolve()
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
 const shades=['light','dark'].map(mode=>{
 wrap.style.colorScheme=mode
 sheet.disabled=true;const original=colors();sheet.disabled=false
 const [heading,chat]=colors()
 const linkColors=links.map((n,i)=>{
   const key='reader-'+cases[i][2]
   const painted=[...CSS.highlights.get(key)??[]].some(r=>r.startContainer===n.firstChild && r.toString()===n.textContent)
   return painted && getComputedStyle(n,'::highlight('+key+')').color
 })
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
 // Recycle rows and shift every sibling index. Check the first microtask
 // after each edit, before a timer or another frame can hide a flash.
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
   await Promise.resolve()
   const grid=getComputedStyle(fragment).gridTemplateColumns
   tracks??=grid
   const problems=[
     ['长表格',grid===tracks&&parseFloat(grid.split(' ')[1])>2*parseFloat(grid)],
     ['表格',getComputedStyle(table).display==='grid'&&String(widths()[0])===String(top)],
     ['标题',getComputedStyle(smallHeading).fontSize===setting('h6')],
     ['引用',alerts.every(a=>getComputedStyle(a.marker).fontSize==='0px'&&getComputedStyle(a.message).backgroundColor===token(a.kind+'-bg'))],
     ['链接',painted('link',next)],
     ['代码',painted('call',codeLine)&&painted('string',codeLine)],
     ['对话',chatStyle()===chatBefore],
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
 await Promise.resolve()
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
 await Promise.resolve()
 if(rhythm()!==baseline)throw Error('滚动时正文字号或行高变化')
 sample.replaceChildren(...rows)
 await Promise.resolve()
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
 example.textContent='type Report = { tide: number }; const data = { tide: 1.5, id: "north" }; function check() { return /ab/.test("xy") } // comment'
 const codeEnd=sample.querySelector('.cm-markdown-code-line-last').cloneNode(false)
 sample.append(codeHeader,example,codeEnd)
 await Promise.resolve()
 const box=el=>el.getBoundingClientRect()
 const lineStep=box(b).top-box(a).top
 const paragraphStep=box(c).top-box(b).top
 const near=(x,y)=>Math.abs(x-y)<0.1
 if(!near(lineStep,parseFloat(getComputedStyle(sample).lineHeight))||
    !near(paragraphStep-lineStep,amount('paragraph-gap'))||!near(box(q).top-box(p).bottom,amount('paragraph-gap'))||
    !near(box(sectionGap).height,lineStep))throw Error('段落间距或普通行距检查失败 '+[lineStep,paragraphStep,box(q).top-box(p).bottom,box(sectionGap).height])
 const swatches={key:'const',type:'Report',property:'tide',number:'1.5',string:'"north"',call:'check',regexp:'/ab/',comment:'// comment',var:'$HOME'}
 const codeColors=Object.entries(swatches).map(([key,word])=>{
   const el=key==='var'?codeLine:example
   const ranges=CSS.highlights.get('reader-'+key)
   const color=getComputedStyle(el,'::highlight(reader-'+key+')').color
   if(![...ranges??[]].some(r=>el.contains(r.startContainer)&&r.toString()===word)||
      color!==token(key==='var'?'variable':key))throw Error('语法颜色检查失败 '+key)
   return color
 })
 if(new Set(codeColors).size!==codeColors.length)throw Error('代码颜色重复')
 for(const el of [a,b,blank,c,sectionGap,afterGap,p,q,codeHeader,example,codeEnd])el.remove()
 await Promise.resolve()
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
 return {before,after:read(),shades,emphasis,syntax,codeColors:codeColors.length,lineStep,paragraphStep,autoTable,scrollTable,marks,headings,code:bg('.cm-markdown-code-line-first + div')===token('code-bg')}
 }finally{wrap.remove()}
 })()`)
 console.log(result)
 if(!result.autoTable||!result.scrollTable)throw Error('表格自适应检查失败')
 if(!result.emphasis)throw Error('正文字重、强调、删除线或聊天隔离检查失败')
 if(!result.syntax||!result.code)throw Error('代码检查失败')
 if(result.shades.some(({same,valid})=>!same||!valid))throw Error('预览配色或聊天隔离检查失败')
 if(String(result.after[1])!==String(result.before[1]))throw Error('样式检查失败')
 console.log('测试通过')
 }catch(e){console.error(e.message);process.exitCode=1}
 finally{app.kill()}
}else{
 let ready=false
 for(;;){
 try{if(await apply())ready=true}catch(e){console.error(e.message)}
 await sleep(ready?1600:500)
 }
}
