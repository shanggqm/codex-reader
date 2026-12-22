import {groups,paletteLabels,schema,tokens,motifs} from '../design-tokens.mjs'
import {mountPicker,contrast} from './colors.mjs'
import {icon,escapeHTML as esc} from './icons.mjs'

const typeGroups=['typography','headings','emphasis']
const partGroups=Object.keys(groups).filter(g=>!typeGroups.includes(g))
const entries=Object.entries(tokens)
const groupKeys=group=>entries.filter(([,t])=>t.group===group).map(([k])=>k)
const allFonts=[
  ['系统黑体',['PingFang SC','system-ui','sans-serif']],
  ['宋体',['Songti SC','STSong','Noto Serif CJK SC','Source Han Serif SC','serif']],
  ['楷体',['Kaiti SC','STKaiti','Songti SC','STSong','serif']],
  ['圆体',['Yuanti SC','YouYuan','PingFang SC','sans-serif']],
  ['等宽',['SF Mono','Menlo','monospace']],
  ['衬线',['Georgia','Songti SC','serif']]
]
const decoration={solid:'实线',wavy:'波浪',dotted:'点线',dashed:'虚线',double:'双线'}
const role={...paletteLabels,muted:'辅助',rule:'分隔'}
const button=(id,label,symbol)=>`<button id="${id}" class="small" aria-label="${label}" title="${label}">${icon(symbol)}</button>`
const dot=color=>`<i class="dot" style="--color:${color}"></i>`
const tokenRef=key=>'{'+tokens[key].group+'.'+key+'}'
const sourceKind=v=>v.mix?'mix':typeof v==='string'&&v.startsWith('{')?'alias':'direct'

