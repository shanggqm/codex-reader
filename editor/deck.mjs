import {styles,generate,vary,combine,matchIntent,traitsFor,extractIntentColors} from './engine.mjs'
import {resolveValues} from '../theme-values.mjs'

export const axes=Object.keys(styles[0].traits)
const clamp=v=>Math.max(0,Math.min(1,v))
const avg=(a,b,t)=>t===1?b:a+(b-a)*t
export const styleOf=id=>styles.find(s=>s.id===id)??styles[0]
const distance=(a,b)=>Math.sqrt(axes.reduce((sum,k)=>sum+(a[k]-b[k])**2,0)/axes.length)
const mixTraits=(a,b,t)=>Object.fromEntries(axes.map(k=>[k,avg(a[k],b[k]??a[k],t)]))
export function digest(text){
  let hash=2166136261
  for(const c of text)hash=Math.imul(hash^c.codePointAt(0),16777619)
  return hash>>>0
}
export const keyOf=card=>digest(JSON.stringify(card.theme)).toString(36)
export function makeCard(id,seed=0,options={}){
  const style=styleOf(id)
  const traits=options.traits
  const theme=generate({id:style.id,seed,traits,stats:options.stats,colors:options.colors})
  if(options.meta){
    const {zh,en,description}=options.meta
    Object.assign(theme,{zh,en,description})
  }
  const mode=options.mode??(style.family==='orbit'?'dark':'light')
  return {theme,styleId:style.id,traits:traitsFor({id:style.id,seed,traits}),seed,mode}
}
export function localCard(theme){
  const v=resolveValues(theme).light
  const traits={
    warmth:clamp(.5+(parseInt(v.paper.slice(1,3),16)-parseInt(v.paper.slice(5,7),16))/40),
    density:clamp((2.2-Number(v.leading))/.7),
    ornament:Number.parseFloat(v.mark1)/100,
    classical:/song|kai|宋|楷|book|georgia/i.test(v['body-font'])?.86:.16,
    contrast:.68
  }
  const closest=styles.find(s=>s.id===theme.id.split('-')[0])??
    styles.reduce((a,b)=>distance(traits,a.traits)<distance(traits,b.traits)?a:b)
  return {theme,styleId:closest.id,traits,mode:closest.family==='orbit'?'dark':'light',origin:'local'}
}

