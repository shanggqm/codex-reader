import assert from 'node:assert/strict'
import test from 'node:test'
import {resolveTheme,readTheme} from './theme.mjs'
import {styles,analyze,audit,generate} from './editor/engine.mjs'
import {axes,deal,extractColors,fusion,inspired,keyOf,localCard,makeCard,preference,styleOf,variations} from './editor/deck.mjs'

const stats=analyze('# 私人文稿\n\n仅在浏览器里用来试读的文字。')
const first=styles.slice(0,3).map(s=>makeCard(s.id))
function proof(cards){
  assert.equal(cards.length,3)
  assert.equal(new Set(cards.map(keyOf)).size,3)
  for(const card of cards){
    assert.ok(audit(card.theme).ok)
    resolveTheme(card.theme)
    assert.doesNotMatch(JSON.stringify(card),/私人文稿|仅在浏览器里/)
    for(const k of axes)assert.ok(card.traits[k]>=0&&card.traits[k]<=1)
  }
}

test('固定原型和种子可复现，每次发出三个不同系列，近期看过的原型降权',()=>{
  for(const c of first)assert.deepEqual(c.theme,generate({id:c.styleId}))
  assert.deepEqual(first.map(c=>c.mode),['light','light','dark'])
  const recent=first.map(c=>c.styleId)
  const prefs=preference([first[0]],[])
  for(let seed=1;seed<=12;seed++){
    const cards=deal(seed,prefs,stats,recent)
    assert.deepEqual(cards,deal(seed,prefs,stats,recent))
    proof(cards)
    assert.equal(new Set(cards.map(c=>styleOf(c.styleId).family)).size,3)
    assert.ok(cards.every(c=>!recent.includes(c.styleId)))
  }
})

test('偏好只取主动选择，收藏影响更强，旧记录随新选择衰减',()=>{
  const [warm,cool]=first
  assert.deepEqual(preference([],[]),{})
  const a={traits:warm.traits,weight:1},b={traits:cool.traits,weight:1}
  const mixed=preference([],[a,b])
  assert.ok(mixed.warmth<preference([],[b,a]).warmth)
  assert.ok(mixed.warmth<preference([warm],[b]).warmth)
  assert.ok(mixed.warmth>preference([cool],[a]).warmth)
  assert.ok(axes.every(k=>Number.isFinite(localCard(readTheme('misty-jiangnan')).traits[k])))
})

test('离线文字、图片与 Codex 共用排版及颜色约束，图片颜色优先',()=>{
  const request={prompt:'深夜星图，酒红主色',seed:57,stats}
  const byText=inspired(request)
  proof(byText)
  assert.equal(byText[0].styleId,'orbit')
  assert.ok(byText.every(c=>c.mode==='dark'&&c.theme.palette.accent.light==='#842136'))
  const byPhoto=inspired({...request,colors:['#235645']})
  proof(byPhoto)
  assert.equal(byPhoto[0].theme.palette.accent.light,'#235645')
  const ideas=first.map(({styleId,traits},i)=>({id:styleId,traits,zh:'设想'+i,en:'Idea '+i,
    description:'适合细读的主题。',colors:['#fcff00','#ffcc00','#ffffff']}))
  const directed=inspired({...request,ideas})
  proof(directed)
  assert.deepEqual(directed.map(c=>c.theme.zh),ideas.map(s=>s.zh))
})

test('本地取色忽略透明背景，保留小面积主色，同一图片可复现',()=>{
  const transparent=[255,0,0,0]
  const buffer=new Uint8ClampedArray([...transparent,...Array(80).fill([240,240,240,255]).flat(),155,24,36,255])
  assert.deepEqual(extractColors(buffer),['#9b1824','#f0f0f0'])
  assert.throws(()=>extractColors(new Uint8ClampedArray(transparent)),/没有可见颜色/)
  const photo=Uint8ClampedArray.from({length:20000},(_,i)=>(i*7+i**2)%256)
  const colors=extractColors(photo)
  assert.equal(colors.length,6)
  assert.deepEqual(colors,extractColors(photo))
})

test('锁定和融合继承对应维度的偏好，来源信息留在卡片里',()=>{
  const [a,b]=first
  const original=structuredClone(first)
  const cards=variations(a,['typography'],stats,70)
  proof(cards)
  for(const c of cards){
    assert.deepEqual(c.theme.tokens.typography,a.theme.tokens.typography)
    assert.equal(c.traits.density,a.traits.density)
    assert.deepEqual(c.parents,[a.theme.zh])
  }
  const result=fusion(a,b,{palette:0,typography:1,code:.4})
  resolveTheme(result.theme)
  assert.equal(result.traits.warmth,a.traits.warmth)
  assert.equal(result.traits.classical,b.traits.classical)
  assert.equal(result.theme.parents,undefined)
  assert.deepEqual(result.parents,[a.theme.zh,b.theme.zh])
  assert.deepEqual(first,original)
})

test('只重抽代码时可直接比较三种代码底色，正文和纸面保留',()=>{
  const a=first[0],cards=variations(a,['palette','typography'],stats,413)
  proof(cards)
  assert.equal(new Set(cards.map(c=>resolveTheme(c.theme).light['code-bg'])).size,3)
  for(const c of cards){
    assert.ok(c.showCode)
    assert.deepEqual(c.theme.palette,a.theme.palette)
    assert.deepEqual(c.theme.tokens.typography,a.theme.tokens.typography)
  }
})
