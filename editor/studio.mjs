import {api,browserOnly} from './backend.mjs'
import {icon,escapeHTML as esc} from './icons.mjs'
import {controls} from './controls.mjs'
import {colorPlans} from './colors.mjs'
import {samples} from './samples.mjs'
import {styles} from './engine.mjs'
import {renderMarkdown} from './markdown.mjs'
import {resolveValues} from '../theme-values.mjs'
import {paletteLabels,schema,protectedThemes as builtin} from '../design-tokens.mjs'

const $=s=>document.querySelector(s)
const $$=s=>document.querySelectorAll(s)
const paper=$('#paper'),editor=$('#markdown'),article=$('article'),dialog=$('#dialog')
const state={mode:'light',tab:'palette'}
const past=[],future=[]
let catalog,base,original,merged,toastTimer,cacheTimer,sessionKey,gallery
const sidebar=controls($('#controls'),state,{commit,notify,swatchDialog,schemes,locate,setMode})
const docs=new Map(Object.entries(samples))
let filename=docs.keys().next().value,editing=false,previewY=0,editY=0

function notify(message){
  const el=$('#toast')
  el.textContent=message
  el.hidden=false
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>el.hidden=true,3200)
}
function modal(title,content){
  dialog.innerHTML=`<div class="row modal-top"><h2 id="dialog-title">${esc(title)}</h2>
    <button id="close" title="关闭" aria-label="关闭">${icon('close')}</button></div>
    ${content}<div class="error" role="alert"></div>`
  $('#close').onclick=()=>dialog.close()
  if(!dialog.open)dialog.showModal()
}
function error(e){
  if(dialog.open)$('#dialog .error').textContent=e.message
  else modal('操作未完成','<p class="error">'+esc(e.message)+'</p>')
}
function download(name,source,type){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([source],{type}))
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
// Session drafts are scoped to this tab and this editor instance. Only themes go to the compiler.
function persist(){
  clearTimeout(cacheTimer)
  if(!state.theme)return
  try{
    sessionStorage.setItem(sessionKey,JSON.stringify({...snapshot(),mode:state.mode,docs:[...docs],filename,editing}))
  }catch{notify('当前文稿过大或浏览器存储不可用，刷新前请保存')}
}
function schedule(){
  clearTimeout(cacheTimer)
  cacheTimer=setTimeout(persist,250)
}
window.addEventListener('pagehide',persist)
const snapshot=()=>({theme:state.theme,base,original})
function restore(next){
  base=next.base
  original=next.original
  state.theme=next.theme
  state.values=resolveValues(state.theme)
  merged=null
  apply()
  sidebar.draw()
}
function commit(change,merge){
  const next=structuredClone(state.theme)
  change(next)
  let values
  try{values=resolveValues(next)}catch(e){
    if(dialog.open)error(e)
    else notify(e.message)
    return false
  }
  if(!merge||merged!==merge||future.length){
    past.push(snapshot())
    if(past.length>100)past.shift()
  }else if(JSON.stringify(next)===JSON.stringify(past.at(-1)?.theme)){
    past.pop()
    merge=null
  }
  merged=merge
  future.length=0
  state.theme=next
  state.values=values
  apply()
  return true
}
function travel(from,to){
  if(!from.length)return
  to.push(snapshot())
  restore(from.pop())
}
function loadTheme(theme,saved){
  past.push(snapshot())
  future.length=0
  restore({theme,base:theme,original:saved})
  selectTab('palette')
  dialog.close()
}
function apply(){
  const {theme,mode,values}=state
  const props=paper.style
  props.colorScheme=mode
  for(const [k,v] of Object.entries(values[mode]))props.setProperty('--cr-'+k,v)
  $('#undo').disabled=!past.length
  $('#redo').disabled=!future.length
  const changed=JSON.stringify(theme)!==JSON.stringify(base)
  $('#reset').disabled=!changed
  const card=$('#theme')
  card.dataset.style=theme.id==='spring-breeze'?'spring':'mist'
  const family=styles.find(s=>s.id===theme.id.split('-')[0])?.family
  if(family)card.dataset.art=family
  else delete card.dataset.art
  if(card.dataset.name!==theme.zh+'|'+theme.en){
    card.dataset.name=theme.zh+'|'+theme.en
    card.innerHTML=`<span><b>${esc(theme.zh)}</b><em>${esc(theme.en)}</em></span><i>${icon('down')}</i>`
  }
  card.dataset.changed=changed||!original
  card.title='更换主题 · '+theme.zh+(changed?'（已修改）':'')
  schedule()
}
function selectTab(tab){
  for(const b of $$('[data-tab]'))b.setAttribute('aria-pressed',b.dataset.tab===tab)
  sidebar.tab(tab)
}
function setMode(mode){
  state.mode=mode
  for(const b of $$('#mode button'))b.setAttribute('aria-pressed',b.id===mode)
  merged=null
  apply()
  sidebar.draw()
}
function uniqueId(name){
  const taken=id=>builtin.includes(id)||catalog.themes.some(t=>t.id===id)
  const root=name.slice(0,56).replace(/-+$/,'')
  let id=root
  for(let i=2;taken(id);i++)id=root+'-'+i
  return id
}
function themeMenu(){
  const list=catalog.themes
  modal('选择主题',`<div class="theme-list">${list.map((t,i)=>`
    <button data-index="${i}" aria-pressed="${state.theme.id===t.id}">
      <span class="name">${esc(t.zh)}<small>${esc(t.en)}</small></span>
      <span class="dots">${Object.values(t.palette).slice(0,8).map(s=>`<i class="dot" style="--color:${s[state.mode]}"></i>`).join('')}</span>
      ${state.theme.id===t.id?icon('check'):''}</button>`).join('')}</div>
    <div class="dialog-actions">
      <button id="bring">${icon('upload')}导入 JSON</button>
      <button id="new-theme" class="primary">${icon('plus')}新建主题</button>
    </div>`)
  for(const b of $$('#dialog [data-index]'))b.onclick=()=>{
    const theme=list[b.dataset.index]
    loadTheme(theme,theme)
  }
  $('#bring').onclick=()=>$('#json-input').click()
  $('#new-theme').onclick=()=>{
    const palette=Object.fromEntries(Object.keys(paletteLabels).map(k=>[k,state.theme.palette[k]]))
    loadTheme({$schema:'../theme.schema.json',version:1,id:uniqueId('my-theme'),zh:'未命名主题',en:'My Theme',description:'使用自定义色板的阅读主题。',palette})
  }
}
function schemes(color){
  const seed=color[state.mode],plans=colorPlans(seed)
  modal('生成配色',`<p class="hint">以「${esc(color.name)}」${seed.toUpperCase()} 为起点，生成浅色和深色两套基础色。保留自定义颜色和组件设置。</p>
    <div class="plans">${plans.map(({name,palette},i)=>`
      <button data-plan="${i}" aria-pressed="${i===0}">
        <span class="row">${name}${icon('check')}</span>
        <span class="pair">${['light','dark'].map(m=>`
          <span style="background:${palette.paper[m]};color:${palette.ink[m]}">
            <b style="color:${palette.title[m]}">山有清音</b>
            <span style="color:${palette.accent[m]}">春山</span>淡如烟
          </span>`).join('')}</span>
        <span class="plan-strip">${Object.values(palette).map(s=>`<i style="background:${s[state.mode]}"></i>`).join('')}</span>
      </button>`).join('')}</div>
    <div class="dialog-actions"><button id="use-plan" class="primary">使用这组配色</button></div>`)
  for(const b of $$('[data-plan]'))b.onclick=()=>{
    for(const el of $$('[data-plan]'))el.setAttribute('aria-pressed',b===el)
  }
  $('#use-plan').onclick=()=>{
    const {palette}=plans[$('[data-plan][aria-pressed=true]').dataset.plan]
    commit(t=>{
      for(const [k,colors] of Object.entries(palette))Object.assign(t.palette[k],colors)
    })
    sidebar.draw()
    dialog.close()
  }
}
function swatchDialog(key,done){
  const swatch=key?state.theme.palette[key]:null
  modal(key?'编辑颜色':'添加颜色',`<form id="swatch-form">
    <label>色名<input required maxlength="20" name="name" value="${esc(swatch?.name??'')}" placeholder="例如，海棠红"></label>
    <label>变量名<input required maxlength="48" name="key" value="${key??''}" ${key?'readonly':''} placeholder="begonia"></label>
    <p class="hint">在「组件」的颜色设置里选择「引用」，即可让组件跟随这个颜色。</p>
    <div class="dialog-actions">
      ${key&&!Object.hasOwn(paletteLabels,key)?'<button class="danger" id="remove" type="button">删除颜色</button>':''}
      <button class="primary">完成</button>
    </div></form>`)
  if($('#remove'))$('#remove').onclick=()=>{
    if(commit(t=>delete t.palette[key])){dialog.close();done('accent')}
  }
  $('#swatch-form').onsubmit=e=>{
    e.preventDefault()
    const fields=new FormData(e.currentTarget)
    const k=fields.get('key').trim(),name=fields.get('name').trim()
    if(!name)return error(Error('请填写色名'))
    if(!new RegExp(schema.properties.id.pattern).test(k))return error(Error('变量名使用小写字母开头，允许数字和连字符'))
    if(!key&&Object.hasOwn(state.theme.palette,k))return error(Error('此变量名已存在'))
    if(commit(t=>{t.palette[k]={...(swatch??t.palette.accent),name}})){
      dialog.close()
      done(k)
    }
  }
}

