import test from 'node:test'
import assert from 'node:assert/strict'
import {colorPlans,contrast,fromHSV,hsv} from './editor/colors.mjs'
import {readTheme,resolveTheme} from './theme.mjs'

test('HSV 取色保留灰度色相，所有色相区间可往返 RGB',()=>{
  for(const color of ['#ffffff','#000000','#0066cc','#25695f','#ef4c00','#95b2f3','#808080'])
    assert.equal(fromHSV(hsv(color)),color)
  for(let h=0;h<=360;h++){
    const hex=fromHSV({h,s:.82,v:.68})
    assert.equal(fromHSV(hsv(hex)),hex)
  }
  assert.equal(hsv('#eeeeee',171).h,171)
  assert.equal(fromHSV({h:360,s:1,v:1}),'#ff0000')
})

test('文字对比度计算包含透明混色',()=>{
  assert.equal(contrast('#000000','#ffffff'),21)
  assert.equal(contrast('#ffffff','#000000'),21)
  assert.equal(contrast('#00000000','#ffffff'),1)
  assert.equal(contrast('#00000080','#ffffff'),contrast('#7f7f7f','#ffffff'))
})

test('生成配色适配两种外观、保留其他色样和变量，整圈色相下文字清晰',()=>{
  for(let h=0;h<360;h+=5){
    const plans=colorPlans(fromHSV({h,s:.85,v:.75}))
    assert.equal(plans.length,4)
    for(const {palette} of plans){
      for(const mode of ['light','dark']){
        for(const k of ['ink','muted','title','accent'])
          assert.ok(contrast(palette[k][mode],palette.paper[mode])>=4.5,mode+' '+h+' '+k)
      }
    }
  }
  const base=readTheme('misty-jiangnan')
  for(const {palette} of colorPlans(base.palette.accent.light)){
    const copy=structuredClone(base)
    for(const [k,colors] of Object.entries(palette))Object.assign(copy.palette[k],colors)
    const theme=resolveTheme(copy)
    assert.deepEqual(theme.palette.seal,base.palette.seal)
    for(const mode of ['light','dark']){
      assert.equal(theme[mode].body,palette.ink[mode])
      assert.equal(theme[mode].strong,base.palette.seal[mode])
    }
  }
})
