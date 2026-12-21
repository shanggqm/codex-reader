import {readFileSync} from 'node:fs'

const rules=readFileSync(new URL('./antigravity.css',import.meta.url),'utf8')
const scope='[data-testid="commentable-content"] > .md-divider-spacing:not([contenteditable]:not([contenteditable="false"]), [contenteditable]:not([contenteditable="false"]) *, [data-testid="agent-input-box"] *, [role="log"] *)'

// The app serves its UI from an ephemeral local origin. Keep the origin check
// while allowing routed pages and child windows used by the same client.
export function mainPage(target){
  if(target.type!=='page')return false
  try{
    const url=new URL(target.url)
    return url.protocol==='http:'&&url.hostname==='127.0.0.1'&&!!url.port&&
      !url.username&&!url.password
  }catch{return false}
}

export function previewCSS(style){
  // Share only the compiled theme variables. CodeMirror selectors and scripts
  // are specific to Codex and must never run in Antigravity.
  const vars=style.match(/\n:root \{\n((?:  --cr-[a-z0-9-]+: [^;{}\n]+;\n)+)\}/)?.[1]
  if(!vars||!vars.includes('--cr-paper:'))throw Error('阅读主题变量不完整，请重新应用主题')
  return scope+' {\n'+vars+rules+'\n}'
}

function applySheet(origin,css){
  if(location.origin!==origin||window!==window.top||!document.head)return false
  // The Markdown pane is mounted lazily. The scoped rules stay inert until it
  // appears, so the stylesheet can survive route changes and window reuse.
  const id='local-antigravity-reader'
  const existing=document.getElementById(id)
  if(existing&&existing.tagName!=='STYLE')return false
  if(css===null)return !!existing?.sheet
  const sheet=existing||document.createElement('style')
  sheet.id=id
  sheet.textContent=css
  if(!existing)document.head.append(sheet)
  return !!sheet.sheet?.cssRules.length
}

export async function applyPreview(evaluate,sid,target,style,entry,test){
  const origin=new URL(target.url).origin
  const apply=css=>evaluate(sid,'('+applySheet.toString()+')('+JSON.stringify(origin)+','+JSON.stringify(css)+')')
  if(entry.css===style&&await apply(null))return false
  if(!await apply(previewCSS(style)))return false
  entry.css=style
  return true
}

// This fixture is only mounted by cmr test in a disposable profile.
export function checkPreview(){
  const fixture=document.createElement('div')
  fixture.style.cssText='position:fixed;left:-2000px;top:0;width:420px'
  fixture.innerHTML=`<section data-testid="commentable-content">
    <article class="md-divider-spacing"><h1>阅读测试</h1><p>正文 <a href="#reader">链接</a></p>
    <table class="md-table-el"><tbody><tr><td>表格</td></tr></tbody></table>
    <pre><button>Copy code</button><span class="code-block">test</span></pre></article>
    <article class="md-divider-spacing" contenteditable="true">编辑</article></section>
    <aside class="md-divider-spacing"><h1>聊天</h1></aside>`
  document.body.append(fixture)
  try{
    const sheet=document.getElementById('local-antigravity-reader').sheet
    const root=fixture.querySelector('article')
    const prop=(el,name)=>getComputedStyle(el).getPropertyValue(name).trim()
    const h=root.querySelector('h1')
    if(!prop(root,'--cr-h1')||prop(h,'font-size')!==prop(root,'--cr-h1'))throw Error('标题未应用')
    if(prop(fixture.querySelector('aside'),'--cr-h1')||prop(fixture.querySelector('[contenteditable]'),'--cr-h1'))throw Error('预览样式越界')
    let count=0
    const button=root.querySelector('button')
    button.onclick=()=>count++
    const range=document.createRange()
    range.selectNodeContents(h)
    const selection=getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
    sheet.disabled=true
    sheet.disabled=false
    button.click()
    if(count!==1||selection.toString()!=='阅读测试')throw Error('预览交互异常')
    root.remove()
    fixture.firstElementChild.append(root)
    if(!prop(root,'--cr-h1'))throw Error('文件重新挂载失败')
  }finally{fixture.remove()}
}