function themeForm(exporting){
  const {theme}=state
  const copy=builtin.includes(theme.id)||(!original&&catalog.themes.some(t=>t.id===theme.id))
  const id=copy?uniqueId(theme.id+'-copy'):theme.id
  modal(exporting?'导出主题':'保存主题',`<form id="theme-form">
    <div class="pair">
      <label>中文名<input name="zh" maxlength="64" required value="${esc(copy?theme.zh.slice(0,60)+' 副本':theme.zh)}"></label>
      <label>英文名<input name="en" maxlength="64" required value="${esc(copy?theme.en.slice(0,58)+' Copy':theme.en)}"></label>
    </div>
    <label>主题 ID<input name="id" required maxlength="64" spellcheck="false" value="${id}"></label>
    <label>设计说明<textarea name="description" required maxlength="240" rows="2">${esc(theme.description)}</textarea></label>
    <p class="hint">${copy?'已为副本生成独立 ID，原主题会保留。':'使用新 ID 可另存一份。'}ID 以小写字母开头，可用数字和连字符。</p>
    ${browserOnly?'<p class="hint">'+(exporting?'要在桌面客户端使用，运行 cmr editor，导入此 JSON 并保存应用。':'主题保存在此浏览器。清除网站数据前，请先导出 JSON。')+'</p>':''}
    <div class="dialog-actions">
      ${exporting?'':'<label class="check"><input type="checkbox" name="apply">'+(browserOnly?'设为浏览器默认主题':'保存后应用到 Codex 和 Antigravity')+'</label>'}
      ${exporting?'<button name="copy" value="copy">'+icon('copy')+'复制 JSON</button>':''}
      <button class="primary">${exporting?icon('download')+'下载 JSON':icon('save')+'保存'}</button>
    </div></form>`)
  $('#theme-form').onsubmit=async e=>{
    e.preventDefault()
    const form=e.currentTarget,fields=new FormData(form)
    const next={...theme}
    for(const key of ['id','zh','en','description'])next[key]=fields.get(key).trim()
    if(!new RegExp(schema.properties.id.pattern).test(next.id))return error(Error('请检查主题 ID，使用小写英文、数字与单个连字符'))
    const apply=fields.has('apply')
    for(const b of form.querySelectorAll('button'))b.disabled=true
    try{
      if(exporting){
        await api('validate',{theme:next})
        const json=JSON.stringify(next,null,2)+'\n'
        if(e.submitter?.value==='copy'){
          await navigator.clipboard.writeText(json)
          notify('已复制主题 JSON')
        }else{
          download(next.id+'.json',json,'application/json')
          notify('已导出 '+next.id+'.json')
        }
      }else{
        await api('save',{theme:next,original:original?.id===next.id?original:undefined,apply})
        catalog.themes=catalog.themes.filter(t=>t.id!==next.id).concat(next)
        if(apply)catalog.current=next.id
        past.length=future.length=0
        restore({theme:next,base:next,original:next})
        if(browserOnly)notify(apply?'已保存并设为浏览器默认主题':'已保存到此浏览器 · '+next.zh)
        else notify((apply?'已保存并应用 · ':'已保存 · ')+'themes/'+next.id+'.json')
      }
      dialog.close()
    }catch(err){error(err)}
    finally{for(const b of form.querySelectorAll('button'))b.disabled=false}
  }
}

