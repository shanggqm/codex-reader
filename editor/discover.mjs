import {browserOnly} from './backend.mjs'
import {icon,escapeHTML as esc} from './icons.mjs'
import {renderMarkdown} from './markdown.mjs'
import {resolveValues} from '../theme-values.mjs'
import {tokens} from '../design-tokens.mjs'
import {styles,analyze,audit} from './engine.mjs'
import {keyOf,styleOf,makeCard,localCard,preference,deal,variations,fusion} from './deck.mjs'
import {inspiration} from './inspiration.mjs'

const el=id=>document.getElementById(id)
const sheet=el('sheet'),root=el('atelier')
const node=q=>root.querySelector(q)
const all=q=>root.querySelectorAll(q)
const newSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0]||1
const action=(id,symbol,text='',attr='')=>`<button data-action="${id}" ${attr}>${symbol?icon(symbol):''}${esc(text)}</button>`
const tool=(id,symbol,name,attr='')=>action(id,symbol,'',`title="${esc(name)}" aria-label="${esc(name)}" ${attr}`)
const nextIcon=icon('arrow')
const modeIcon=mode=>mode==='dark'?'moon':'sun'
const names={palette:'配色',typography:'排版',code:'代码'}
const read=(store,key,fallback)=>{
  try{return JSON.parse(window[store].getItem('reader.deck.1.'+key))??fallback}catch{return fallback}
}
const fmt=n=>String(n).padStart(2,'0')

function modal(title,content,wide=false){
  sheet.className=wide?'wide-sheet':''
  sheet.innerHTML=`<div class="row modal-top"><h2 id="sheet-title">${esc(title)}</h2><button id="end-sheet" aria-label="关闭">${icon('close')}</button></div>
    ${content}<div class="error" role="alert"></div>`
  el('end-sheet').onclick=()=>sheet.close()
  if(!sheet.open)sheet.showModal()
  return sheet
}
function paint(frame,theme,mode){
  frame.style.colorScheme=mode
  const values=resolveValues(theme)[mode]
  for(const [k,v] of Object.entries(values))frame.style.setProperty('--cr-'+k,v)
}
const surface=(name,props='')=>`<div class="relative rounded-lg overflow-auto h-full bg-surface scroll ${name}" ${props}>
  <div class="px-4 py-3"><article class="text-size-chat"></article></div></div>`
function render(frame,source){
  const article=frame.querySelector('article')
  try{renderMarkdown(article,source)}catch{article.textContent=source}
}
// Keep the same passage in view when a different typeface changes the line breaks.
function bookmark(frame){
  if(!frame?.scrollTop)return
  if(frame.scrollTop+frame.clientHeight>=frame.scrollHeight-1)return {end:true}
  const blocks=frame.querySelector('article').children
  const top=frame.getBoundingClientRect().top
  let i=0,limit=blocks.length
  while(i<limit){
    const mid=(i+limit)>>>1
    if(blocks[mid].getBoundingClientRect().bottom<=top)i=mid+1
    else limit=mid
  }
  const block=blocks[i]?.getBoundingClientRect()
  if(block)return {i,part:(top-block.top)/Math.max(1,block.height)}
}
function align(frame,mark){
  if(!mark){frame.scrollTop=0;return}
  if(mark.end){frame.scrollTop=frame.scrollHeight;return}
  const block=frame.querySelector('article').children[mark.i]?.getBoundingClientRect()
  if(block)frame.scrollTop+=block.top-frame.getBoundingClientRect().top+block.height*mark.part
}
function swatches(card,mode){
  const v=resolveValues(card.theme)[mode]
  const list=[v.heading,v.link,v.strong,v.secondary,v.rule,v.paper,v['diagram-mint'],v['diagram-gold'],v['code-bg']]
  return `<span class="inks">${[...new Set(list)].slice(0,5).map(c=>`<i style="background:${/^#[\da-f]{6,8}$/i.test(c)?c:'transparent'}"></i>`).join('')}</span>`
}
function jacket(card){
  const {zh,en}=card.theme
  return `<div class="jacket" data-art="${styleOf(card.styleId).family}">
    <div class="cover-heading"><b class="${zh.length>5?'smaller':''}">${esc(zh)}</b><em>${esc(en)}</em></div>
  </div>`
}
const defaultCards=()=>styles.slice(0,3).map(s=>makeCard(s.id))
function cleanCard(card){
  if(!card?.theme?.id||!card.traits||!['light','dark'].includes(card.mode))return false
  try{resolveValues(card.theme);return true}catch{return false}
}

