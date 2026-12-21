import {icon} from './icons.mjs'

export const rgb=hex=>hex.slice(1,7).match(/../g).map(n=>parseInt(n,16))
const hexOf=channels=>'#'+channels.map(n=>Math.round(n).toString(16).padStart(2,'0')).join('')
const clamp=(n,max=1)=>Math.max(0,Math.min(max,n))
export function hsv(hex,hue=0){
  const [r,g,b]=rgb(hex).map(v=>v/255)
  const v=Math.max(r,g,b), d=v-Math.min(r,g,b)
  const h=!d?hue:60*((v===r?(g-b)/d+6:v===g?(b-r)/d+2:(r-g)/d+4)%6)
  return {h,s:v?d/v:0,v}
}
export function fromHSV({h,s,v}){
  const f=n=>{
    const k=(n+h/60)%6
    return 255*v*(1-s*clamp(Math.min(k,4-k)))
  }
  return hexOf([f(5),f(3),f(1)])
}
export function contrast(ink,paper){
  const luminance=channels=>{
    const [r,g,b]=channels.map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4)
    return .2126*r+.7152*g+.0722*b
  }
  const alpha=ink.length===9?parseInt(ink.slice(7),16)/255:1
  const bg=rgb(paper),fg=rgb(ink).map((v,i)=>v*alpha+bg[i]*(1-alpha))
  const a=luminance(fg),b=luminance(bg)
  return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)
}