function docMenu(){
  modal('预览文稿',`<div class="doc-list">
    ${[...docs.keys()].map((name,i)=>`<button data-doc="${i}" aria-pressed="${name===filename}">${icon('file')}<span>${esc(name)}</span>${name===filename?icon('check'):''}</button>`).join('')}
    </div>
    <div class="dialog-actions">
      ${Object.hasOwn(samples,filename)&&docs.get(filename)!==samples[filename]?'<button id="revert-doc">恢复样稿</button>':''}
      <button id="open-doc">${icon('upload')}导入 Markdown</button>
      <button id="blank" class="primary">${icon('plus')}空白文稿</button>
    </div>`)
  for(const b of $$('#dialog [data-doc]'))b.onclick=()=>openDoc([...docs.keys()][b.dataset.doc])
  $('#open-doc').onclick=()=>$('#md-input').click()
  $('#blank').onclick=()=>addDoc('未命名.md','',true)
  if($('#revert-doc'))$('#revert-doc').onclick=()=>{
    const name=filename
    keepDoc(name,docs.get(name))
    docs.set(name,samples[name])
    openDoc(name)
    notify('已恢复样稿，修改内容已保留为副本')
  }
}
function keepDoc(name,text){
  let unique=name
  for(let i=2;docs.has(unique);i++)unique=name.replace(/(\.[^.]+)?$/,` (${i})$1`)
  docs.set(unique,text)
  return unique
}
function addDoc(name,text,edit=false){
  openDoc(keepDoc(name,text),edit)
}
function openDoc(name,edit=false){
  dialog.close()
  filename=name
  $('#filename').textContent=name
  editor.value=docs.get(name)
  previewY=editY=editor.scrollTop=paper.scrollTop=0
  setView(edit,true)
}
function setView(edit,force=false){
  if(edit)pick(false)
  if(edit===editing&&!force)return
  if(editing)editY=editor.scrollTop
  else previewY=paper.scrollTop
  editing=edit
  $('#edit').setAttribute('aria-pressed',edit)
  $('#read').setAttribute('aria-pressed',!edit)
  article.parentElement.hidden=edit
  editor.hidden=!edit
  $('#write-tools').hidden=!edit
  if(edit){
    updateCount()
    editor.focus()
    editor.scrollTop=editY
  }else{
    try{renderMarkdown(article,editor.value)}
    catch{article.textContent=editor.value;notify('部分 Markdown 无法解析，已显示原文')}
    paper.scrollTop=previewY
  }
  schedule()
}
function updateCount(){
  $('#count').textContent=editor.value.length.toLocaleString()+' 字符'
}
async function importDoc(file){
  if(!/\.(md|markdown|txt)$/i.test(file.name))return notify('请选择 .md、.markdown 或 .txt 文件')
  try{addDoc(file.name,await file.text(),editing)}catch(e){error(e)}
}
function locate(group,heading){
  setView(false)
  const selectors={text:'p',typography:'p',headings:'h'+heading,links:'a',emphasis:'strong',quote:'blockquote:not(.markdown-alert)',
    alerts:'.markdown-alert',inline:':not(pre) > code',table:'table',code:'.md-code',syntax:'.md-code',math:'.inlineMath,.displayMath',diagram:'.mermaid'}
  const target=article.querySelector(selectors[group])
  if(!target)return notify('文稿中没有这一类内容，可切换样稿查看')
  mobile(false)
  target.scrollIntoView({block:'center',behavior:'smooth'})
  target.animate([{outline:'2px solid var(--cr-link)',outlineOffset:'5px'},{outline:'2px solid transparent',outlineOffset:'8px'}],1500)
}
// Use the same group and heading controls in both directions.
const inspectTargets=[
  ['.mermaid','diagram'],['.inlineMath,.displayMath','math'],
  ['.md-code [class*="hljs-"]','syntax'],['.md-code','code'],['code','inline'],
  ['a','links'],['strong,del,em','emphasis'],['.markdown-alert','alerts'],
  ['table','table'],['blockquote','quote'],['h1,h2,h3,h4,h5,h6','headings'],
  ['li,hr','text'],['p','typography']
]
let picking=false,highlight
function pick(active){
  picking=active
  highlight?.classList.remove('inspect-target')
  highlight=null
  article.classList.toggle('picking',active)
  $('#pick-element').setAttribute('aria-pressed',active)
  if(active){
    setView(false)
    notify('点击预览中的文字或组件，直接调整样式')
  }
}
function point(element){
  highlight?.classList.remove('inspect-target')
  for(const [selector,group] of inspectTargets){
    const target=element.closest(selector)
    if(!target||!article.contains(target))continue
    highlight=target
    highlight.classList.add('inspect-target')
    return {group,level:group==='headings'?Number(target.tagName[1]):null}
  }
}
function expand(active){
  document.body.classList.toggle('focus',active)
  $('#expand').setAttribute('aria-pressed',active)
  $('#expand').innerHTML=icon(active?'shrink':'expand')
  $('#expand').title=active?'退出专注模式 (Esc)':'专注模式'
}
function mobile(customize){
  document.body.classList.toggle('customize',customize)
  $('#customize').setAttribute('aria-pressed',customize)
  $('#document').setAttribute('aria-pressed',!customize)
}
function events(){
  for(const el of $$('[data-icon]'))el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon))
  $('#discover').onclick=()=>{pick(false);gallery?.show()}
  $('#pick-element').onclick=()=>pick(!picking)
  article.onpointerover=e=>{if(picking)point(e.target)}
  article.onpointerleave=()=>highlight?.classList.remove('inspect-target')
  article.addEventListener('click',e=>{
    if(!picking)return
    e.preventDefault()
    e.stopPropagation()
    const hit=point(e.target)
    if(!hit)return
    pick(false)
    $('#toast').hidden=true
    expand(false)
    mobile(matchMedia('(max-width:820px)').matches)
    selectTab(sidebar.inspect(hit.group,hit.level))
    const target=$('#controls [data-group="'+hit.group+'"]')
    target.scrollIntoView({block:'start'})
    target.focus({preventScroll:true})
  },true)
  for(const el of $$('[data-tab]'))el.onclick=()=>selectTab(el.dataset.tab)
  for(const el of $$('#mode button'))el.onclick=()=>setMode(el.id)
  $('#edit').onclick=()=>setView(true)
  $('#read').onclick=()=>setView(false)
  $('#theme').onclick=themeMenu
  $('#file').onclick=docMenu
  $('#undo').onclick=()=>travel(past,future)
  $('#redo').onclick=()=>travel(future,past)
  $('#reset').onclick=()=>{past.push(snapshot());future.length=0;restore({theme:base,base,original});notify('已还原主题，可撤销')}
  $('#import').onclick=()=>$('#json-input').click()
  $('#export').onclick=()=>themeForm(true)
  $('#save').onclick=()=>themeForm(false)
  $('#expand').onclick=()=>expand(!document.body.classList.contains('focus'))
  $('#customize').onclick=()=>mobile(true)
  $('#document').onclick=()=>mobile(false)
  $('#controls').addEventListener('focusout',()=>{merged=null})
  editor.oninput=()=>{docs.set(filename,editor.value);updateCount();schedule()}
  $('#load-md').onclick=()=>$('#md-input').click()
  $('#save-md').onclick=()=>download(filename,editor.value,'text/markdown;charset=utf-8')
  paper.ondragover=e=>{
    if(!e.dataTransfer.types.includes('Files'))return
    e.preventDefault()
    e.dataTransfer.dropEffect='copy'
    paper.classList.add('dragging')
  }
  paper.ondragleave=e=>{if(!paper.contains(e.relatedTarget))paper.classList.remove('dragging')}
  paper.ondrop=e=>{
    paper.classList.remove('dragging')
    const file=e.dataTransfer.files[0]
    if(!file)return
    e.preventDefault()
    importDoc(file)
  }
  for(const field of [$('#md-input'),$('#json-input')]){
    field.onchange=async()=>{
      const file=field.files[0]
      field.value=''
      if(!file)return
      try{
        if(field.id==='md-input')return importDoc(file)
        const theme=JSON.parse(await file.text())
        await api('validate',{theme})
        loadTheme(theme)
        notify('已载入 '+theme.zh)
      }catch(e){error(e)}
    }
  }
  document.addEventListener('keydown',e=>{
    if(dialog.open||document.body.classList.contains('discovering'))return
    if(e.key==='Escape'){
      if(picking)pick(false)
      else expand(false)
    }
    if(!e.metaKey&&!e.ctrlKey)return
    const key=e.key.toLowerCase()
    if(key==='s'){e.preventDefault();themeForm(false)}
    if(key==='z'&&!e.target.matches('input,textarea')){
      e.preventDefault()
      $(e.shiftKey?'#redo':'#undo').click()
    }
  })
}