// Keep deliberate choices only. A page view or an accidental skip has no influence.
export function preference(favorites,votes){
  const weighted=[
    ...favorites.map(card=>({traits:card.traits,weight:3})),
    ...votes.map((vote,i)=>({traits:vote.traits,weight:vote.weight*.9**(votes.length-i-1)}))
  ]
  if(!weighted.length)return {}
  const total=weighted.reduce((s,x)=>s+x.weight,0)
  return Object.fromEntries(axes.map(k=>[k,clamp(weighted.reduce((s,x)=>s+x.traits[k]*x.weight,0)/total)]))
}
function random(seed){
  let x=seed>>>0
  return ()=>{
    x=(Math.imul(1664525,x)+1013904223)>>>0
    return x/4294967296
  }
}
export function deal(seed,preferences,stats,recent=[]){
  const rng=random(seed)
  const personal=Number.isFinite(preferences.warmth)
  const center=personal?preferences:styles[Math.floor(rng()*styles.length)].traits
  const chosen=[]
  // Regions around the taste profile: recognition, a small detour, exploration.
  for(const target of [.06,.30,.56]){
    const options=styles.filter(s=>!chosen.some(p=>p.family===s.family))
    const scored=options.map(s=>{
      const d=distance(center,s.traits)
      const repeated=recent.indexOf(s.id)
      const penalty=repeated<0?0:repeated<3?.7:.24
      const utility=stats.codeRatio>.3||stats.columns>=5?s.traits.density*.09:0
      return {s,loss:Math.abs(target-d)+penalty+rng()*.14-utility}
    })
    chosen.push(scored.sort((a,b)=>a.loss-b.loss)[0].s)
  }
  return chosen.map((s,i)=>makeCard(s.id,(seed+i)>>>0,{stats,
    traits:personal?mixTraits(s.traits,center,[.35,.1,0][i]):s.traits}))
}
export function inspired({prompt='',colors=[],ideas,stats,seed}){
  const {ids,traits}=matchIntent(prompt)
  const mode=/暗色|深色|深夜|午夜|暗黑|夜间|夜读|dark|night/i.test(prompt)?'dark':
    /亮色|浅色|白天|昼|light/i.test(prompt)?'light':undefined
  if(ideas)return ideas.map((meta,i)=>makeCard(meta.id,seed+i,{stats,mode,meta,traits:meta.traits,colors:meta.colors}))
  if(!colors.length)colors=extractIntentColors(prompt)
  const ranked=styles.map(s=>{
    const request=ids.indexOf(s.id)
    const fit=distance(s.traits,{...s.traits,...traits})
    const score=(request===-1?0:1/(request+1))-fit+digest(s.id+seed)/2**32*.2
    return {s,score}
  }).sort((a,b)=>b.score-a.score)
  const ordered=ranked.map(r=>r.s)
  const picks=[ordered[0]]
  while(picks.length<3){
    const remaining=ordered.filter(s=>!picks.some(p=>p.family===s.family))
    picks.push(remaining[0])
  }
  return picks.map((s,i)=>makeCard(s.id,seed+i,{stats,mode,colors,traits:mixTraits(s.traits,traits,[1,.85,.62][i])}))
}
export function variations(card,locks,stats,seed){
  const rng=random(seed)
  return [0,1,2].map(i=>{
    const traits={...card.traits}
    const keys=[['warmth','contrast'],['density','classical'],['ornament','contrast']][i]
    for(const key of keys)traits[key]=clamp(traits[key]+(traits[key]>.5?-1:1)*(.18+rng()*.3))
    const theme=vary(card.theme,{seed:seed+i,locks,traits,stats})
    const actual=traitsFor({id:theme.id.split('-')[0],seed:seed+i,traits})
    for(const k of axes)if(locks.includes(traitGroup(k)))actual[k]=card.traits[k]
    return {...card,theme,origin:'variation',parents:[card.theme.zh],traits:actual,seed:seed+i,
      showCode:locks.includes('palette')&&locks.includes('typography')}
  })
}
const traitGroup=k=>['warmth','contrast'].includes(k)?'palette':'typography'
export function fusion(a,b,ratio){
  const head=ratio.palette>.5?b:a
  const traits=Object.fromEntries(axes.map(k=>[k,avg(a.traits[k],b.traits[k],ratio[traitGroup(k)])]))
  return {...head,theme:combine(a.theme,b.theme,ratio),traits,showCode:false,
    origin:'fusion',parents:[a.theme.zh,b.theme.zh],ratio}
}

// Weighted quantization of local pixels. Separate hue clusters before refining
// their means, so a small area of high-chroma ink can survive a large sky.
export function extractColors(rgba){
  const bins=new Map()
  for(let i=0;i<rgba.length;i+=4){
    const [r,g,b,a]=rgba.subarray(i,i+4)
    if(a<128)continue
    const bucket=(r>>4)*256+(g>>4)*16+(b>>4)
    let p=bins.get(bucket)
    if(!p){p=[0,0,0,0];bins.set(bucket,p)}
    p[0]+=r;p[1]+=g;p[2]+=b;p[3]++
  }
  if(!bins.size)throw Error('图片没有可见颜色，请换一张')
  const data=[...bins.values()].map(([r,g,b,n])=>[r/n,g/n,b/n,n]).sort((a,b)=>b[3]-a[3])
  const d=(x,y)=>(x[0]-y[0])**2+(x[1]-y[1])**2+(x[2]-y[2])**2
  let centers=[data[0]]
  while(centers.length<Math.min(6,data.length)){
    let best=0,selected
    for(const v of data){
      const score=Math.min(...centers.map(c=>d(v,c)))*Math.sqrt(v[3])
      if(score>best){best=score;selected=v}
    }
    if(!selected)break
    centers.push(selected)
  }
  for(let i=0;i<6;i++){
    const sums=centers.map(()=>[0,0,0,0])
    for(const p of data){
      const idx=centers.reduce((k,v,j)=>d(p,v)<d(p,centers[k])?j:k,0)
      const acc=sums[idx]
      for(let j=0;j<3;j++)acc[j]+=p[j]*p[3]
      acc[3]+=p[3]
    }
    centers=sums.filter(p=>p[3]).map(([r,g,b,n])=>[r/n,g/n,b/n,n])
  }
  const weight=p=>(Math.max(...p.slice(0,3))-Math.min(...p.slice(0,3))+15)*Math.sqrt(p[3])
  return centers.sort((a,b)=>weight(b)-weight(a)).map(p=>'#'+p.slice(0,3).map(v=>Math.round(v).toString(16).padStart(2,'0')).join(''))
}
