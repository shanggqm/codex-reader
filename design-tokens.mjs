// The dictionary owns the contract. Theme files supply a palette and overrides.
// Group keys are public JSON paths, leaf keys retain their --cr-* CSS names.
const range=(minimum,maximum,type='integer')=>({type,minimum,maximum})
const px=(min,max)=>range(min,max)
const pair=(item)=>({type:'array',items:item,minItems:2,maxItems:2})
const object=(properties,required=Object.keys(properties))=>({type:'object',properties,required,additionalProperties:false})
const ref=name=>({$ref:'#/$defs/'+name})
const hex={type:'string',pattern:'^#[a-fA-F0-9]{6}$'}
const alias={type:'string',pattern:'^\\{[a-z][a-z0-9-]*\\.[a-z][a-z0-9-]*\\}$'}
const percent=range(0,100)
const color={anyOf:[hex,alias,object({light:hex,dark:hex}),
  object({mix:alias,percent,darkPercent:percent,with:alias},['mix','percent'])]}
// Stable menu order. The source-only example is read-only in the editor too.
export const bundledThemes=['misty-jiangnan','spring-breeze','changan-drums','pine-dew','violet-stars','silent-snow','begonia-letter']
export const protectedThemes=[...bundledThemes,'river-moon']
export const motifs={plain:'默认',seal:'朱印云纹',pine:'山松新叶',orbit:'星轨',snow:'雪晶',blossom:'海棠花枝'}
const defs={
  motif:{enum:Object.keys(motifs)},
  color,
  font:{type:'array',minItems:1,maxItems:12,items:{type:'string',pattern:'^[a-zA-Z0-9一-鿿][a-zA-Z0-9一-鿿 ._-]{0,63}$'}},
  weight:{enum:[100,200,300,400,500,600,700,800,900]},
  size:px(10,80),gutter:px(30,160),inset:px(0,96),inlineInset:px(4,20),
  column:px(48,240),radius:px(0,36),leading:range(1,3,'number'),
  padding:pair(px(0,96)),percent,tracking:range(-0.04,0.25,'number'),
  stroke:range(0,0.08,'number'),underline:{enum:['wavy','solid','dotted','dashed','double']},
  shadow:object({y:px(0,8),blur:px(0,24),light:percent,dark:percent})
}
export const paletteLabels={paper:'纸色',ink:'正文',title:'标题',muted:'次要文字',accent:'主色',rule:'分隔线'}
const paletteEntry=object({name:{type:'string',minLength:1,maxLength:20,pattern:'\\S'},light:hex,dark:hex})
const groups={}
export const tokens={}
function group(id,title,items){
  groups[id]=title
  for(const [key,[label,kind,value]] of Object.entries(items)){
    if(Object.hasOwn(tokens,key)||!Object.hasOwn(defs,kind))throw Error('Token 定义错误 '+key)
    tokens[key]={group:id,label,kind,value}
  }
}
const c=(label,value,dark)=>[label,'color',dark?{light:value,dark}:value]
const mix=(mix,percent,withColor)=>({mix,percent,...(withColor?{with:withColor}:{})})
group('text','纸面与文字',{
  paper:c('纸色','{palette.paper}'),body:c('正文','{palette.ink}'),heading:c('标题','{palette.title}'),
  secondary:c('辅助文字','{palette.muted}'),list:c('列表','{text.body}'),marker:c('列表符号','{text.secondary}'),
  strike:c('删除线','{text.secondary}'),rule:c('分隔线','{palette.rule}')
})
group('links','链接',{
  link:c('网页','{palette.accent}'),local:c('文件','{links.link}'),anchor:c('页内跳转','{links.link}'),
  mail:c('邮箱','{links.link}'),hover:c('悬停','{links.link}')
})
group('typography','正文与版心',{
  'body-font':['正文字体栈','font',['PingFang SC','system-ui','sans-serif']],
  'body-size':['正文字号','size',16],'body-weight':['正文字重','weight',400],
  'list-weight':['列表字重','weight',500],leading:['正文行高倍数','leading',1.85],
  'paragraph-gap':['换段额外间距','inset',2],'page-padding':['两侧留白','gutter',40]
})
const heading={
  motif:['标题与正文装饰','motif','plain'],
  'heading-font':['标题字体栈','font',['PingFang SC','system-ui','sans-serif']],
  'heading-weight':['标题字重','weight',600],'heading-leading':['标题行高倍数','leading',1.4],
  'heading-tracking':['标题字距','tracking',0],'heading-mark':c('标题底纹',mix('{links.link}',22))
}
for(let i=1;i<=6;i++){
  heading['h'+i]=['H'+i+' 字号','size',Math.max(16,38-4*i)]
  heading['mark'+i]=['H'+i+' 底纹长度','percent',110-15*i]
  heading['pad'+i]=['H'+i+' 上下留白','padding',[28-3*i,14-2*i]]
}
group('headings','六级标题',heading)
group('emphasis','强调',{
  highlight:c('标记底色','#fff2ae','#685022'),
  strong:c('粗体','{text.heading}'),'strong-weight':['粗体字重','weight',600],
  'strong-mark':c('强调底纹',{...mix('{links.link}',16),darkPercent:24}),
  'strong-wave':c('强调下划线',mix('{links.link}',78)),'strong-style':['下划线样式','underline','wavy']
})
group('quote','引用',{
  quote:c('引用文字','#48484f','#d1d1d6'),'quote-bg':c('引用底色','#f1f2f4','#29292d'),
  'quote-radius':['圆角','radius',14],'quote-pad-x':['左右留白','inset',24],'quote-pad-y':['上下留白','inset',18]
})
const alerts={},diagram={
  'diagram-ink':c('图表文字','{text.heading}'),'diagram-edge':c('连线','#61748c','#a3b4c9'),
  'diagram-surface':c('图表底色','{table.table}'),'diagram-radius':['节点圆角','radius',8]
}
for(const [kind,label,shade,bg,icon,fill] of [
  ['note','说明','blue',['#eff6ff','#202f41'],['#2474c5','#80bcff'],['#86b8f4','#3a6595']],
  ['tip','提示','mint',['#edf9f1','#1e332a'],['#218254','#77d6a2'],['#7dcfb8','#266b5d']],
  ['important','重点','lilac',['#f5f1fe','#312940'],['#8056c0','#c4a5ff'],['#bba4ee','#684d92']],
  ['warning','警告','gold',['#fff7e6','#38301f'],['#a76508','#ffce71'],['#f5cb7c','#815922']],
  ['caution','风险','coral',['#fff0f1','#3b252a'],['#c33e4e','#ff929f'],['#f7a8a0','#894747']]
]){
  alerts[kind+'-bg']=c(label+'底色',...bg)
  alerts[kind+'-icon']=c(label+'图标',...icon)
  const name='diagram-'+shade
  diagram[name]=c(label+'色系 · 图例',...fill)
  diagram[name+'-wash']=c(label+'色系 · 节点',mix('{diagram.'+name+'}',18,'{alerts.'+kind+'-bg}'))
  diagram[name+'-line']=c(label+'色系 · 描边',mix('{alerts.'+kind+'-icon}',78,'{diagram.'+name+'}'))
}
group('alerts','提示块',alerts)
group('inline','行内代码',{
  inline:c('行内文字','{text.list}'),'inline-bg':c('行内底色','#ededf0','#161618'),
  'inline-weight':['字重','weight',400],'inline-padding':['左右留白','inlineInset',5],
  'inline-radius':['圆角','radius',5],'inline-shadow':['阴影偏移、模糊与明暗不透明度','shadow',{y:1,blur:2,light:9,dark:24}]
})
group('table','表格',{
  border:c('边框','{text.rule}'),table:c('表格底色','#ffffff','#1c1c1e'),stripe:c('隔行底色','#fafafa','#232325'),
  'table-head':c('表头底色','#f5f5f7','#2c2c2e'),'table-title':c('表头文字','{text.heading}'),
  'row-hover':c('悬停行','#ededf0','#363639'),'table-column-min':['最小列宽','column',84],
  'table-radius':['圆角','radius',10],'table-size':['表格字号','size',14],
  'table-leading':['行高倍数','leading',1.65],'table-padding':['上下、左右留白','padding',[10,14]]
})
group('code','代码块',{
  'code-bg':c('代码底色','#1c1c1e'),'code-fg':c('普通代码','#ebebf0'),'code-bar':c('标题栏','#28282b'),
  'code-rule':c('分隔线','#39393d'),'code-lang':c('语言名','#b6b6bc'),
  red:c('关闭','#ff5f57'),yellow:c('最小化','#febc2e'),green:c('全屏','#28c840'),
  'code-font':['等宽字体栈','font',['SF Mono','Menlo','monospace']],
  'code-size':['代码字号','size',13],'code-leading':['行高倍数','leading',1.7],
  'code-radius':['圆角','radius',11],'code-inset':['左右留白','inset',16]
})
group('syntax','语法高亮',{
  key:c('关键字','#ff87b7'),string:c('字符串','#9edba7'),call:c('函数','#84c5ff'),
  number:c('数字','#ffb478'),comment:c('注释','#97a4b6'),variable:c('变量','#f4d889'),
  type:c('类型','#c6a4ff'),property:c('属性','#7cdbd8'),regexp:c('正则表达式','#ff958c')
})
group('math','数学公式',{
  'math-color':c('公式文字','{text.heading}'),'math-inline':['行内字号','size',21],
  'math-display':['独立字号','size',24],'math-weight':['字重','weight',500],'math-stroke':['字形描边','stroke',0.017]
})
group('diagram','Mermaid 图表',diagram)
export {groups}
const idPattern='^[a-z][a-z0-9]*(-[a-z0-9]+)*$'
const name={type:'string',minLength:1,maxLength:64,pattern:'^[^*/<>\\x00-\\x1f]+$',not:{pattern:'^\\s*$'}}
export const schema={
  $schema:'https://json-schema.org/draft/2020-12/schema',title:'Codex Reader · 主题描述 v1',
  ...object({
    $schema:{const:'../theme.schema.json'},version:{const:1},id:{type:'string',pattern:idPattern,maxLength:64},
    zh:name,en:name,description:{type:'string',minLength:1,maxLength:240,pattern:'\\S'},
    palette:{type:'object',propertyNames:{pattern:idPattern,maxLength:48},required:Object.keys(paletteLabels),
      properties:Object.fromEntries(Object.entries(paletteLabels).map(([k,title])=>[k,{$ref:'#/$defs/swatch',title}])),
      additionalProperties:ref('swatch')},
    tokens:object(Object.fromEntries(Object.entries(groups).map(([group,title])=>[group,{title,...object(
      Object.fromEntries(Object.entries(tokens).filter(([,t])=>t.group===group).map(([k,t])=>
        [k,{title:t.label,...ref(t.kind),default:t.value}])),[])}])),[])
  },['version','id','zh','en','description','palette']),
  $defs:{...defs,swatch:paletteEntry}
}