async function init(){
  events()
  catalog=await api('themes')
  const preferred=catalog.requested??(browserOnly?catalog.current:'misty-jiangnan')
  const initial=catalog.themes.find(t=>t.id===preferred)??catalog.themes[0]
  if(!initial)throw Error('没有可用主题，请检查 themes 目录。\n'+catalog.issues.join('\n'))
  sessionKey='cr-theme-studio-v1:'+(browserOnly?'web':preferred)
  let draft
  try{
    const stored=JSON.parse(sessionStorage.getItem(sessionKey))
    if(stored){
      for(const theme of new Set([stored.theme,stored.base]))await api('validate',{theme})
      draft=stored
    }
  }catch{notify('上次的草稿不可用，已加载本地主题')}
  if(draft){
    for(const [name,source] of draft.docs)docs.set(name,source)
    filename=draft.filename
    state.mode=draft.mode
    restore(draft)
  }else restore({theme:initial,base:initial,original:initial})
  if(catalog.issues.length)notify('已跳过无效主题 · '+catalog.issues.map(s=>s.split(' · ')[0]).join('、'))
  setMode(state.mode)
  openDoc(filename,draft?.editing)
  const {discover}=await import('./discover.mjs')
  gallery=discover({
    notify,catalog,
    document:()=>({filename,docs,text:editor.value}),
    changeDoc:addDoc,
    updateDocs(names,files,index){
      const existing=docs.size
      for(const [i,value] of files){
        if(i<existing)docs.set(names[i],value)
        else names[i]=keepDoc(names[i],value)
      }
      openDoc(names[index])
    },
    exportTheme(theme){download(theme.id+'.json',JSON.stringify(theme,null,2)+'\n','application/json')},
    edit(theme,mode){
      document.body.classList.remove('discovering')
      mobile(false)
      expand(false)
      if(theme){
        const saved=catalog.themes.find(t=>JSON.stringify(t)===JSON.stringify(theme))
        if(JSON.stringify(theme)!==JSON.stringify(base)&&JSON.stringify(theme)!==JSON.stringify(state.theme))loadTheme(theme,saved)
        setMode(mode)
        setView(false)
      }
      document.title='主题编辑器 · AI Reader'
    },
    async use(theme){
      const installed=catalog.themes.find(t=>t.id===theme.id)
      if(installed&&JSON.stringify(installed)!==JSON.stringify(theme))theme={...theme,id:uniqueId(theme.id)}
      await api('save',{theme,apply:true})
      if(!catalog.themes.some(t=>t.id===theme.id))catalog.themes.push(theme)
      catalog.current=theme.id
      if(browserOnly)loadTheme(theme,theme)
      return theme
    }
  })
  gallery.start(Boolean(catalog.requested))
}
init().catch(e=>{
  document.body.classList.remove('discovering')
  error(e)
})
