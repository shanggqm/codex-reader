import {tokens} from './design-tokens.mjs'

const generic=new Set(['system-ui','serif','sans-serif','monospace','ui-serif','ui-monospace','ui-sans-serif','cursive','fantasy'])
const modes=['light','dark']
function cssValue(kind,v,mode){
  switch(kind){
    case 'weight':case 'leading':case 'motif':case 'underline':return String(v)
    case 'stroke':case 'tracking':return v+'em'
    case 'padding':return v.map(n=>n+'px').join(' ')
    case 'percent':return v+'%'
    case 'shadow':return '0 '+v.y+'px '+v.blur+'px rgb(0 0 0 / '+v[mode]+'%)'
    case 'font':return v.map(name=>generic.has(name)?name:'"'+name+'"').join(', ')
    default:return v+'px'
  }
}
function mix(a,b,amount){
  // Interpolate in sRGB with premultiplied alpha. Omitted second color = transparent.
  const rgba=hex=>[0,2,4,6].map(i=>parseInt(hex.slice(1+i,3+i)||'ff',16))
  const x=rgba(a), y=rgba(b), alpha=x[3]*amount+y[3]*(1-amount)
  const out=x.slice(0,3).map((v,i)=>alpha?(v*x[3]*amount+y[i]*y[3]*(1-amount))/alpha:0)
  if(Math.round(alpha)<255)out.push(alpha)
  return '#'+out.map(n=>Math.round(n).toString(16).padStart(2,'0')).join('')
}
// Shared by the compiler and the browser's live preview. The caller validates the input shape.
export function resolveValues(theme){
  const values={}
  for(const [key,t] of Object.entries(tokens))values[key]=theme.tokens?.[t.group]?.[key]??t.value
  const result={light:{},dark:{}}
  for(const mode of modes){
    const done=result[mode], visiting=new Set()
    function alias(value){
      const [group,key]=value.slice(1,-1).split('.')
      if(group==='palette'&&Object.hasOwn(theme.palette,key))return theme.palette[key][mode]
      if(!Object.hasOwn(tokens,key)||tokens[key].group!==group||tokens[key].kind!=='color')
        throw Error(theme.id+' 无效颜色引用 '+[...visiting,value].join(' → '))
      return resolveKey(key)
    }
    function color(v){
      if(typeof v==='string')return v.startsWith('#')?v:alias(v)
      if(!v.mix)return v[mode]
      const amount=mode==='dark'?v.darkPercent??v.percent:v.percent
      return mix(alias(v.mix),v.with?alias(v.with):'#00000000',amount/100)
    }
    function resolveKey(key){
      if(Object.hasOwn(done,key))return done[key]
      if(visiting.has(key))throw Error(theme.id+' 循环引用 '+[...visiting,key].join(' → '))
      visiting.add(key)
      const {kind}=tokens[key]
      done[key]=kind==='color'?color(values[key]):cssValue(kind,values[key],mode)
      visiting.delete(key)
      return done[key]
    }
    for(const key of Object.keys(tokens))resolveKey(key)
  }
  return result
}