const libraries=[
  ['东方色谱','a53b30 cf664b e99d47 eac563 a7b65b 53886e 25695f 477f9a 445780 78547c c07185 e4b7b7 e6ceb0 eae1c2 d0dcb4 9dc3ac 8cbeb5 9dbdcf a5abc7 bfa9c8'],
  ['高饱和','f54343 f78333 fdbc37 e7dd38 8cc63f 35b773 10b3ae 178ae7 724fee d443be a72435 b54c10 ac7903 857807 537c20 16774e 037075 2058a8 532d9d 8f2970'],
  ['纸与墨','ffffff f8f5eb f0ece3 e4dece ccc8b7 ada99c 908b80 726d63 504b42 36342e f9fbfc f0f4f6 dce3e7 bec9ce 9eabb1 819196 5e6f73 405256 253638 13191b']
]
let library=0
export function mountPicker(el,start,onChange,notify){
  let value=start,point=hsv(start),drag=null
  el.innerHTML=`
    <div class="spectrum" tabindex="0" role="slider" aria-label="饱和度，左右调节饱和度，上下调节亮度" aria-valuemin="0" aria-valuemax="100"><i></i></div>
    <input class="hue" type="range" min="0" max="360" step=".2" aria-label="色相">
    <div class="channels">
      <button class="dropper" title="从屏幕取色" aria-label="从屏幕取色">${icon('dropper')}</button>
      <input class="hex" aria-label="HEX" spellcheck="false" maxlength="7">
      ${['R','G','B'].map(c=>`<label>${c}<input type="text" inputmode="numeric" maxlength="3" aria-label="${c}"></label>`).join('')}
    </div>
    <div class="row swatch-header">
      <h3>灵感色库</h3>
      <button class="quiet library"></button>
    </div>
    <div class="presets"></div>`
  const $=s=>el.querySelector(s)
  const plane=$('.spectrum'),hue=$('.hue'),hex=$('.hex'),channels=[...el.querySelectorAll('label input')]
  function paint(exclude){
    plane.style.setProperty('--h',point.h)
    plane.style.setProperty('--s',point.s*100+'%')
    plane.style.setProperty('--v',(1-point.v)*100+'%')
    plane.style.setProperty('--picked',value)
    plane.setAttribute('aria-valuenow',Math.round(point.s*100))
    plane.setAttribute('aria-valuetext',`饱和度 ${Math.round(point.s*100)}%，亮度 ${Math.round(point.v*100)}%`)
    hue.value=point.h
    hue.style.setProperty('--h',point.h)
    if(exclude!==hex)hex.value=value.toUpperCase()
    rgb(value).forEach((v,i)=>{if(exclude!==channels[i])channels[i].value=v})
    for(const b of el.querySelectorAll('[data-preset]'))b.setAttribute('aria-pressed',b.dataset.preset===value.toLowerCase())
  }
  function update(next,source,merge){
    if(next!==value){
      onChange(next,merge)
      value=next
    }
    if(source!==hue&&source!==plane)point=hsv(next,point.h)
    paint(source)
  }
  function position(e){
    const rect=plane.getBoundingClientRect()
    point.s=clamp((e.clientX-rect.left)/rect.width)
    point.v=clamp(1-(e.clientY-rect.top)/rect.height)
    update(fromHSV(point),plane,drag)
  }
  plane.onpointerdown=e=>{
    if(e.button||!e.isPrimary)return
    plane.setPointerCapture(e.pointerId)
    drag=Symbol()
    position(e)
  }
  plane.onpointermove=e=>{if(plane.hasPointerCapture(e.pointerId))position(e)}
  plane.onkeydown=e=>{
    if(!e.key.startsWith('Arrow'))return
    e.preventDefault()
    const by=e.shiftKey ? .1 : .01
    point.s=clamp(point.s+(e.key==='ArrowRight'?by:e.key==='ArrowLeft'?-by:0))
    point.v=clamp(point.v+(e.key==='ArrowUp'?by:e.key==='ArrowDown'?-by:0))
    update(fromHSV(point),plane,'plane')
  }
  hue.onpointerdown=()=>{drag=Symbol()}
  hue.oninput=()=>{
    point.h=Number(hue.value)
    update(fromHSV(point),hue,drag??'hue')
  }
  function inputColor(field){
    if(field===hex){
      const v=hex.value.trim()
      if(/^#?[\da-f]{6}$/i.test(v))return '#'+v.replace('#','').toLowerCase()
    }else if(channels.every(c=>/^\d{1,3}$/.test(c.value)&&Number(c.value)<=255)){
      return hexOf(channels.map(c=>Number(c.value)))
    }
  }
  for(const field of [hex,...channels]){
    let initial
    field.onfocus=()=>{initial=value;field.select()}
    field.oninput=()=>{
      const c=inputColor(field)
      if(c)update(c,field,field)
    }
    field.onblur=()=>{
      if(!inputColor(field)){
        notify(field===hex?'请输入六位 HEX 色值':'RGB 各通道的范围为 0 – 255')
        update(initial,null,field)
      }else paint()
    }
    field.onkeydown=e=>{if(e.key==='Enter')field.blur()}
  }
  $('.dropper').onclick=async()=>{
    if(!window.EyeDropper){
      const input=document.createElement('input')
      input.type='color'
      input.value=value
      input.oninput=()=>update(input.value,input,input)
      input.click()
      return
    }
    try{
      const color=await new EyeDropper().open()
      if(el.isConnected)update(color.sRGBHex)
    }catch(e){if(e.name!=='AbortError')notify('取色失败，请重试')}
  }
  function presets(){
    const [title,colors]=libraries[library]
    $('.library').innerHTML=title+icon('shuffle')
    $('.library').title='切换灵感色库'
    $('.presets').innerHTML=colors.split(' ').map(c=>`<button title="#${c}" aria-label="选取 #${c}" data-preset="#${c}" style="--color:#${c}"></button>`).join('')
    paint()
  }
  $('.library').onclick=()=>{library=(library+1)%libraries.length;presets()}
  $('.presets').onclick=e=>{if(e.target.dataset.preset)update(e.target.dataset.preset)}
  presets()
}

// Use the chosen hue as a seed. Tune the value channel against each actual
// paper, including yellows and cyans that would otherwise be too bright.
export function colorPlans(seed){
  const {h,s}=hsv(seed)
  return [['同类色',0,0],['邻近色',32,-28],['互补色',180,0],['三角色',120,240]].map(([name,accentOffset,titleOffset])=>{
    const palette={}
    for(const mode of ['light','dark']){
      const dark=mode==='dark'
      const color=(offset,saturation,value)=>fromHSV({h:(h+offset+360)%360,s:saturation,v:value})
      const paper=color(0,dark ? .22:.035,dark ? .15:.985)
      function text(offset,saturation,value,minimum){
        let result=color(offset,saturation,value)
        while(contrast(result,paper)<minimum&&value>0&&value<1){
          value=clamp(value+(dark ? .01:-.01))
          result=color(offset,saturation,value)
        }
        return result
      }
      const colors={
        paper,
        ink:text(0,dark ? .055:.19,dark ? .89:.26,7),
        title:text(titleOffset,dark ? .14:.58,dark ? .98:.32,7),
        muted:text(0,.18,dark ? .71:.48,4.55),
        accent:text(accentOffset,dark ? .38:.56+s*.36,dark ? .9:.68,4.55),
        rule:color(0,dark ? .24:.09,dark ? .32:.88)
      }
      for(const [k,hex] of Object.entries(colors))(palette[k]??={})[mode]=hex
    }
    return {name,palette}
  })
}
