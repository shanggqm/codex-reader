import assert from 'node:assert/strict'
import test from 'node:test'
import {tokens} from './design-tokens.mjs'
import {readTheme,resolveTheme,styleFor} from './theme.mjs'
import {analyze,audit,combine,extractIntentColors,generate,matchIntent,styles,traitsFor,vary} from './editor/engine.mjs'
import {contrast} from './editor/colors.mjs'

const cards=styles.map(({id})=>generate({id}))
const traits=Object.keys(styles[0].traits)
const family=new Set(['ink','alpine','orbit','garden','dune','tide'])
const groups=['palette','typography','code']
const syntax=Object.keys(tokens).filter(key=>tokens[key].group==='syntax')

function readable(theme){
  const compiled=resolveTheme(theme)
  const report=audit(theme)
  assert.equal(report.ok,true,theme.id+' '+JSON.stringify(report.issues))
  assert.ok(report.minimum>=4.5)
  for(const mode of ['light','dark']){
    const v=compiled[mode]
    assert.equal(Object.keys(v).length,Object.keys(tokens).length)
    assert.ok(contrast(v.body,v.paper)>=4.5)
    for(const slot of syntax)assert.ok(contrast(v[slot],v['code-bg'])>=4.5)
  }
  return compiled
}

test('24 个原型的版式、颜色各有差异，全部可以编译到 v1 样式',()=>{
  assert.equal(styles.length,24)
  assert.equal(new Set(styles.map(s=>s.id)).size,styles.length)
  assert.deepEqual(new Set(styles.map(s=>s.family)),family)
  for(const f of family)assert.equal(styles.filter(s=>s.family===f).length,4)
  assert.deepEqual(cards.slice(0,3).map(c=>c.zh),['茶烟入墨','雪山来信','星夜航行'])
  const typeStyles=new Set()
  for(const card of cards){
    const compiled=readable(card)
    const day=compiled.light
    typeStyles.add(JSON.stringify([card.tokens.typography,card.tokens.headings]))
    assert.match(styleFor(compiled),/--cr-heading-font:/)
    assert.equal(new Set(syntax.map(k=>day[k])).size,9)
    for(let i=1;i<=6;i++){
      const [top,bottom]=card.tokens.headings['pad'+i]
      assert.ok(top>=1.5*bottom)
      if(i>1)assert.ok(parseInt(day['h'+i])<parseInt(day['h'+(i-1)]))
    }
  }
  assert.equal(typeStyles.size,cards.length)
})

test('种子控制排版与颜色，极端图片和用户偏好仍保持明暗可读',()=>{
  const palettes=[['#ffffff'],['#000000'],['#ffff00','#0000ff','#ff0000'],
    ['#d4d4d4','#d8d8d8','#dadada'],['#ff00ee','#faff10','#03f6b6','#dedede']]
  for(const {id} of styles){
    const ids=new Set()
    for(let i=0;i<palettes.length;i++){
      const options={id,seed:22+i,colors:palettes[i],traits:Object.fromEntries(traits.map((k,n)=>[k,(i+n)%2]))}
      const result=generate(options)
      assert.deepEqual(generate(structuredClone(options)),result)
      assert.ok(Object.values(traitsFor(options)).every(n=>n>=0&&n<=1))
      readable(result)
      ids.add(result.id)
    }
    assert.equal(ids.size,palettes.length)
  }
  const hostile=['#FFF','red','url(bad)',';','',false,{}]
  assert.deepEqual(generate({id:'ink',colors:hostile}),cards[0])
  const palette=generate({id:'ink',colors:['#8e141a','#4e8be6','#fffdec','#101010']}).palette
  assert.equal(palette.accent.light,'#8e141a')
})

test('对比度检查覆盖标题与强调底纹、引用、表格、语法和图表实际背景',()=>{
  const bad=structuredClone(cards[0])
  bad.tokens.headings['heading-mark']={mix:'{text.heading}',percent:100}
  bad.tokens.emphasis['strong-mark']={mix:'{emphasis.strong}',percent:100}
  bad.tokens.table.stripe='{text.body}'
  bad.tokens.quote.quote='{quote.quote-bg}'
  bad.tokens.syntax.key='{code.code-bg}'
  bad.tokens.diagram['diagram-blue-wash']='{diagram.diagram-ink}'
  const report=audit(bad)
  assert.equal(report.ok,false)
  assert.equal(report.minimum,1)
  for(const background of ['heading-mark','strong-mark','stripe','quote-bg','code-bg','diagram-blue-wash']){
    for(const mode of ['light','dark'])assert.ok(report.issues.some(i=>i.mode===mode&&i.background===background&&i.ratio===1))
  }
})