export function discover(host){
  const data=read('localStorage','taste',{})
  let favorites=Array.isArray(data.favorites)?data.favorites.filter(cleanCard):[]
  let votes=Array.isArray(data.votes)?data.votes.filter(v=>v?.traits):[]
  const last=read('sessionStorage','recent',{})
  let history=Array.isArray(last.history)?last.history.filter(group=>group?.cards?.length===3&&group.cards.every(cleanCard)):[]
  if(!history.length)history=[{cards:defaultCards(),number:1}]
  let pos=history[last.pos]?last.pos:history.length-1
  let section='explore',library='favorites',blind=false,display='auto',peek=null,appearance,position
  let visible=[],trial=[],recipes=[],busy=false,shelfOffset=0
  const current=()=>history[pos]
  const docStats=()=>analyze(host.document().text)
  const prefs=()=>preference(favorites,votes)
  const modeOf=card=>display!=='auto'?display:card.mode
  const activeLabel=browserOnly?'浏览器默认':'正在使用'
  const applied=card=>host.catalog.themes.some(t=>t.id===host.catalog.current&&keyOf({theme:t})===keyOf(card))
  const has=card=>favorites.some(x=>keyOf(x)===keyOf(card))
  function persist(store,key,obj){
    try{window[store].setItem('reader.deck.1.'+key,JSON.stringify(obj))}
    catch{host.notify('浏览器存储空间不足，请及时导出喜欢的主题')}
  }
  const taste=()=>persist('localStorage','taste',{favorites,votes})
  const recent=()=>persist('sessionStorage','recent',{history,pos})
  function learn(card,weight){
    votes=[...votes.slice(-39),{traits:card.traits,weight}]
    taste()
  }
  function publish(cards,label,open=null,mode){
    sheet.close()
    const number=history.at(-1).number+1
    history=[...history.slice(0,pos+1).slice(-14),{cards,number,label}]
    pos=history.length-1
    section='explore'
    peek=null
    blind=false
    recent()
    draw(true)
    if(open!==null)openPeek(open,mode)
  }
  function drawNext(){
    const ids=history.slice(0,pos+1).slice(-3).reverse().flatMap(g=>g.cards.map(c=>c.styleId))
    const cards=current().number===1&&!favorites.length&&!votes.length?
      styles.slice(3,6).map(s=>makeCard(s.id,0,{stats:docStats()})):deal(newSeed(),prefs(),docStats(),ids)
    publish(cards)
  }
  function favoriteButton(card,i){
    const saved=has(card)
    return tool('favorite','heart',saved?'取消收藏':'收藏主题',`data-id="${i}" class="favorite" aria-pressed="${saved}"`)
  }
  function favorite(card){
    const saved=has(card)
    if(saved)favorites=favorites.filter(f=>keyOf(f)!==keyOf(card))
    else favorites.unshift(card)
    taste()
    if(section==='library'&&library==='favorites'&&peek===null)draw()
    else{
      for(const b of all('.favorite'))if(keyOf(visible[b.dataset.id])===keyOf(card))
        b.outerHTML=favoriteButton(card,b.dataset.id)
    }
    host.notify(saved?'已移出收藏':'已收藏「'+card.theme.zh+'」')
  }
  function header(){
    const filename=host.document().filename
    const brand=browserOnly?'../brand':'/landing/brand'
    const logo=`<picture>
      <source media="(min-width: 681px) and (max-width: 820px), (max-width: 359px)" srcset="${brand}/mark.svg">
      <img src="${brand}/horizontal.svg" alt="AI Reader">
    </picture>`
    return `<div class="shelf-top">
      ${browserOnly?`<a class="shelf-logo" href="../" title="返回 AI Reader 首页">${logo}</a>`:
        `<button data-action="explore" class="shelf-logo">${logo}</button>`}
      <nav class="shelf-nav" aria-label="工作室">
        ${action('explore','deck','探索主题',`aria-pressed="${section==='explore'}"`)}
        ${action('library','heart','主题收藏',`aria-pressed="${section==='library'}"`)}
        ${action('studio','sliders','精细编辑')}
      </nav>
      <div class="shelf-tools">
        <button data-action="doc" title="更换试读文稿">${icon('file')}<span>${esc(filename)}</span>${icon('down')}</button>
        <i class="divider"></i>
        ${tool('appearance',display==='auto'?'contrast':modeIcon(display),'预览外观')}
      </div>
    </div>`
  }
  function specimen(card,i){
    const mode=modeOf(card)
    return `<section class="folio" data-i="${i}" data-mode="${mode}">
      ${jacket(card)}
      ${surface('extract','inert')}
      <div class="folio-foot">${swatches(card,mode)}<span>试读 ${nextIcon}</span></div>
      <button class="open-card" data-action="peek" data-id="${i}" aria-label="试读${esc(card.theme.zh)}"></button>
      ${favoriteButton(card,i)}
    </section>`
  }
  function groupBar(){
    return `<div class="group-bar-nav">
      ${tool('prev','left','上一组',pos?'':'disabled')}
      <span>第 ${fmt(current().number)} 组</span>
      ${tool('next','right','下一组',pos===history.length-1?'disabled':'')}
      <i class="divider"></i>
      ${action('blind','compare','盲选对比')}
    </div>`
  }
  function explorer(){
    const title={'相似主题':'再看三种演绎','融合主题':'两种风格，一份新作','图片取色':'从画面中汲取色彩','文字灵感':'把灵感排成一页','Codex 灵感':'Codex 为你选的三种风格'}
    return `<div class="draw-view">
      <div class="hero-title"><h1>${title[current().label]??'今天，想怎样阅读？'}</h1>
        <div class="ornament"><i></i><svg viewBox="0 0 34 14" aria-hidden="true"><path d="m17 0 2.2 4.8L24 7l-4.8 2.2L17 14l-2.2-4.8L10 7l4.8-2.2ZM4 4 7 7 4 10 1 7zm26 0 3 3-3 3-3-3z"/></svg><i></i></div>
      </div>
      <div class="dealt">${current().cards.map(specimen).join('')}</div>
      <div class="mobile-dots">${current().cards.map((_,i)=>tool('slide','','第 '+(i+1)+' 张',`data-id="${i}" aria-pressed="${i===0}"`)).join('')}</div>
      <div class="draw-controls">
        <div class="draw-actions">
          ${action('prompt','sparkle','描述灵感')}
          ${action('deal','shuffle','再抽一组','class="primary" title="空格键抽取下一组"')}
          ${action('photo','image','图片取色')}
        </div>
        ${groupBar()}
      </div>
    </div>`
  }
  function books(){
    if(!recipes.length)recipes=styles.map(s=>makeCard(s.id))
    visible=library==='favorites'?favorites:library==='recipes'?recipes:host.catalog.themes.map(localCard)
    const tabs=[['favorites','我的收藏',favorites.length],['recipes','排版原型',styles.length],['local',browserOnly?'主题库':'本地主题',host.catalog.themes.length]]
    return `<div class="books">
      <div class="books-top">
        <div class="segmented">${tabs.map(([id,name,n])=>action(id,null,name+' '+n,`aria-pressed="${library===id}"`)).join('')}</div>
        ${action('taste','sliders','阅读偏好')}
      </div>
      ${visible.length?`<div class="catalog-grid">${visible.map((c,i)=>`<section class="folio">
        ${jacket(c)}<div class="entry">${esc(c.theme.description)}</div>
        <div class="folio-foot">${swatches(c,modeOf(c))}<span>${applied(c)?activeLabel:'试读'} ${nextIcon}</span></div>
        <button class="open-card" data-action="peek" data-id="${i}" aria-label="试读${esc(c.theme.zh)}"></button>
        ${favoriteButton(c,i)}</section>`).join('')}</div>`:`
        <div class="empty">${icon('heart')}<h2>把喜欢的主题留在这里</h2>
          <p>点亮卡片上的爱心，随时回来试读、融合或调整。</p>
          ${action('recipes','book','翻阅 24 种原型','class="primary"')}</div>`}
    </div>`
  }
  function fillSpecimens(){
    const source=host.document().text.slice(0,2800)
    const frames=all('.extract')
    if(!frames.length)return
    render(frames[0],source)
    const content=frames[0].querySelector('article')
    const code=visible.every(c=>c.showCode)&&content.querySelector('.md-code')
    if(code)content.replaceChildren(code)
    const first=content.firstElementChild
    if(first?.tagName==='H1'&&first.textContent.length>18)first.classList.add('long-title')
    const excerpt=content.matches(':has(> h1:first-child + p + blockquote)')&&
      content.children[1].textContent.length<=45&&content.children[2].textContent.length<=23
    if(excerpt)content.classList.add('with-quote')
    for(const child of [...content.children].slice(excerpt?3:5))child.remove()
    for(const [i,frame] of frames.entries()){
      if(i)frame.firstElementChild.replaceChildren(content.cloneNode(true))
      const card=visible[i]
      paint(frame.closest('.folio'),card.theme,modeOf(card))
    }
    const cards=node('.dealt')
    cards.onscroll=()=>{
      const index=Math.round(cards.scrollLeft/(cards.firstElementChild.offsetWidth+16))
      all('.mobile-dots button').forEach((b,i)=>b.setAttribute('aria-pressed',i===index))
    }
  }
  function draw(animate=false){
    const scroll=root.scrollTop
    if(peek!==null){
      preview()
      return
    }
    if(blind){blindView();return}
    visible=current().cards
    root.innerHTML=header()+(section==='library'?books():explorer())
    fillSpecimens()
    root.scrollTop=section==='library'?scroll:0
    if(animate)node('.dealt')?.classList.add('dealing')
  }

  function blindView(){
    const source=host.document().text
    root.innerHTML=`<div class="trial">
      <div class="trial-top">
        ${action('leave-blind','back','返回')}
        <h2>你更愿意读哪一页？</h2>
        <div class="trial-tools">${tool('doc','file','更换文稿')}${tool('blind-mode',modeIcon(appearance),'切换明暗')}</div>
      </div>
      <div class="pairs">${trial.map((card,i)=>`<section class="reading-sample">
        ${surface('trial-paper')}
        ${action('vote','heart','更喜欢 '+String.fromCharCode(65+i),`data-id="${i}"`)}
      </section>`).join('')}</div>
      <div class="trial-footer">${action('skip','shuffle','换一对')}</div>
    </div>`
    let syncing=false
    const papers=all('.trial-paper')
    papers.forEach((paper,i)=>{
      paint(paper,trial[i].theme,appearance)
      render(paper,source)
      align(paper,position)
      paper.onscroll=()=>{
        if(syncing)return
        syncing=true
        const pair=papers[1-i]
        position=bookmark(paper)
        align(pair,position)
        requestAnimationFrame(()=>{syncing=false})
      }
    })
  }
  function compare(again=false){
    blind=true
    if(!again){appearance=display==='dark'?'dark':'light';position=null}
    const cards=again?deal(newSeed(),prefs(),docStats(),trial.map(c=>c.styleId)):current().cards
    const start=newSeed()%3
    trial=[cards[start],cards[(start+1)%3]]
    draw()
  }
  function openPeek(i,mode=modeOf(visible[i])){
    if(peek===null&&section==='library')shelfOffset=root.scrollTop
    peek=i
    appearance=mode
    preview()
  }
  function preview(){
    const card=visible[peek]
    const {theme,parents}=card
    const v=resolveValues(theme)[appearance]
    const report=audit(theme)
    const text=host.document().text
    root.innerHTML=`<div class="preview-scene">
      <div class="peek-top">
        ${action('back','back','返回')}
        <div class="peek-cycle">
          ${tool('previous-card','left','上一张',visible.length<2?'disabled':'')}
          <b>${esc(theme.zh)}</b>
          ${tool('next-card','right','下一张',visible.length<2?'disabled':'')}
        </div>
        <div class="trial-tools">
          ${tool('doc','file','更换文稿')}
          ${tool('peek-mode',modeIcon(appearance),'切换明暗')}
          ${tool('export-card','download','导出主题 JSON')}
        </div>
      </div>
      <div class="reading-desk">
        ${surface('full-paper','tabindex="0"')}
        <div class="card-details scroll">
          <section class="folio">${jacket(card)}${favoriteButton(card,peek)}
            <div class="folio-foot">${swatches(card,appearance)}${action('inspect','contrast',report.ok?'对比度达标':report.issues.length+' 项待检查')}</div>
          </section>
          <p class="detail-copy">${esc(theme.description)}</p>
          ${parents?`<p class="parents">来自 ${parents.map(esc).join(' × ')}</p>`:''}
          <div class="facts">
            <span>字号<b>${esc(v['body-size'])}</b></span>
            <span>行高<b>${esc(v.leading)}</b></span>
            <span>留白<b>${esc(v['page-padding'])}</b></span>
          </div>
          <div class="more-actions">
            ${action('variants','layers','相似主题')}
            ${action('blend','blend','融合主题')}
            ${action('edit','sliders','精细编辑')}
            ${action('apply','check',applied(card)?activeLabel:browserOnly?'设为默认':'使用主题','class="primary"')}
          </div>
        </div>
      </div>
    </div>`
    const frame=node('.full-paper')
    paint(frame,theme,appearance)
    render(frame,text)
    align(frame,position)
    if(!position&&card.showCode)frame.querySelector('.md-code')?.scrollIntoView({block:'center'})
    frame.onscroll=()=>{position=bookmark(frame)}
  }

  function viewDocument(){
    const {filename,docs,text}=host.document()
    const names=[...docs.keys()]
    modal('试读文稿',`<form class="draft">
       <div class="row"><select aria-label="试读文稿">${names.map((n,i)=>`<option value="${i}" ${n===filename?'selected':''}>${esc(n)}</option>`).join('')}</select>
        <button type="button" id="choose-file">${icon('upload')}导入文件</button></div>
       <textarea aria-label="Markdown 文稿" rows="12" spellcheck="false" placeholder="在这里输入或粘贴 Markdown…"></textarea>
       <p class="hint">修改和导入的文稿仅保留在当前浏览器标签页中。</p>
       <div class="dialog-actions"><button class="primary">更新试读文稿</button></div>
    </form>`,true)
    const form=sheet.querySelector('form'),input=form.querySelector('textarea'),select=form.querySelector('select')
    input.value=text
    const files=new Map()
    let index=+select.value
    select.onchange=()=>{
      files.set(index,input.value)
      index=+select.value
      input.value=files.get(index)??docs.get(names[index])
    }
    el('choose-file').onclick=()=>{
      const file=document.createElement('input')
      file.type='file'
      file.accept='.md,.txt,.markdown'
      file.onchange=async()=>{
        const item=file.files[0]
        if(!item)return
        try{
          const value=await item.text()
          if(!form.isConnected)return
          names.push(item.name)
          files.set(names.length-1,value)
          select.add(new Option(item.name,names.length-1))
          select.value=String(names.length-1)
          select.onchange()
        }catch{sheet.querySelector('.error').textContent='无法读取这份文稿'}
      }
      file.click()
    }
    form.onsubmit=e=>{
      e.preventDefault()
      if(!input.value.trim()){
        sheet.querySelector('.error').textContent='请输入一些文字用于试读'
        return
      }
      files.set(index,input.value)
      host.updateDocs(names,files,index)
      sheet.close()
      position=null
      draw()
    }
  }
  function showTaste(){
    const profile=prefs()
    const labels={warmth:['清冷','温暖'],density:['疏朗','紧凑'],contrast:['柔和','鲜明'],ornament:['克制','华丽'],classical:['现代','古典']}
    modal('阅读偏好',`<p class="hint">根据 ${favorites.length} 个收藏和近 ${votes.length} 次选择推荐。只在此浏览器保存，浏览和跳过不会影响偏好。</p>
      <div class="profile">${Object.entries(labels).map(([key,[a,b]])=>`<div><span>${a}</span><i style="--pos:${(profile[key]??.5)*100}%"></i><span>${b}</span></div>`).join('')}</div>
      <div class="dialog-actions"><button id="forget" ${votes.length?'':'disabled'}>清除选择记录</button>
      <button class="primary" id="recommend">按偏好抽卡</button></div>`)
    el('forget').onclick=()=>{
      votes=[];taste();showTaste()
      sheet.querySelector('.hint').textContent='已清除选择记录，收藏仍会影响推荐。'
    }
    el('recommend').onclick=drawNext
  }
  function similar(card){
    modal('沿着「'+card.theme.zh+'」再试三张',`<p class="hint">点选要锁定的部分，剩下的交给新的组合。</p>
      <div class="lock-options">${Object.entries(names).map(([key,title])=>`<button data-lock="${key}" aria-pressed="false">${icon('lock')}${title}</button>`).join('')}</div>
      <div class="dialog-actions"><button class="primary" id="branch">${icon('layers')}生成相似主题</button></div>`)
    const locks=()=>[...sheet.querySelectorAll('[data-lock][aria-pressed=true]')].map(b=>b.dataset.lock)
    for(const b of sheet.querySelectorAll('[data-lock]'))b.onclick=()=>{
      b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')!=='true')
      el('branch').disabled=locks().length===3
    }
    el('branch').onclick=()=>publish(variations({...card,mode:appearance},locks(),docStats(),newSeed()),'相似主题')
  }
  function mix(left){
    const pool=new Map()
    const candidates=[...current().cards,...favorites,...host.catalog.themes.map(localCard),...styles.map(s=>makeCard(s.id))]
    for(const card of candidates)if(keyOf(card)!==keyOf(left))pool.set(keyOf(card),card)
    const items=[...pool.values()]
    modal('融合主题',`<div class="mixer">
      <div class="mix-sources"><b>${esc(left.theme.zh)}</b>${icon('blend')}
      <select aria-label="融合另一套主题">${items.map(({theme},i)=>`<option value="${i}">${esc(theme.zh)}</option>`).join('')}</select></div>
      ${surface('mixture')}
      ${Object.entries(names).map(([k,n])=>`<label>${n}<input type="range" min="0" max="100" value="50" data-mix="${k}"><output></output></label>`).join('')}
      <div class="dialog-actions">
        <button id="flip-mode">${icon('contrast')}切换明暗</button>
        <button class="primary" id="blend-result">查看融合结果</button>
      </div></div>`,true)
    const frame=sheet.querySelector('.mixture'),select=sheet.querySelector('select'),ranges=sheet.querySelectorAll('input')
    let mode=appearance,result,second
    render(frame,host.document().text.slice(0,3200))
    function update(){
      second=items[+select.value]
      const ratio={}
      for(const r of ranges){
        const value=Number(r.value)
        ratio[r.dataset.mix]=value/100
        r.style.setProperty('--position',r.value+'%')
        r.nextElementSibling.textContent=(100-value)+' / '+value
      }
      result=fusion(left,second,ratio)
      paint(frame,result.theme,mode)
    }
    select.oninput=update
    for(const r of ranges){
      r.oninput=update
      r.onfocus=()=>{
        const code=frame.querySelector('.md-code')
        if(r.dataset.mix==='code'&&code)code.scrollIntoView({block:'nearest'})
        else frame.scrollTop=0
      }
    }
    update()
    el('flip-mode').onclick=()=>{mode=mode==='dark'?'light':'dark';update()}
    el('blend-result').onclick=()=>publish([left,{...result,mode},second],'融合主题',1,mode)
  }
  function inspect(theme){
    const {issues,minimum}=audit(theme)
    const aux=issues.map(({key,background,mode,ratio})=>`<li>${mode==='light'?'浅色':'深色'} · ${esc(tokens[key].label)} / ${esc(tokens[background].label)} · ${ratio.toFixed(2)}</li>`)
    modal('明暗对比度检查',`<p>已检查正文、标题、链接、代码、引用、提示、表格和图表等颜色组合。目标值为 4.5 ∶ 1。</p>
      <p>最低对比度 <b>${minimum.toFixed(2)} ∶ 1</b></p>
      ${issues.length?'<ul>'+aux.join('')+'</ul>':'<p class="hint">已检查的颜色组合全部达标。</p>'}`)
  }
  function galleryMode(){
    modal('卡片外观',`<div class="doc-list">${[['auto','contrast','按主题展示'],['light','sun','统一浅色'],['dark','moon','统一深色']].map(([m,s,t])=>`
      <button data-mode="${m}" aria-pressed="${display===m}">${icon(s)}${t}${m===display?icon('check'):''}</button>`).join('')}</div>`)
    for(const b of sheet.querySelectorAll('[data-mode]'))b.onclick=()=>{display=b.dataset.mode;sheet.close();draw()}
  }
  function goStudio(card){
    location.hash='editor'
    host.edit(card?.theme,appearance)
  }
  function goBack(){
    const old=peek
    peek=null
    blind=false
    draw()
    if(old!==null){
      if(section==='library')root.scrollTop=shelfOffset
      const card=node('.open-card[data-id="'+old+'"]')
      if(section==='explore'&&card&&matchMedia('(max-width:820px)').matches)
        card.scrollIntoView({inline:'center',block:'nearest'})
      card?.focus({preventScroll:true})
    }
  }
  function shift(n){
    if(peek!==null)openPeek((peek+n+visible.length)%visible.length)
    else if(history[pos+n]&&!blind&&section==='explore'){
      pos+=n;recent();draw(true)
    }
  }
  async function run(cmd,i){
    const card=visible[peek]
    switch(cmd){
      case 'studio':return goStudio()
      case 'edit':return goStudio(card)
      case 'explore':case 'library':section=cmd;return goBack()
      case 'favorites':case 'recipes':case 'local':library=cmd;return draw()
      case 'doc':return viewDocument()
      case 'appearance':return galleryMode()
      case 'deal':return drawNext()
      case 'peek':position=null;return openPeek(i)
      case 'favorite':return favorite(visible[i])
      case 'back':case 'leave-blind':return goBack()
      case 'prev':case 'previous-card':return shift(-1)
      case 'next':case 'next-card':return shift(1)
      case 'taste':return showTaste()
      case 'blind':case 'skip':return compare(cmd==='skip')
      case 'vote':{
        const selected=trial[i]
        learn(selected,1)
        const match=current().cards.indexOf(selected)
        if(match<0)publish([selected,trial[1-i],current().cards[0]],'盲选',0,appearance)
        else{blind=false;openPeek(match,appearance)}
        host.notify('你选择了「'+selected.theme.zh+'」')
        return
      }
      case 'blind-mode':case 'peek-mode':appearance=appearance==='dark'?'light':'dark';return draw()
      case 'slide':return all('.folio')[i]?.scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'})
      case 'photo':case 'prompt':
        return inspiration({photo:cmd==='photo',modal,stats:docStats(),preferences:prefs(),seed:newSeed(),publish})
      case 'variants':return similar(card)
      case 'blend':return mix(card)
      case 'inspect':return inspect(card.theme)
      case 'export-card':return host.exportTheme(card.theme)
      case 'apply':{
        if(busy)return
        busy=true
        try{
          const theme=await host.use(card.theme)
          learn(card,3)
          if(peek!==null&&visible[peek]===card)node('[data-action=apply]').innerHTML=icon('check')+activeLabel
          host.notify(browserOnly?'已设为浏览器默认主题 · '+theme.zh:'已应用共享主题「'+theme.zh+'」 · '+theme.id)
        }finally{busy=false}
        return
      }
    }
  }
  const active=()=>document.body.classList.contains('discovering')
  function show(){
    document.body.classList.add('discovering')
    document.title='探索主题 · AI Reader'
    if(location.hash==='#editor')location.hash='explore'
    draw()
  }
  function start(requested){
    root.onclick=e=>{
      const b=e.target.closest('[data-action]')
      if(!b||b.disabled)return
      run(b.dataset.action,Number(b.dataset.id)).catch(err=>host.notify(err.message))
    }
    root.ondragover=e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()}
    root.ondrop=async e=>{
      const file=e.dataTransfer.files[0]
      if(!file)return
      e.preventDefault()
      if(!/\.(md|markdown|txt)$/i.test(file.name))return host.notify('请拖入 Markdown 文稿，图片请通过「图片取色」导入')
      try{host.changeDoc(file.name,await file.text());position=null;draw()}
      catch{host.notify('无法读取文件')}
    }
    document.addEventListener('keydown',e=>{
      if(!active()||e.defaultPrevented||sheet.open||e.altKey||e.ctrlKey||e.metaKey||e.target.matches('input,textarea,select'))return
      if(e.key==='Escape'&&(peek!==null||blind))goBack()
      if(['ArrowLeft','ArrowRight'].includes(e.key))shift(e.key==='ArrowLeft'?-1:1)
      if(e.code==='Space'&&peek===null&&!blind&&section==='explore'&&!e.target.closest('button')){
        e.preventDefault()
        if(!e.repeat)drawNext()
      }
    })
    window.addEventListener('hashchange',()=>{
      if(location.hash==='#editor'){if(active())host.edit()}
      else show()
    })
    if(location.hash==='#editor'||(requested&&!location.hash))host.edit()
    else show()
  }
  return {start,show}
}