export function controls(panel,state,{commit,notify,swatchDialog,schemes,locate,setMode}){
  let target='accent',openToken,heading=1
  const active={type:'typography',parts:'text'}
  const $=q=>panel.querySelector(q)
  const $$=q=>panel.querySelectorAll(q)
  const value=k=>state.theme.tokens?.[tokens[k].group]?.[k]??tokens[k].value
  const resolved=k=>state.values[state.mode][k]
  function draw(reset=false){
    const y=reset?0:panel.scrollTop
    if(state.tab==='palette')palette()
    else if(openToken&&tokens[openToken].group===active[state.tab])colorDetail(openToken)
    else sections()
    panel.scrollTop=y
  }
  function palette(){
    const {theme,mode}=state
    const keys=[...Object.keys(role),...Object.keys(theme.palette).filter(k=>!Object.hasOwn(role,k))]
    if(!Object.hasOwn(theme.palette,target))target='accent'
    const current=theme.palette[target]
    panel.innerHTML=`
      <div class="row palette-label">
        <h3>主题色板</h3>
        <button class="quiet" id="schemes">${icon('wand')}生成配色</button>
        <button class="quiet" id="add-color">${icon('plus')}添加颜色</button>
      </div>
      <div class="swatches" style="--cols:${Math.min(8,keys.length)}">
        ${keys.map(k=>{
          const item=theme.palette[k],label=Object.hasOwn(role,k)?role[k]:item.name
          return `<button data-color="${k}" aria-pressed="${k===target}" title="${esc(item.name)} · ${item[mode]}" style="--color:${item[mode]};color-scheme:light">
            <i style="color:${contrast('#ffffff',item[mode])>2.5?'white':'#132d28'}">${k===target?icon('check'):''}</i>
            <span>${esc(label)}</span></button>`
        }).join('')}
      </div>
      <div class="row chosen">
        <button id="edit-color" title="编辑色名">${esc(current.name)} ${icon('pen')}</button>
        <button class="mode-label quiet" title="切换编辑外观">${icon(mode==='light'?'sun':'moon')}${mode==='light'?'浅色':'深色'}</button>
      </div>
      <div id="picker"></div>
      <div class="contrast"></div>`
    for(const el of $$('[data-color]'))el.onclick=()=>{target=el.dataset.color;draw()}
    $('#add-color').onclick=()=>swatchDialog(null,k=>{target=k;draw()})
    $('.mode-label').onclick=()=>setMode(mode==='light'?'dark':'light')
    $('#schemes').onclick=()=>schemes(current)
    $('#edit-color').onclick=()=>swatchDialog(target,k=>{target=k;draw()})
    const selected=$('[data-color][aria-pressed="true"]')
    mountPicker($('#picker'),current[mode],(hex,merge)=>{
      commit(t=>{t.palette[target][mode]=hex},merge)
      selected.style.setProperty('--color',hex)
      selected.title=current.name+' · '+hex
      selected.firstElementChild.style.color=contrast('#ffffff',hex)>2.5?'white':'#132d28'
      ratios()
    },notify)
    ratios()
  }

  function ratios(){
    const data=state.values[state.mode]
    const bg=data.paper
    $('.contrast').innerHTML=`<div class="row"><h3>文字对比度</h3><span class="muted">建议 ≥ 4.5</span></div>
      <div class="ratios">${[['body','正文'],['heading','标题'],['link','链接']].map(([key,label])=>{
        const ratio=contrast(data[key],bg)
        return `<div><b style="color:${data[key]};background:${bg}">Aa</b>${label}<span class="${ratio<4.5?'low':''}">${ratio.toFixed(2)}</span></div>`
      }).join('')}</div>`
  }

  function setToken(key,next,merge){
    const group=tokens[key].group
    const ok=commit(t=>{
      const overrides=(t.tokens??={})[group]??={}
      if(next===undefined){
        delete overrides[key]
        if(!Object.keys(overrides).length)delete t.tokens[group]
      }else overrides[key]=next
    },merge)
    if(!ok)return false
    const reset=$('[data-reset="'+key+'"]')
    if(reset)reset.disabled=next===undefined
    for(const v of $$('[data-resolved]'))v.style.setProperty('--color',resolved(v.dataset.resolved))
    return true
  }
  const resetButton=k=>`<button data-reset="${k}" title="恢复默认值" aria-label="恢复${tokens[k].label}" ${state.theme.tokens?.[tokens[k].group]?.[k]===undefined?'disabled':''}>${icon('reset')}</button>`
  function wireReset(){
    for(const el of $$('[data-reset]'))el.onclick=()=>{setToken(el.dataset.reset,undefined);draw()}
  }
  function sections(){
    const stack=state.tab==='type'?typeGroups:partGroups
    panel.innerHTML=stack.map(g=>{
      const current=g===active[state.tab]
      const colors=groupKeys(g).filter(k=>tokens[k].kind==='color')
      return `<section class="group">
        <div class="row group-bar">
          <button data-group="${g}" aria-expanded="${current}">
            <span>${groups[g]}</span>
            <span class="dots">${(current?[]:colors.slice(0,5)).map(k=>dot(resolved(k))).join('')}</span>
            ${icon('down')}
          </button>
          ${current?button('locate','在文稿中定位','target'):''}
        </div>
        ${current?'<div id="options"></div>':''}</section>`
    }).join('')
    for(const b of $$('[data-group]'))b.onclick=()=>{
      const g=b.dataset.group
      active[state.tab]=g===active[state.tab]?null:g
      draw()
      if(active[state.tab])$('[data-group="'+g+'"]').scrollIntoView({block:'start'})
    }
    const group=active[state.tab]
    if(!group)return
    $('#locate').onclick=()=>locate(group,heading)
    const root=$('#options')
    let numbered=false
    for(const key of groupKeys(group)){
      const level=key.match(/^(?:h|mark|pad)(\d)$/)
      if(level){
        if(!numbered){
          root.insertAdjacentHTML('beforeend',`<div class="levels segmented">${[1,2,3,4,5,6].map(i=>`<button aria-pressed="${i===heading}" data-level="${i}">H${i}</button>`).join('')}</div>`)
          numbered=true
        }
        if(Number(level[1])!==heading)continue
      }
      const {label,kind}=tokens[key]
      const line=document.createElement('div')
      root.append(line)
      line.className='option '+kind
      const v=value(key)
      if(kind==='color'){
        line.innerHTML=`<button class="color-field" title="${group}.${key}">
          <i class="dot" data-resolved="${key}" style="--color:${resolved(key)}"></i>
          <span>${label}</span>
          <small>${sourceKind(v)==='alias'?icon('link'):sourceKind(v)==='mix'?icon('contrast'):''}${resolved(key).toUpperCase()}</small>
        </button>${resetButton(key)}`
        line.querySelector('.color-field').onclick=()=>{openToken=key;draw(true)}
        continue
      }
      line.innerHTML=`<div class="row"><span title="${group}.${key}">${label}</span>${resetButton(key)}</div>`
      if(kind==='font'){
        fontControls(line,key,v)
      }else if(kind==='motif'){
        const menu=document.createElement('select')
        menu.setAttribute('aria-label',label)
        for(const [id,name] of Object.entries(motifs))menu.add(new Option(name,id,false,id===v))
        menu.onchange=()=>setToken(key,menu.value)
        line.append(menu)
      }else if(kind==='underline'){
        line.insertAdjacentHTML('beforeend',`<div class="line-styles">${Object.entries(decoration).map(([style,name])=>`<button style="text-decoration-style:${style}" aria-pressed="${style===v}" data-style="${style}">${name}</button>`).join('')}</div>`)
        for(const el of line.querySelectorAll('[data-style]'))el.onclick=()=>{setToken(key,el.dataset.style);draw()}
      }else if(kind==='shadow'||kind==='padding'){
        const labels=kind==='shadow'?{y:'偏移',blur:'模糊',light:'浅色',dark:'深色'}:key==='table-padding'?['上下','左右']:['上','下']
        for(const [field,name] of Object.entries(labels)){
          const opacity=['light','dark'].includes(field)
          slider(line,v[field],kind==='shadow'?schema.$defs.shadow.properties[field]:schema.$defs.padding.items,opacity?'percent':'inset',
            name,(n,merge)=>{
              const next=structuredClone(value(key))
              next[field]=n
              setToken(key,next,merge)
            },name)
        }
      }else slider(line,v,schema.$defs[kind],kind,label,(n,merge)=>setToken(key,n,merge))
    }
    for(const b of $$('[data-level]'))b.onclick=()=>{heading=Number(b.dataset.level);draw();locate(group,heading)}
    wireReset()
  }
  function fontControls(line,key,v){
    const family=fonts=>fonts.map(f=>f.includes(' ')?`'${f}'`:f).join(',')
    line.insertAdjacentHTML('beforeend',`
      <div class="font-samples">${allFonts.map(([name,fonts],i)=>`<button aria-pressed="${fonts[0]===v[0]}" style="font-family:${family(fonts)}" data-font="${i}"><b>永 Aa</b>${name}</button>`).join('')}</div>
      <input class="font-stack" aria-label="自定义字体栈" title="按优先级填入字体名称，用逗号隔开" value="${esc(v.join(', '))}">`)
    for(const b of line.querySelectorAll('button[data-font]'))b.onclick=()=>{setToken(key,allFonts[b.dataset.font][1]);draw()}
    const input=line.querySelector('input')
    input.onkeydown=e=>{if(e.key==='Enter')input.blur()}
    input.onchange=()=>{
      const fonts=input.value.split(/[,，]/).map(f=>f.trim())
      if(fonts.length>schema.$defs.font.maxItems||fonts.some(f=>!new RegExp(schema.$defs.font.items.pattern).test(f))){
        notify('请填入有效字体名称，最多 12 个，用逗号分隔')
      }else setToken(key,fonts)
      draw()
    }
  }
  function slider(line,v,range,kind,label,change,prefix=''){
    const {minimum:min=range.enum?.[0],maximum:max=range.enum?.at(-1)}=range
    const step=({weight:100,leading:.01,tracking:.001,stroke:.001})[kind]??1
    const unit=({weight:'',leading:'×',tracking:'em',stroke:'em',percent:'%'})[kind]??'px'
    const row=document.createElement('div')
    row.className='range'
    const attrs=`min="${min}" max="${max}" step="${step}" value="${v}" aria-label="${label}"`
    row.innerHTML=`${prefix?'<span>'+prefix+'</span>':''}<input type="range" ${attrs}>
      <label><input type="number" ${attrs}>${unit}</label>`
    line.append(row)
    const [track,field]=row.querySelectorAll('input')
    const paint=()=>track.style.setProperty('--position',((track.value-min)/(max-min))*100+'%')
    paint()
    let merge=track
    track.onpointerdown=()=>{merge=Symbol()}
    track.oninput=()=>{field.value=track.value;paint();change(+track.value,merge)}
    let initial=v
    field.onfocus=()=>{initial=+field.value}
    field.oninput=()=>{
      if(!field.value||!field.validity.valid)return
      track.value=field.value
      change(+field.value,field)
      paint()
    }
    field.onkeydown=e=>{if(e.key==='Enter')field.blur()}
    field.onblur=()=>{
      if(!field.value||!field.validity.valid){
        notify(`取值范围 ${min} – ${max}，步长 ${step}`)
        if(+track.value!==initial){
          track.value=initial
          change(initial,field)
          paint()
        }
      }
      field.value=track.value
    }
  }
  function colorDetail(key){
    const v=value(key),kind=sourceKind(v)
    const {group,label}=tokens[key]
    const update=next=>{setToken(key,next);draw()}
    function menu(text,current,change,transparent=false){
      const colors=Object.entries(state.theme.palette).map(([k,c])=>['{palette.'+k+'}',c.name+' · '+k])
      const aliases=entries.filter(([k,t])=>k!==key&&t.kind==='color').map(([k,t])=>[tokenRef(k),groups[t.group]+' · '+t.label])
      const options=list=>list.map(([id,name])=>`<option value="${id}" ${current===id?'selected':''}>${esc(name)}</option>`).join('')
      const row=document.createElement('label')
      row.className='inline-select'
      row.innerHTML=`${text}<select>${transparent?'<option value="">透明</option>':''}<optgroup label="主题色板">${options(colors)}</optgroup><optgroup label="组件颜色">${options(aliases)}</optgroup></select>`
      $('#detail').append(row)
      row.querySelector('select').onchange=e=>change(e.target.value)
    }
    panel.innerHTML=`
      <div class="row detail-title">${button('back','返回','back')}<h3>${groups[group]} · ${label}</h3>${resetButton(key)}</div>
      <div class="segmented kinds">${[['direct','独立色'],['alias','引用'],['mix','混色']].map(([mode,name])=>`<button data-kind="${mode}" aria-pressed="${kind===mode}">${name}</button>`).join('')}</div>
      <div id="detail"></div>`
    $('#back').onclick=()=>{openToken=null;draw();$('[data-resolved="'+key+'"]').scrollIntoView({block:'center'})}
    wireReset()
    const direct=()=>({light:state.values.light[key].slice(0,7),dark:state.values.dark[key].slice(0,7)})
    for(const b of $$('[data-kind]'))b.onclick=()=>{
      const next=b.dataset.kind
      if(kind===next)return
      update(next==='direct'?direct():next==='alias'?v.mix??'{palette.accent}':{mix:kind==='alias'?v:'{palette.accent}',percent:25})
    }
    if(kind==='direct'){
      mountPicker($('#detail'),resolved(key),(hex,merge)=>setToken(key,{...direct(),[state.mode]:hex},merge),notify)
    }else{
      if(kind==='alias')menu('引用颜色',v,update)
      else{
        menu('源色',v.mix,mix=>update({...v,mix}))
        menu('底色',v.with,c=>{const next={...v};if(c)next.with=c;else delete next.with;update(next)},true)
        for(const [field,name] of [['percent','浅色'],['darkPercent','深色']]){
          slider($('#detail'),v[field]??v.percent,schema.$defs.percent,'percent',name+'比例',(n,m)=>{
            const old=value(key)
            setToken(key,{...old,darkPercent:old.darkPercent??old.percent,[field]:n},m)
            sample()
          },name)
        }
      }
      const sample=()=>{
        $('.color-result').innerHTML=['light','dark'].map(m=>`<div>${dot(state.values[m][key])}${m==='light'?'浅色':'深色'}<code>${state.values[m][key]}</code></div>`).join('')
      }
      $('#detail').insertAdjacentHTML('beforeend','<div class="color-result"></div>')
      sample()
    }
  }

  return {
    draw,
    tab(tab){state.tab=tab;openToken=null;draw(true)},
    inspect(group,level){
      const tab=typeGroups.includes(group)?'type':'parts'
      active[tab]=group
      if(level)heading=level
      return tab
    }
  }
}
