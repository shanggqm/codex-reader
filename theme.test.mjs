import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {schema,tokens,groups,bundledThemes as bundled} from './design-tokens.mjs'
import {card,compile,ids,loadTheme,readTheme,resolveTheme,exportTokens} from './theme.mjs'
const read=name=>fs.readFileSync(new URL(name,import.meta.url),'utf8')

test('主题架构、生成文件与所有变量保持一致',()=>{
  assert.deepEqual(JSON.parse(read('theme.schema.json')),schema)
  const themes=ids().map(loadTheme)
  const html=card(themes)
  assert.equal(html===read('swatches.html'),true,'请运行 node theme.mjs build 更新色谱')
  for(const name of ['horizontal','favicon']){
    const encoded=Buffer.from(read('landing/brand/'+name+'.svg')).toString('base64')
    assert.ok(html.includes('data:image/svg+xml;base64,'+encoded),'离线色谱缺少 '+name)
  }
  const all=read('preview.css')+read('diagrams.css')+read('highlight.js')+JSON.stringify(tokens)
  for(const [key,t] of Object.entries(tokens)){
    assert.ok(all.includes('--cr-'+key)||all.includes('{'+t.group+'.'+key+'}'),'未使用 '+key)
  }
  for(const t of themes){
    const css=compile(t.id)
    for(const k of Object.keys(tokens)){
      assert.ok(css.includes('--cr-'+k+': '),k)
      for(const m of ['light','dark'])assert.ok(t[m][k]&&!t[m][k].includes('undefined'),m+' '+k)
    }
    assert.equal(Object.keys(exportTokens(t).tokens).length,Object.keys(groups).length)
  }
  const theme=readTheme('spring-breeze')
  theme.tokens={}
  for(const [key,t] of Object.entries(tokens))(theme.tokens[t.group]??={})[key]=t.value
  resolveTheme(theme)
})
test('如沐春风保留字号、底色、行距和高亮',()=>{
  const t=loadTheme('spring-breeze')
  assert.deepEqual([t.light.body,t.light.paper,t.dark.body,t.dark.paper],['#333333','#fafafa','#d8d8dc','#1e1e20'])
  assert.deepEqual([t.light['body-size'],t.light.leading,t.light['paragraph-gap']],['16px','1.85','2px'])
  assert.deepEqual([1,2,3,4,5,6].map(n=>t.light['h'+n]),['34px','30px','26px','22px','18px','16px'])
  assert.equal(t.light['strong-style'],'wavy')
  assert.equal(t.light['code-bg'],'#1c1c1e')
})
test('六色最小主题、跨组别名、亮暗混色和覆盖',()=>{
  const t=readTheme('spring-breeze')
  delete t.tokens
  t.palette.accent.light='#ff0000'
  t.palette.accent.dark='#ffffff'
  const a=resolveTheme(t)
  assert.equal(a.light.link,'#ff0000')
  assert.equal(a.dark.anchor,'#ffffff')
  assert.equal(a.light['strong-mark'],'#ff000029')
  assert.equal(a.dark['strong-mark'],'#ffffff3d')
  t.tokens={links:{link:'#123456'},text:{marker:{mix:'{links.link}',percent:50,with:'{palette.accent}'}}}
  const b=resolveTheme(t)
  assert.equal(b.light.mail,'#123456')
  assert.equal(b.light.marker,'#891a2b')
  assert.equal(b.dark.marker,'#899aab')
})
test('阻止未知分组、拼写错误、缺色、越界和 CSS 注入',()=>{
  const base=readTheme('spring-breeze')
  for(const patch of [{version:2},{foo:'bar'},{zh:'a */ body { display:none } /*'},{id:'../foo'},
    {palette:{}},...[
      {unknown:{}},{text:{bodi:'#abcdef'}},{text:{body:'red;display:none'}},
      {text:{body:{light:'#aaaaaa'}}},{typography:{'body-font':['A; url(x)']}},
      {typography:{'page-padding':29}},{headings:{pad1:[5]}},{headings:{mark3:120}},
      {code:{'code-size':'16px'}},{syntax:{property:'#1234'}}
    ].map(tokens=>({tokens}))]){
    assert.throws(()=>resolveTheme({...base,...patch}),/格式错误/)
  }
  assert.throws(()=>resolveTheme(base,'another'),/文件名/)
  assert.throws(()=>loadTheme('../theme'),/主题 ID/)
})
test('拒绝悬空、非颜色、跨组循环引用和包含嵌套引用的混色环',()=>{
  const base=readTheme('spring-breeze')
  for(const link of ['{palette.foo}','{quote.paper}','{typography.body-size}','{palette.constructor}'])
    assert.throws(()=>resolveTheme({...base,tokens:{links:{link}}}),/无效颜色引用/)
  for(const body of ['{links.link}',{mix:'{links.link}',percent:30}]){
    assert.throws(()=>resolveTheme({...base,tokens:{text:{body},links:{link:'{text.body}'}}}),/循环引用/)
  }
})
function luminance(hex){
  assert.match(hex,/^#[0-9a-fA-F]{6}$/)
  const [r,g,b]=hex.slice(1).match(/../g).map(n=>parseInt(n,16)/255).map(v=>v<=0.04045?v/12.92:((v+.055)/1.055)**2.4)
  return .2126*r+.7152*g+.0722*b
}
test('内置主题的正文、链接、引用和九色语法保持可读',()=>{
  const syntax=Object.keys(tokens).filter(key=>tokens[key].group==='syntax')
  for(const id of bundled)for(const mode of ['light','dark']){
    const v=loadTheme(id)[mode]
    assert.equal(new Set(syntax.map(k=>v[k])).size,9)
    const checks={paper:['heading','body','secondary','list','link','local','mail','strong','strike','marker','anchor','hover','math-color'],
      table:['body'],'table-head':['table-title'],'inline-bg':['inline'],'code-bg':['code-fg',...syntax],'code-bar':['code-lang']}
    for(const kind of ['quote','note','tip','important','warning','caution'])checks[kind+'-bg']=['quote']
    for(const [bg,names] of Object.entries(checks))for(const k of names){
      const [a,b]=[luminance(v[bg]),luminance(v[k])].sort((a,b)=>a-b)
      assert.ok((b+.05)/(a+.05)>=4.5,[id,mode,k,bg].join(' '))
    }
  }
})
test('独立目录演练新建、切换、拒绝错误文件并恢复',()=>{
  const dir=fs.mkdtempSync(join(tmpdir(),'reader-theme-'))
  const run=(...args)=>spawnSync(process.execPath,['theme.mjs',...args],{cwd:dir,encoding:'utf8'})
  try{
    fs.mkdirSync(join(dir,'themes'))
    for(const name of ['theme.mjs','theme-values.mjs','design-tokens.mjs','preview.css','diagrams.css','themes/spring-breeze.json'])
      fs.writeFileSync(join(dir,name),read(name))
    fs.symlinkSync(new URL('node_modules',import.meta.url),join(dir,'node_modules'),'dir')
    const create=['new','test-ink','试墨','Ink Test']
    assert.equal(run(...create).status,0)
    assert.notEqual(run(...create).status,0)
    assert.equal(run('use','test-ink').status,0)
    const active=()=>fs.readFileSync(join(dir,'reader.css'),'utf8')
    const before=active()
    assert.ok(before.includes('Ink Test'))
    fs.writeFileSync(join(dir,'themes/test-ink.json'),'{}')
    assert.notEqual(run('use','test-ink').status,0)
    assert.equal(active()===before,true)
    assert.equal(run('use','spring-breeze').status,0)
    assert.equal(active()===compile('spring-breeze'),true)
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