test('融合可整组继承，也能在不同代码底色、字体与字号之间插值',()=>{
  const [a,b]=structuredClone(cards)
  const original=JSON.stringify([a,b])
  assert.deepEqual(combine(a,b,{palette:0,typography:0,code:0}),a)
  assert.deepEqual(combine(a,b,{palette:1,typography:1,code:1}),b)
  const mixed=combine(a,b,{palette:0,typography:1,code:1})
  assert.deepEqual(mixed.palette,a.palette)
  assert.deepEqual(mixed.tokens.typography,b.tokens.typography)
  assert.deepEqual(mixed.tokens.code,b.tokens.code)
  assert.deepEqual(mixed.tokens.syntax,b.tokens.syntax)
  assert.equal(combine(a,b).tokens.typography['body-size'],17)
  for(const [i,left] of cards.entries()){
    const right=cards[(i+1)%cards.length]
    for(const code of [.1,.49,.5,.9])readable(combine(left,right,{palette:.4,typography:.75,code}))
  }
  assert.equal(JSON.stringify([a,b]),original)
})

test('融合自定义主题处理跨组环路、单边色样与缺省覆盖',()=>{
  const a=readTheme('spring-breeze'),b=readTheme('misty-jiangnan')
  a.tokens.text.body='{emphasis.strong}'
  b.tokens.emphasis.strong='{text.body}'
  resolveTheme(a)
  resolveTheme(b)
  const c=combine(a,b,{palette:0,typography:1,code:1})
  assert.ok(!c.palette.seal)
  readable(c)
  const d=readTheme('river-moon')
  delete d.tokens
  readable(combine(d,b))
  readable(vary(d,{seed:1234}))
  d.id='ink-custom'
  const custom=vary(d,{seed:1234,locks:['typography']})
  assert.equal(custom.tokens.typography,undefined)
  assert.doesNotMatch(custom.description,/undefined/)
  readable(custom)
})

test('相似主题按组锁定，重抽不修改父主题',()=>{
  for(const a of [...cards,readTheme('misty-jiangnan')]){
    const copy=structuredClone(a)
    for(const locks of [[],['typography'],['palette'],['code'],['palette','code'],groups]){
      const options={seed:83,locks}
      const result=vary(a,options)
      readable(result)
      assert.deepEqual(result,vary(a,options))
      if(locks.includes('palette'))assert.deepEqual(result.palette,a.palette)
      if(locks.includes('typography'))assert.deepEqual(result.tokens.typography,a.tokens.typography)
      if(locks.includes('code')){
        assert.deepEqual(result.tokens.code,a.tokens.code)
        assert.deepEqual(result.tokens.syntax,a.tokens.syntax)
      }
    }
    assert.deepEqual(a,copy)
  }
})

test('文稿只保留数值特征，围栏中的标题和表格不会污染统计',()=>{
  const input=['# 文稿','正文一行','正文换行','','> 引用','','- A','- B','','![图](PRIVATE_URL)',
    '|甲|乙|丙|丁|戊|己|','|-|-|-|-|-|-|','|1|2|3|4|5|6|','',
    '~~~~js','# PRIVATE_MESSAGE','~~~','|A|B|','|--|--|','~~~~'].join('\r\n')
  const stats=analyze(input)
  assert.ok(Object.values(stats).every(v=>Number.isFinite(v)&&v>=0))
  assert.equal(stats.headings,1)
  assert.equal(stats.tables,1)
  assert.equal(stats.columns,6)
  assert.equal(stats.codeBlocks,1)
  assert.equal(stats.lists,2)
  assert.equal(stats.quotes,1)
  assert.equal(stats.images,1)
  assert.equal(stats.paragraphs,1)
  assert.ok(stats.cjkRatio>0&&stats.cjkRatio<=1)
  assert.ok(stats.codeRatio>0&&stats.codeRatio<1)
  assert.ok(Object.values(analyze('')).every(v=>v===0))
  const technical=generate({id:'alpine',stats:{...stats,codeRatio:.5}})
  assert.ok(technical.tokens.table['table-column-min']<cards[1].tokens.table['table-column-min'])
  assert.ok(technical.tokens.code['code-size']>cards[1].tokens.code['code-size'])
})

test('本地理解色温、字形与密度意图，无匹配时不虚构偏好',()=>{
  assert.deepEqual(matchIntent(''),{ids:[],traits:{}})
  const kyoto=matchIntent('在京都旧书店里，借一盏暖黄台灯读书。')
  assert.equal(kyoto.ids[0],'kyoto')
  assert.ok(kyoto.traits.warmth>.5&&kyoto.traits.classical>.5)
  const alpine=matchIntent('冰蓝色技术文档，紧凑的无衬线，层级鲜明')
  assert.equal(alpine.ids[0],'alpine')
  assert.ok(alpine.traits.classical<.5&&alpine.traits.density>.5)
  assert.equal(matchIntent('深夜航船，像古老的星图').ids[0],'orbit')
  assert.equal(matchIntent('深色赛博朋克').ids[0],'pulsar')
  assert.deepEqual(extractIntentColors('米白纸面，酒红为主，用墨绿点缀'),['#842136','#144334','#fbf6e9'])
  assert.deepEqual(extractIntentColors('不要棕色，#abc + #ABCDEF'),['#aabbcc','#abcdef'])
})
