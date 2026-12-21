import {icon,escapeHTML as esc} from './icons.mjs'
import {extractColors,inspired} from './deck.mjs'

async function fromImage(file,canvas){
  if(!/^image\/(png|jpeg|webp|avif|gif)$/.test(file.type))throw Error('请选择 PNG、JPEG、WebP、AVIF 或 GIF 图片')
  const bitmap=await createImageBitmap(file)
  try{
    const scale=400/Math.max(bitmap.width,bitmap.height)
    canvas.width=Math.max(1,Math.round(bitmap.width*scale))
    canvas.height=Math.max(1,Math.round(bitmap.height*scale))
    const ctx=canvas.getContext('2d')
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
    return extractColors(ctx.getImageData(0,0,canvas.width,canvas.height).data)
  }finally{bitmap.close()}
}
const examples=['京都旧书店，纸张微黄，楷体标题','冰蓝色技术文档，紧凑，层级鲜明','深夜航船，像古老的星图']

export function inspiration({photo,modal,stats,preferences,seed,publish}){
  const sheet=modal(photo?'从图片取色':'描述你的阅读灵感',`
    <form class="inspiration">
      ${photo?`<button type="button" class="drop-art">
        <span>${icon('image')}点此选择图片，或拖到这里<small>只在浏览器中提取色彩</small></span>
        <canvas hidden></canvas>
      </button>
      <input type="file" accept="image/png,image/jpeg,image/webp,image/avif,image/gif" hidden>
      <div class="swatch-strip"></div>`:`
        <div class="segmented directors">
          <button type="button" aria-pressed="true">本地生成</button>
          <button type="button" aria-pressed="false">${icon('sparkle')}Codex</button>
        </div>`}
      <textarea rows="3" maxlength="500" aria-label="灵感描述" placeholder="${photo?'也可以补充排版偏好，例如疏朗的宋体正文':'试试「像在京都的旧书店里，借暖黄的台灯读一本书」'}" ${photo?'':'required autofocus'}></textarea>
      ${photo?'':`<div class="suggestions">${examples.map(x=>`<button type="button">${esc(x)}</button>`).join('')}</div>`}
      <div class="hint"></div>
      <div class="row generate-actions"><span class="muted"></span><button class="primary" type="submit">${icon('sparkle')}生成三张主题</button></div>
    </form>`)
  const form=sheet.querySelector('form')
  const $=q=>form.querySelector(q)
  const input=$('textarea'),submit=$('[type=submit]'),hint=$('.hint'),status=$('.muted')
  let codex=false,colors=[],ready=false,busy=false,turn=0
  const control=new AbortController()
  sheet.addEventListener('close',()=>control.abort(),{once:true})
  const fail=error=>{if(form.isConnected)sheet.querySelector('.error').textContent=error?.message||''}
  const buttons=[...form.querySelectorAll('.directors button')]
  function directions(){
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',Boolean(i)===codex))
    submit.disabled=busy||(photo&&!colors.length)||(codex&&!ready)
    hint.textContent=photo?'取色后会同时生成浅色和深色版本。':codex?
      '使用本机已登录的 Codex，会消耗账号额度。编辑器仅提交灵感描述、文稿统计和偏好，不提交文稿正文和图片。':
      '在本机匹配排版原型与色彩规则，无需联网。'
  }
  buttons.forEach((b,i)=>b.onclick=async()=>{
    codex=Boolean(i)
    fail()
    directions()
    status.textContent=''
    if(!codex)return
    status.textContent='检查本机登录状态…'
    try{
      const data=await (await fetch('/api/codex',{signal:control.signal})).json()
      if(!codex)return
      ready=data.available
      status.textContent=ready?'Codex 已就绪':''
      if(!ready)fail(Error(data.reason))
    }catch{if(codex)fail(Error('无法连接 Codex，可切换到本地生成'))}
    directions()
  })
  for(const b of form.querySelectorAll('.suggestions button'))b.onclick=()=>{
    input.value=b.textContent
    input.focus()
  }
  if(photo){
    const file=$('[type=file]'),drop=$('.drop-art')
    async function load(blob){
      if(!blob)return
      const n=++turn
      fail()
      colors=[]
      directions()
      try{
        const buffer=document.createElement('canvas')
        const extracted=await fromImage(blob,buffer)
        if(n!==turn)return
        colors=extracted
        $('canvas').replaceWith(buffer)
        $('span').hidden=true
        $('.swatch-strip').innerHTML=colors.map(c=>`<span title="${c}" style="background:${c}"></span>`).join('')
        status.textContent='已提取 '+colors.length+' 种颜色'
        directions()
      }catch(e){fail(e)}
    }
    drop.onclick=()=>file.click()
    file.onchange=()=>{load(file.files[0]);file.value=''}
    drop.ondragover=e=>e.preventDefault()
    drop.ondrop=e=>{e.preventDefault();load(e.dataTransfer.files[0])}
  }
  directions()
  form.onsubmit=async e=>{
    e.preventDefault()
    const prompt=input.value.trim()
    if(!prompt&&!photo)return fail(Error('写下几个你想要的关键词'))
    if(busy||submit.disabled)return
    fail()
    busy=true
    for(const b of buttons)b.disabled=true
    directions()
    let ideas
    try{
      if(codex){
        status.textContent='Codex 正在构思，关闭可取消'
        submit.innerHTML='<i class="spinner"></i>生成中'
        const res=await fetch('/api/direct',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({prompt,stats,preferences}),signal:control.signal})
        const data=await res.json()
        if(!res.ok||!data.ideas)throw Error(data.error||'请重试，或改用本地生成')
        ideas=data.ideas
      }
      if(!control.signal.aborted&&form.isConnected&&sheet.open)
        publish(inspired({prompt,colors,ideas,stats,seed}),photo?'图片取色':codex?'Codex 灵感':'文字灵感')
    }catch(e){
      if(control.signal.aborted)return
      fail(e)
      status.textContent=''
      busy=false
      for(const b of buttons)b.disabled=false
      submit.innerHTML=icon('sparkle')+'重新生成'
      directions()
    }
  }
}
