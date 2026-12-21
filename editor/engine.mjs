// Browser and Node share these recipes. Only the result of generate / combine
// / vary goes into a v1 file. Nothing about a document goes into its metadata.
import {tokens} from '../design-tokens.mjs'
import {resolveValues} from '../theme-values.mjs'
import {contrast,rgb} from './colors.mjs'

const recipes=new Map()
const axes=['warmth','density','contrast','ornament','classical']
function style(id,family,zh,en,description,words,values,colors,type){
  const [paper,night,title,accent,spot,moon]=colors.split(' ').map(c=>'#'+c)
  const [body,display,points,h1,gutter,tracking,weight,radius,mark,underline,code]=type
  const traits=Object.fromEntries(axes.map((key,i)=>[key,values[i]/100]))
  const entry={id,family,zh,en,description,tags:words.split(' '),traits}
  recipes.set(id,{...entry,paper,night,title,accent,spot,moon,body,display,points,h1,gutter,tracking,weight,radius,mark,underline,code})
  return entry
}

// Each type specimen specifies the actual faces, type scale, text measure,
// tracking, heading weight, corner and marker treatment and code surface.
// Trait order is warmth, density, contrast, ornament, classical (0–100).
export const styles=[
  style('ink','ink','茶烟入墨','Tea & Ink','松烟色宋体落在米纸上，朱砂只点亮链接和重音。','宋体 宣纸 朱砂 诗词 江南 水墨 茶室 文学',
    [79,21,71,48,92],'fbf5e8 1b211e 163c31 a6331f 246358 ffaa8c',
    ['song','song',18,36,47,.054,700,4,48,'dotted','pine']),
  style('alpine','alpine','雪山来信','Alpine Post','冰白纸面、钴蓝索引和紧凑黑体，适合在章节间快速跳读。','瑞士 极简 现代 黑体 冰雪 蓝色 技术 文档 swiss',
    [11,77,88,16,8],'f6f9ff 121e32 102a53 104bb9 00677b 94bdff',
    ['swiss','swiss',16,35,36,-.025,700,3,0,'solid','paper']),
  style('orbit','orbit','星夜航行','Night Orbit','月白衬线标题配细密正文，深色时金色航标浮在午夜蓝上。','深夜 星空 科幻 蓝金 星球 宇宙 夜读 星图 星辰 航船 midnight',
    [33,44,82,63,48],'faf8ef 0e1935 162c56 84540d 42449b ffd47e',
    ['sans','book',17,38,43,.019,600,12,83,'solid','indigo']),
  style('garden','garden','紫藤花笺','Wisteria','轻紫底纹托起楷书标题，圆角批注保留手账气息。','紫色 藤萝 花园 手账 丁香 浪漫 插画 lavender',
    [52,27,46,82,60],'fcf8ff 251e32 462e57 77418d 8a4266 e7b2ff',
    ['round','kai',17,34,44,.067,600,17,93,'wavy','plum']),
  style('dune','dune','落日在野','Afterglow','砂岩色大标题和温暖赭红，段落像旅行杂志里的随笔。','黄昏 沙漠 橙色 暖色 落日 杂志 旅行 desert',
    [93,37,72,61,53],'fff3df 2b1e19 592e21 a03a0d 87500d ffb27a',
    ['book','slab',18,41,41,-.01,700,7,74,'solid','amber']),
  style('tide','tide','潮汐手记','Tide Notes','海盐白、孔雀蓝与青绿小标题，宽行距留出清亮水色。','海洋 海岸 青色 薄荷 清新 蓝绿 海边 海盐 航船 ocean',
    [24,36,54,51,27],'f1faf8 10272a 103f45 04676e 205396 70d9d0',
    ['round','sans',17,33,45,.025,600,14,70,'dotted','paper']),

  style('codex','ink','宋刻遗韵','Woodblock','墨黑标题与素纸留白，正文字面舒展，去掉标题底纹。','古籍 宋版 刻本 古典 古文 文言 黑白 古书',
    [65,32,94,2,100],'faf6ea 222019 201f18 773627 524a36 e3b288',
    ['song','song',19,33,49,.093,700,0,0,'double','paper']),
  style('kyoto','ink','京都灯下','Kyoto Lamp','琥珀色的旧书页，细宋正文搭配楷体章名，段间多留一拍。','京都 日式 旧书店 台灯 暖黄 暖光 复古 日本 夜读 kyoto',
    [97,18,53,25,91],'f8efd9 251e17 463125 8f401f 5a602b f6ca8e',
    ['book','kai',18,35,49,.074,600,3,26,'dotted','amber']),
  style('bamboo','ink','竹窗疏雨','Bamboo Rain','竹青批注、窄幅标题底纹和舒缓的楷书，适合诗歌与札记。','竹林 青绿 楷体 中式 诗歌 山水 雨天 禅意',
    [48,12,63,43,84],'f6f6eb 17251f 203e32 1f614a 895329 a5d8b6',
    ['kai','song',19,36,46,.052,600,6,39,'solid','pine']),

  style('grid','alpine','方格蓝图','Blueprint','短行距、细表格、短促的标题节拍，便于逐行核对接口与参数。','接口 开发 前端 工程 代码 紧凑 表格 文档 参考 api github',
    [19,97,84,19,3],'f7faff 172032 182a43 095eac 48429d 8acbff',
    ['sans','mono',15,28,31,-.016,600,5,21,'solid','indigo']),
  style('glacier','alpine','白昼极简','White Space','近白纸张上只留字重与空隙，正文和小标题共享一副黑体。','极简 白纸 北欧 留白 理性 简洁 纯白 黑白 无装饰 minimal',
    [42,39,91,0,5],'ffffff 17191d 171a1e 34536c 404951 b3cde9',
    ['sans','sans',17,34,48,-.018,600,1,0,'solid','carbon']),
  style('atlas','alpine','群峰图志','Atlas','大号几何标题配海军蓝表格，展开横向信息的层次。','地理 图表 地图 数据 报告 分析 数学 论文 蓝色',
    [26,68,72,35,30],'f4f6fa 182132 172e51 244f93 8e451e 9ec8ff',
    ['book','swiss',16,37,38,-.02,700,3,33,'double','paper']),

  style('pulsar','orbit','脉冲信号','Pulsar','紧凑等宽标题和紫蓝色代码高亮，保留终端里的阅读节奏。','编程 终端 代码 赛博朋克 未来 紫色 霓虹 等宽 terminal ide',
    [14,90,95,67,0],'f5f4ff 101024 302263 5937c0 065c8b c1a4ff',
    ['sans','mono',15,29,32,-.03,700,7,66,'dashed','indigo']),
  style('luna','orbit','月海漫步','Moonwalk','纤细月灰、宽松的圆体与短标题，适合安静读完长篇。','月光 淡蓝 低对比 柔和 浅灰 安静 长文 睡前',
    [28,17,16,19,18],'f5f6fa 1b2431 354058 455e8b 695274 b2c4ee',
    ['round','round',18,32,48,.032,500,16,21,'dotted','paper']),
  style('carbon','orbit','暗房印记','Darkroom','黑白银盐般的粗标题，正文收紧，红色只留给关键字。','暗黑 黑色 胶片 摄影 高对比 极黑 深色 黑红 暗色 dark',
    [47,65,100,8,20],'f9f8f6 0f1013 19191b a21f35 433b40 ff98a5',
    ['swiss','swiss',16,40,35,-.034,800,0,0,'solid','carbon']),

  style('herb','garden','草木图鉴','Herbarium','白垩底、叶绿色图例与衬线章名，给图表和清单分出层次。','植物 自然 森林 绿色 苔藓 草木 田园 笔记 botanical',
    [58,56,61,35,65],'f6f9ed 1a261c 254722 37622c 835320 b3dd90',
    ['sans','song',17,32,38,.018,700,9,47,'solid','pine']),
  style('rose','garden','蔷薇来信','Rose Letter','淡粉信纸上只用少量玫瑰红，书信体标题拉开字距。','粉色 樱花 玫瑰 蔷薇 粉红 私人 浪漫 少女 pink',
    [72,22,47,71,61],'fff6f7 2d1e25 603044 9e355b 754784 ffa8c1',
    ['book','kai',18,37,47,.082,600,9,88,'dotted','plum']),
  style('iris','garden','鸢尾画报','Iris Review','浓紫标题顶住大块留白，用短粗的双色强调切开长段落。','画报 杂志 时尚 设计 艺术 鲜艳 多彩 活泼',
    [39,48,89,91,29],'fff9ff 211932 422067 843493 a92d55 e7adff',
    ['swiss','slab',17,43,41,-.028,800,4,100,'double','plum']),

  style('terracotta','dune','陶土书屋','Terracotta','土红与焦糖色压低明度，正文像舒展的平装小说。','小说 阅读 暖色 咖啡 书店 褐色 陶土 复古 长篇',
    [89,24,48,14,78],'fcf0df 281f19 502f20 8e4223 604824 f0b691',
    ['book','book',19,36,50,.014,600,6,0,'solid','paper']),
  style('sunprint','dune','午后套印','Sun Print','浓墨无衬线与橘红色短底纹交替，像一张双色海报。','橙红 海报 包豪斯 醒目 活力 大标题 大胆 德国',
    [75,62,96,72,12],'fff7ec 291c17 301d16 bb390c 173b7b ffa06b',
    ['sans','swiss',16,42,36,-.032,800,0,52,'solid','carbon']),
  style('gazette','dune','晨报旧刊','Morning Press','报纸式粗宋头条、短段距和细密行文，适合信息量大的报道。','报纸 新闻 报道 民国 老报纸 报刊 报表 密集',
    [69,84,89,11,85],'faf5e9 26231d 282019 913822 4b5042 f0b49a',
    ['song','slab',16,38,33,.004,800,0,0,'double','amber']),

  style('lagoon','tide','浅湾浮光','Lagoon','薄荷色标记与圆润正文拉开疏密，让笔记和列表更轻巧。','薄荷 清爽 浅绿 圆润 清凉 轻盈 夏天 日记',
    [34,29,42,68,15],'effbf6 132925 14483d 016858 1a55a4 83e4c5',
    ['round','round',18,34,44,.047,600,18,88,'wavy','pine']),
  style('channel','tide','航海日志','Logbook','藏青索引、等宽小标题与浅色代码块，强调步骤和记录。','日志 航海 开发 手册 记录 清单 程序 产品 技术 笔记',
    [28,78,75,27,22],'f2f8fb 11222f 153844 005c82 89511f 8dd5f1',
    ['sans','mono',16,31,34,-.014,600,6,39,'dashed','paper']),
  style('mist','tide','远山微岚','Sea Mist','青灰纸面配淡墨宋体，柔和标题与宽版心适合散文。','雾气 青灰 安静 朦胧 散文 淡雅 柔和 山水 中文',
    [41,33,32,28,75],'f2f7f6 1b282b 304645 385f61 59517c afcdcf',
    ['song','book',18,34,42,.038,600,7,28,'dotted','paper'])
]

const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x))
const unit=(n,fallback)=>Number.isFinite(n)?clamp(n):fallback
const lerp=(a,b,x)=>a+(b-a)*x
const round=(x,d=0)=>Number(x.toFixed(d))
const modes=['light','dark']

// Count structure without retaining any prose, paths, URLs, language labels
// or code. A fenced block may itself contain tables, headings and fences.
export function analyze(markdown=''){
  const text=String(markdown).replace(/\r\n?/g,'\n')
  const lines=text?text.split('\n'):[]
  const result={length:text.length,lines:lines.length,headings:0,paragraphs:0,codeBlocks:0,codeRatio:0,
    tables:0,columns:0,cjkRatio:0,lists:0,quotes:0,images:0}
  let fence='',paragraph=false,previous='',code=0,cjk=0,letters=0
  const cols=s=>s.replace(/^\||\|$/g,'').split(/(?<!\\)\|/)
  for(const line of lines){
    const s=line.trim()
    if(fence){
      const closing=s.startsWith(fence)&&s.split(fence[0]).join('')===''
      if(closing)fence=''
      else code+=line.length
      continue
    }
    const open=/^(`{3,}|~{3,})/.exec(s)
    if(open){
      result.codeBlocks++
      fence=open[0]
      previous=''
      paragraph=false
      continue
    }
    cjk+=s.match(/[\p{Script=Han}\p{Script=Hangul}\p{Script=Katakana}\p{Script=Hiragana}]/gu)?.length??0
    letters+=s.match(/\p{L}/gu)?.length??0
    result.images+=s.match(/!\[/g)?.length??0
    if(/^#{1,6}(?:\s|$)/.test(s))result.headings++
    else if(/^([-+*]|\d+[.)])\s/.test(s))result.lists++
    else if(s.startsWith('>'))result.quotes++
    else if(s.includes('|')){
      if(previous.includes('|')&&cols(s).every(v=>/^:?-+:?$/.test(v.trim()))&&cols(previous).length===cols(s).length){
        result.tables++
        result.columns=Math.max(result.columns,cols(s).length)
      }
    }else if(s&&!s.startsWith('![')&&!/^([-*_])\1{2,}$/.test(s)){
      if(!paragraph)result.paragraphs++
      paragraph=true
      previous=s
      continue
    }
    paragraph=false
    previous=s
  }
  result.cjkRatio=round(clamp(cjk/Math.max(1,letters)),3)
  result.codeRatio=round(code/Math.max(1,result.length),3)
  return result
}

const intentAxes={
  warmth:[/暖|木色|琥珀|夕阳|黄昏|烛|台灯|咖啡|米黄|米色|微黄|warm|amber/,/冷|冰|海盐|雪|寒|cool|ice|cold/],
  density:[/紧凑|密集|多信息|高密度|小字|接口|compact|dense/,/舒展|疏朗|松弛|宽松|留白|大字|大号|宽行距|长文|spacious|airy/],
  contrast:[/鲜明|高对比|分明|锐利|醒目|high contrast/,/柔和|低对比|柔光|淡雅|朦胧|soft|muted/],
  ornament:[/华丽|丰富|装饰感|鲜艳|活泼|多彩|跳跃|playful|colorful/,/极简|克制|素雅|黑白|纯净|简洁|无装饰|minimal|monochrome/],
  classical:[/古典|古籍|复古|老书|宋体|楷体|文学|传统|怀旧|旧书|古风|衬线|vintage|classic|serif/,/现代|未来|科技|黑体|瑞士|赛博|modern|sans|terminal/]
}
export function matchIntent(text=''){
  const query=String(text).toLowerCase().replace(/无衬线|sans[- ]serif/g,'黑体').replace(/(?:不要|避免|去掉|别用)(?:太|过于)?[^\s，。；,;]+/g,' ')
  const traits={}
  for(const [axis,[high,low]] of Object.entries(intentAxes)){
    if(high.test(query)!==low.test(query))traits[axis]=high.test(query) ? .88 : .12
  }
  let matched=false
  const ranking=styles.map(s=>{
    const exact=query.includes(s.zh)||query.includes(s.en.toLowerCase())
    const hits=s.tags.reduce((sum,tag)=>sum+(query.includes(tag.toLowerCase())?Math.min(tag.length,5):0),0)
    if(hits||exact)matched=true
    const distance=Object.entries(traits).reduce((sum,[k,v])=>sum+(v-s.traits[k])**2,0)
    return {id:s.id,score:(exact?100:0)+hits-distance}
  })
  const ids=matched||Object.keys(traits).length?ranking.sort((a,b)=>b.score-a.score).slice(0,3).map(s=>s.id):[]
  return {ids,traits}
}

// Hue words in Chinese design briefs are often historical pigment names.
// Use them as seeds, never as unchecked foreground colors on a reading page.
const pigments={
  朱砂:'b43224',绯红:'b91f40',酒红:'842136',砖红:'a23c29',暗红:'751e27',赤红:'b42728',
  胭脂:'a13c65',珊瑚:'ed745f',玫红:'b42668',樱粉:'ec94b8',浅粉:'f1b3c8',
  琥珀:'c57916',金黄:'dc9916',暖黄:'f1ba55',橘黄:'e98e29',赭石:'955029',焦糖:'ae642e',
  纸白:'fcf8f1',米白:'fbf6e9',米黄:'f6e7c4',象牙白:'fffbed',奶油白:'fffaed',
  草绿:'618435',橄榄绿:'757c29',墨绿:'144334',松绿:'226147',薄荷绿:'73caa3',祖母绿:'068360',
  湖蓝:'247b92',青绿:'26786d',青瓷:'4a9387',藏青:'192f54',青黛:'28445b',孔雀蓝:'056f82',
  天蓝:'58a0d9',冰蓝:'8dc1ec',宝蓝:'1e42b8',钴蓝:'1646ad',深蓝:'173975',靛蓝:'283991',
  薰衣草紫:'a684cc',丁香紫:'9662aa',葡萄紫:'613682',浅紫:'bc9dcc',紫罗兰:'7042a9',
  红色:'b52c31',橙色:'d06614',黄色:'e0ae18',绿色:'218253',蓝色:'175ebf',青色:'117c87',
  紫色:'783caa',粉色:'cf568c',金色:'ce9e42',棕色:'78513a',银灰:'87929d',灰色:'71757b'
}
const pigmentPattern=new RegExp('#(?:[a-f0-9]{6}|[a-f0-9]{3})(?![a-f0-9])|'+Object.keys(pigments).join('|'),'g')
export function extractIntentColors(text=''){
  const query=String(text).toLowerCase()
  const result=[]
  for(const m of query.matchAll(pigmentPattern)){
    const before=query.slice(Math.max(0,m.index-6),m.index)
    if(/(不要|去掉|别用|避免)[^，。\s]*$/.test(before))continue
    const token=m[0]
    let color=token.startsWith('#')?token:'#'+pigments[token]
    if(color.length===4)color='#'+[...color.slice(1)].map(c=>c+c).join('')
    const primary=/主色|主调/.test(before)||/^(色)?(为主|主调)/.test(query.slice(m.index+token.length))
    const score=primary?2:lab(color)[0]>.88?0:1
    result.push({color,score})
  }
  const sorted=result.sort((a,b)=>b.score-a.score).map(c=>c.color)
  return [...new Set(sorted)].slice(0,6)
}

// Stable 32-bit seeds keep the same card reproducible on another machine.
function hash(input){
  let h=2166136261
  for(const char of input)h=Math.imul(h^char.codePointAt(0),16777619)
  return h>>>0
}
function random(seed){
  let n=seed
  return ()=>{
    n^=n<<13
    n^=n>>>17
    n^=n<<5
    return (n>>>0)/4294967296
  }
}
const hex=channels=>'#'+channels.map(n=>round(clamp(n)*255).toString(16).padStart(2,'0')).join('')

// Interpolate in OKLab rather than gamma-encoded channels. CSS alpha blends
// still use the same sRGB arithmetic as the theme compiler.
function lab(color){
  const [r,g,b]=rgb(color).map(c=>c/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b)
  const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b)
  const s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b)
  return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,
    .0259040371*l+.7827717662*m-.808675766*s]
}
function fromLab([L,a,b]){
  const l=(L+.3963377774*a+.2158037573*b)**3
  const m=(L-.1055613458*a-.0638541728*b)**3
  const s=(L-.0894841775*a-1.291485548*b)**3
  return hex([4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,
    -.0041960863*l-.7034186147*m+1.707614701*s].map(x=>x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055))
}
function blend(a,b,x){
  if(a===b||x<=0)return a
  if(x>=1)return b
  const other=lab(b)
  return fromLab(lab(a).map((v,i)=>lerp(v,other[i],x)))
}
function rotate(color,radians){
  if(!radians)return color
  const [L,a,b]=lab(color),sin=Math.sin(radians),cos=Math.cos(radians)
  return fromLab([L,a*cos-b*sin,b*cos+a*sin])
}
const black='#000000',white='#ffffff'
function fit(ink,paper,minimum=4.6){
  if(contrast(ink,paper)>=minimum)return ink
  const end=contrast(white,paper)>contrast(black,paper)?white:black
  let lo=0,hi=1,best=end
  for(let i=0;i<10;i++){
    const t=(lo+hi)/2,c=blend(ink.slice(0,7),end,t)
    if(contrast(c,paper)<minimum)lo=t
    else{best=c;hi=t}
  }
  return best
}

function extract(colors){
  // The quantizer and the art director both put the main swatch first.
  const ordered=colors.map(color=>({color,L:lab(color)[0]})).sort((a,b)=>a.L-b.L)
  return {main:colors[0],second:colors[1]??rotate(colors[0],-.61),light:ordered.at(-1).color,dark:ordered[0].color}
}

function colorName(color){
  const [,a,b]=lab(color)
  if(Math.hypot(a,b)<.035)return '墨灰'
  const hue=(Math.atan2(b,a)*180/Math.PI+360)%360
  return ['绯红','朱砂','赤陶','赭黄','橄榄','苔绿','松绿','青瓷','湖蓝','黛蓝','靛蓝','藤紫','绛紫','胭脂','玫红'][Math.floor(hue/24)]
}

function buildPalette(recipe,traits,angle,image){
  const palette={}
  const warmth=traits.warmth-recipe.traits.warmth
  const tint=(color,sun,snow,amount)=>blend(color,warmth>0?sun:snow,Math.abs(warmth)*amount)
  const amount=traits.contrast
  for(const mode of modes){
    const dark=mode==='dark',target=dark?white:black
    function set(key,name,value){(palette[key]??={name})[mode]=value}
    let paper=dark?tint(recipe.night,'#321e10','#0c2240',.74):tint(recipe.paper,'#ffe7c8','#e0f1ff',.74)
    let title=dark?blend(recipe.paper,recipe.moon,.26):recipe.title
    let accent=rotate(dark?recipe.moon:recipe.accent,angle)
    let spot=rotate(dark?blend(recipe.spot,recipe.paper,.67):recipe.spot,angle)
    if(image){
      const tone=dark?image.dark:image.light
      const lightness=lab(tone)[0]
      paper=blend(paper,tone,(dark?lightness<.4:lightness>.72) ? .31 : .095)
      title=blend(title,dark?image.light:image.dark,.47)
      accent=image.main
      spot=image.second
    }
    const heading=fit(blend(title,target,.22*amount),paper,7.3+amount*6)
    const body=fit(blend(heading,paper,.29-.18*amount),paper,6.9+amount*3.2)
    set('paper','纸面',paper)
    set('ink','正文',body)
    set('title','标题',heading)
    set('muted','次要文字',fit(blend(body,paper,.28),paper))
    set('accent','主色',fit(accent,paper,5.8+amount*.7))
    set('rule','分隔线',blend(paper,heading,.16+amount*.075))
    set('spot','点缀',fit(spot,paper,5.6))
  }
  palette.accent.name=colorName(palette.accent.light)
  const spot=colorName(palette.spot.light)
  if(spot!==palette.accent.name)palette.spot.name=spot
  return palette
}

const fonts={
  song:['Songti SC','STSong','Noto Serif CJK SC','Source Han Serif SC','serif'],
  book:['Georgia','Songti SC','STSong','Noto Serif CJK SC','serif'],
  kai:['Kaiti SC','STKaiti','KaiTi','Songti SC','Noto Serif CJK SC','serif'],
  swiss:['Helvetica Neue','Arial','PingFang SC','Noto Sans CJK SC','sans-serif'],
  sans:['PingFang SC','system-ui','Noto Sans CJK SC','sans-serif'],
  round:['Yuanti SC','Hiragino Maru Gothic ProN','YouYuan','PingFang SC','sans-serif'],
  slab:['Rockwell','Georgia','Songti SC','STSong','Noto Serif CJK SC','serif'],
  mono:['SF Mono','Menlo','Consolas','PingFang SC','monospace']
}
const wash=(mix,percent,withColor)=>({mix,percent,...(withColor?{with:withColor}:{})})
function typeset(recipe,traits,stats){
  const {density,ornament,classical}=traits
  const tightness=density-recipe.traits.density
  const displayShift=classical-recipe.traits.classical
  const font=displayShift>.38?'song':displayShift<-.38?'sans':recipe.body
  const display=displayShift>.36?'kai':displayShift<-.36?'swiss':recipe.display
  const latin=stats.length>120&&stats.cjkRatio<.12
  const codeHeavy=stats.codeRatio>.28
  const prose=stats.length>4000&&!codeHeavy&&stats.paragraphs>10
  const size=clamp(recipe.points-round(4*tightness)+(latin||prose?1:0),15,20)
  // In this renderer paragraph-gap is *additional* to one full line box.
  const leading=round(clamp(1.99-.39*density-(latin ? .095 : 0)+(prose ? .035 : 0),1.54,2.05),2)
  const paragraph=round(4+10*(1-density)+(prose?1:0))
  const padding=clamp(recipe.gutter-round(16*tightness)-(codeHeavy?5:0),30,50)
  const corner=clamp(recipe.radius+round((ornament-recipe.traits.ornament)*12),0,20)
  const typography={
    'body-font':fonts[font],'body-size':size,'body-weight':400,'list-weight':density>.67?500:400,
    leading,'paragraph-gap':paragraph,'page-padding':padding
  }
  const headings={
    'heading-font':fonts[display],'heading-tracking':round(clamp(recipe.tracking+.075*displayShift,-.04,.12),3),
    'heading-weight':recipe.weight,'heading-leading':round(1.47-.18*density,2),
    'heading-mark':wash('{links.link}',round(ornament*22))
  }
  const h1=Math.max(size+7,round(size*recipe.h1/recipe.points))
  const mark=clamp(round(recipe.mark+100*(ornament-recipe.traits.ornament)),0,100)
  const rhythm=size*leading
  let previous=h1+1
  for(let level=1;level<=6;level++){
    const step=((6-level)/5)**1.55
    const height=clamp(round(lerp(size,h1,step)),size,previous-1)
    previous=headings['h'+level]=height
    // Headings belong to the paragraph that follows. Reserve more air above.
    const air=round(rhythm*(1.08-.11*level))
    headings['pad'+level]=[air,round(air*.28)]
    headings['mark'+level]=round(mark*(1-(level-1)*.17))
  }
  return {
    typography,headings,
    emphasis:{
      strong:ornament>.28?'{palette.accent}':'{text.heading}','strong-weight':density>.53?700:600,
      'strong-mark':wash('{links.link}',round(ornament*9)),
      'strong-wave':wash('{links.link}',ornament<.2?0:round(ornament*76)),
      'strong-style':recipe.underline
    },
    quote:{
      quote:'{text.body}','quote-bg':wash('{links.link}',round(5+ornament*5),'{text.paper}'),
      'quote-radius':corner,'quote-pad-x':round(size*(1.48-.44*density)),'quote-pad-y':round(rhythm*.48)
    },
    table:{
      border:'{text.rule}',table:'{text.paper}',stripe:wash('{text.heading}',4,'{text.paper}'),
      'table-head':wash('{links.link}',10,'{text.paper}'),'table-title':'{text.heading}',
      'row-hover':wash('{links.link}',13,'{text.paper}'),'table-radius':corner,
      'table-column-min':stats.columns>5?66:round(102-25*density),'table-size':Math.max(14,size-2),
      'table-leading':round(leading-.13,2),'table-padding':[round(13-6*density),round(17-7*density)]
    },
    inline:{
      inline:'{text.heading}','inline-bg':wash('{text.heading}',8,'{text.paper}'),
      'inline-radius':round(1+corner*.4),'inline-weight':500,'inline-padding':round(7-density*3),
      'inline-shadow':{y:ornament>.5?1:0,blur:round(ornament*3),light:round(ornament*11),dark:round(ornament*22)}
    },
    code:{
      'code-font':fonts.mono,'code-size':clamp(size-(codeHeavy?1:2),13,16),
      'code-leading':round(leading-.09,2),'code-radius':Math.max(2,corner),'code-inset':round(21-density*8)
    },
    math:{
      'math-color':'{text.heading}','math-inline':size+3,'math-display':size+7,
      'math-weight':density>.7?500:400,'math-stroke':round(.007+.012*traits.contrast,3)
    },
    diagram:{'diagram-ink':'{text.heading}','diagram-edge':'{text.secondary}','diagram-surface':'{text.paper}','diagram-radius':corner}
  }
}
const panels={carbon:'#17181b',pine:'#132925',indigo:'#0e1730',amber:'#301f19',plum:'#281d32'}
const syntax={
  key:['#a4195a','#ff8ebb'],string:['#14652c','#96dbac'],call:['#1759b6','#89c6ff'],
  number:['#9b480e','#ffb76e'],comment:['#5c6878','#a0afbf'],variable:['#855800','#f8df80'],
  type:['#6c37b5','#d2abff'],property:['#006767','#70d7dc'],regexp:['#a8212e','#ff9983']
}
const statuses={
  note:['blue','#356eb7'],tip:['mint','#128455'],warning:['gold','#b7670d'],
  important:['lilac','#8548b0'],caution:['coral','#c53250']
}
function paint(blocks,palette,recipe,traits,angle){
  blocks.text={marker:'{palette.spot}'}
  blocks.links={hover:'{palette.spot}',anchor:'{palette.accent}',mail:'{palette.spot}'}
  blocks.alerts={}
  blocks.syntax={}
  for(const mode of modes){
    const dark=mode==='dark',paper=palette.paper[mode],accent=palette.accent[mode]
    const set=(group,key,c)=>{(blocks[group][key]??={})[mode]=c}
    for(const [kind,[shade,hue]] of Object.entries(statuses)){
      const icon=blend(dark?blend(hue,white,.54):hue,accent,.13)
      const surface=blend(paper,icon,dark ? .13 : .09)
      set('alerts',kind+'-bg',surface)
      set('alerts',kind+'-icon',fit(icon,surface))
      set('diagram','diagram-'+shade,blend(paper,icon,.75))
    }
    const lightCode=recipe.code==='paper'&&!dark
    const surface=panels[recipe.code]??blend(paper,palette.title[mode],.045)
    const background=blend(surface,accent,.048)
    const foreground=lightCode?palette.ink[mode]:blend('#e9edf4',palette.paper.light,.5)
    const bar=blend(background,foreground,.08)
    for(const [key,color] of Object.entries({
      'code-bg':background,'code-bar':bar,'code-fg':fit(foreground,background,7),
      'code-rule':blend(background,foreground,.2),'code-lang':fit(blend(foreground,background,.3),bar)
    }))set('code',key,color)
    for(const [slot,pair] of Object.entries(syntax)){
      const color=rotate(pair[lightCode?0:1],angle*.35+(traits.warmth-.5)*.33)
      set('syntax',slot,fit(blend(color,accent,.095),background))
    }
  }
}

const variants={
  ink:'初霁/Clearing 日影/Sun 薄暮/Dusk 轻岚/Mist 远黛/Indigo 秋声/Autumn 静雨/Rain 松风/Pines 竹影/Bamboo 春雪/Snow 月色/Moon 白露/Dew',
  alpine:'天光/Daylight 初晴/Clear 清晨/Dawn 月影/Moon 云端/Cloud 薄霜/Frost 映雪/Snow 暮蓝/Blue 晨风/Wind 北坡/Ridge 冬至/Winter 飞鸟/Flight',
  orbit:'弦月/Crescent 暗面/Shadow 银河/Galaxy 流萤/Firefly 凌晨/Dawn 流光/Trail 月轮/Moon 远航/Voyage 极光/Aurora 天际/Horizon 蓝调/Blue 沉金/Gold',
  garden:'晨露/Dew 花影/Petal 小径/Path 微雨/Rain 风铃/Chime 晴窗/Sun 初夏/Summer 嫩芽/Bud 花房/Bloom 春分/Spring 月白/Moon 夕照/Dusk',
  dune:'余晖/Dusk 晨光/Dawn 流沙/Sand 风痕/Wind 远丘/Hills 霞光/Sky 晴昼/Daylight 晚风/Breeze 斜阳/Sunset 长夏/Summer 烟霭/Haze 金秋/Autumn',
  tide:'浮光/Light 夜潮/Night 朝露/Dew 霁色/Clear 南风/Breeze 涟漪/Ripple 归帆/Sail 白浪/Wave 海雾/Mist 听雨/Rain 新月/Moon 深蓝/Blue'
}
const variantStems={
  codex:['古卷','Folio'],glacier:['冰川','Glacier'],grid:['冰原','Ice Field'],dune:['沙丘','Dune'],
  sunprint:['石壁','Fresco'],gazette:['旧城','Old Town'],channel:['港湾','Harbor']
}
function nameFor(recipe,seed,except=''){
  if(!seed)return {zh:recipe.zh,en:recipe.en}
  const index=Number.isSafeInteger(seed)?Math.abs(seed):hash(String(seed))
  const [stem,english]=variantStems[recipe.id]??[recipe.zh.slice(0,2),recipe.en]
  const endings=variants[recipe.family].split(' ').filter(s=>!stem.includes(s[0])&&!stem.includes(s[1])&&stem+s.slice(0,2)!==except)
  const [zh,en]=endings[index%endings.length].split('/')
  return {zh:stem+zh,en:english+' · '+en}
}
function describe(theme){
  const {typography={},headings={},emphasis={}}=theme.tokens
  const glyphs={song:'宋体',book:'衬线体',kai:'楷体',round:'圆体',sans:'黑体',swiss:'黑体',slab:'粗衬线体',mono:'等宽体'}
  function name(stack){
    const face=stack?.[0]??tokens['body-font'].value[0]
    return glyphs[Object.keys(fonts).find(k=>fonts[k][0]===face)]??face.slice(0,24)
  }
  const body=name(typography['body-font']),title=name(headings['heading-font'])
  const opening=body===title?body+'贯穿全篇':title+'标题配'+body+'正文'
  const leading=typography.leading??tokens.leading.value
  const rhythm=leading>1.84?'行间留白宽舒':leading<1.71?'段落紧凑':'行距适中'
  const accent=colorName(theme.palette.accent.light)
  const emphasisColor=emphasis.strong==='{palette.accent}'
  if((headings.mark1??0)>76)return opening+'，'+accent+'色在标题下轻轻铺开。'
  if(leading<1.71)return '紧凑的'+body+'正文和'+accent+'色索引，方便核对步骤与清单。'
  if(leading>1.84&&emphasisColor)return '疏朗的'+body+'正文里，'+accent+'色落在链接和强调处。'
  return opening+'，'+rhythm+'。'+accent+'色标出'+(emphasisColor?'链接与重点':'链接')+'。'
}
export function traitsFor({id='ink',seed=0,traits={}}={}){
  const recipe=recipes.get(id)??recipes.get('ink')
  const roll=random(hash(recipe.id+':'+seed))
  const selected={}
  for(const axis of axes){
    const center=unit(traits?.[axis],recipe.traits[axis])
    selected[axis]=round(clamp(center+(seed?(roll()-.5)*.28:0)),3)
  }
  return selected
}
export function generate({id='ink',seed=0,traits={},colors=[],stats={}}={}){
  const recipe=recipes.get(id)??recipes.get('ink')
  const selected=traitsFor({id,seed,traits})
  const valid=Array.isArray(colors)?colors.filter(c=>typeof c==='string'&&/^#[\da-f]{6}$/i.test(c)).slice(0,16):[]
  const angle=seed?(random(hash('hue:'+recipe.id+':'+seed))()-.5)*.95:0
  const palette=buildPalette(recipe,selected,angle,valid.length?extract(valid):null)
  const result=typeset(recipe,selected,stats??{})
  paint(result,palette,recipe,selected,angle)
  const suffix=seed||valid.length||Object.keys(traits??{}).length||Object.keys(stats??{}).length?
    '-'+hash(JSON.stringify([seed,valid,selected,result.typography,result.table['table-column-min'],result.code['code-size']])).toString(36):''
  const theme={$schema:'../theme.schema.json',version:1,id:recipe.id+suffix,...nameFor(recipe,seed),
    description:recipe.description,palette,tokens:result}
  if(seed||valid.length)theme.description=describe(theme)
  return repair(theme)
}

// Test the pairs painted by preview.css, including the actual opacity of
// marker washes, nine syntax slots, table states and tinted diagram nodes.
const checks=[
  ['paper','body','heading','list','secondary','link','local','anchor','mail','hover','marker','strike','strong','math-color'],
  ['heading-mark','heading'],['strong-mark','strong'],['quote-bg','quote'],['inline-bg','inline'],
  ['table','body'],['table-head','table-title'],['stripe','body'],['row-hover','body'],
  ['code-bar','code-lang'],['code-bg','code-fg',...Object.keys(syntax)],['diagram-surface','diagram-ink']
]
for(const [kind,[shade]] of Object.entries(statuses)){
  checks.push([kind+'-bg','quote',kind+'-icon'],['diagram-'+shade+'-wash','diagram-ink'])
}
function over(top,bottom){
  if(top.length===7)return top
  const alpha=parseInt(top.slice(7),16)/255
  const background=rgb(bottom)
  return hex(rgb(top).map((n,i)=>lerp(background[i],n,alpha)/255))
}
function surface(v,key,mode){
  const under=mode==='dark'?black:white
  return over(v[key],key==='paper'?under:over(v.paper,under))
}
export function audit(theme){
  const values=resolveValues(theme),issues=[]
  let minimum=Infinity
  for(const mode of modes){
    const v=values[mode]
    for(const [background,...keys] of checks){
      const base=surface(v,background,mode)
      for(const key of keys){
        const ratio=contrast(v[key],base)
        minimum=Math.min(minimum,ratio)
        if(ratio<4.5)issues.push({key,background,mode,ratio})
      }
    }
  }
  return {ok:issues.length===0,minimum,issues}
}

const category=group=>{
  if(['code','inline','syntax'].includes(group))return 'code'
  if(['typography','headings','emphasis'].includes(group))return 'typography'
  return 'palette'
}
function blendPalette(a,b,t){
  if(t===0||t===1)return structuredClone(t?b:a)
  const out={}
  for(const key of new Set([...Object.keys(a),...Object.keys(b)])){
    const left=Object.hasOwn(a,key)?a[key]:b[key]
    const right=Object.hasOwn(b,key)?b[key]:a[key]
    out[key]={name:(t<.5?left:right).name}
    for(const mode of modes)out[key][mode]=blend(left[mode],right[mode],t)
  }
  return out
}
const both=fn=>({light:fn('light'),dark:fn('dark')})
function colorValue(key,mode,values){
  const color=values[mode][key]
  return over(color,key==='paper'?mode==='dark'?black:white:values[mode].paper)
}
function interpolateColor(a,b,t,key,source,target){
  // Keep the relationship to the palette when both recipes use the same
  // reference. Percentages are stored as whole numbers in the v1 schema.
  if(a.mix&&a.mix===b.mix&&a.with===b.with){
    const v=wash(a.mix,round(lerp(a.percent,b.percent,t)),a.with)
    if(a.darkPercent!==undefined||b.darkPercent!==undefined){
      v.darkPercent=round(lerp(a.darkPercent??a.percent,b.darkPercent??b.percent,t))
    }
    return v
  }
  return both(mode=>{
    // Crossing from paper to charcoal code creates a low-contrast grey
    // midpoint. Switch the entire syntax palette at the polarity boundary.
    if(['code','syntax'].includes(tokens[key].group)){
      const dark=values=>contrast(white,values[mode]['code-bg'])>contrast(black,values[mode]['code-bg'])
      if(dark(source)!==dark(target))return colorValue(key,mode,t<.5?source:target)
    }
    return blend(colorValue(key,mode,source),colorValue(key,mode,target),t)
  })
}
function interpolate(key,a,b,t,source,target){
  const {kind,value}=tokens[key]
  if(t===0||t===1)return t?b:a
  a??=value
  b??=value
  if(JSON.stringify(a)===JSON.stringify(b))return a
  switch(kind){
    case 'color':return interpolateColor(a,b,t,key,source,target)
    case 'padding':return a.map((n,i)=>round(lerp(n,b[i],t)))
    case 'shadow':return Object.fromEntries(Object.keys(a).map(k=>[k,round(lerp(a[k],b[k],t))]))
    case 'weight':return round(lerp(a,b,t)/100)*100
    case 'leading':case 'stroke':case 'tracking':return round(lerp(a,b,t),3)
    case 'font':case 'underline':return t<.5?a:b
    default:return round(lerp(a,b,t))
  }
}
function setValue(theme,key,value){
  const {group}=tokens[key]
  const overrides=theme.tokens[group]??={}
  overrides[key]=value
}

// Two valid custom themes can form a cycle when groups change owners. Freeze
// only the references crossing the seam, leaving each local alias graph intact.
function resolveSeams(theme,rates,source,target){
  try{resolveValues(theme);return}catch{}
  for(const [key,{kind,group,value}] of Object.entries(tokens)){
    if(kind!=='color')continue
    const v=theme.tokens[group]?.[key]??value
    const aliases=typeof v==='string'?[v]:[v.mix,v.with]
    if(!aliases.some(alias=>{
      if(!alias?.startsWith('{'))return false
      const [family,k]=alias.slice(1,-1).split('.')
      return family==='palette'?!Object.hasOwn(theme.palette,k):category(group)!==category(family)
    }))continue
    const owner=rates[category(group)]<.5?source:target
    setValue(theme,key,both(mode=>colorValue(key,mode,owner)))
  }
}
function repair(theme,locks=[]){
  for(let pass=0;pass<3;pass++){
    const {issues}=audit(theme)
    if(!issues.length)break
    const values=resolveValues(theme)
    // Fix the least readable surface for each key first. Foreground changes
    // can alter dependent colors, so audit the resolved graph again.
    for(const {key,background,mode} of issues.sort((a,b)=>b.ratio-a.ratio)){
      if(locks.includes(category(tokens[key].group)))continue
      const v=values[mode]
      v[key]=fit(v[key],surface(v,background,mode))
      setValue(theme,key,both(m=>colorValue(key,m,values)))
    }
  }
  return theme
}
function merge(a,b,rates){
  const source=resolveValues(a),target=resolveValues(b)
  const result={...a,palette:blendPalette(a.palette,b.palette,rates.palette),tokens:{}}
  for(const [key,{group}] of Object.entries(tokens)){
    const x=a.tokens?.[group]?.[key],y=b.tokens?.[group]?.[key]
    if(x===undefined&&y===undefined)continue
    const value=interpolate(key,x,y,rates[category(group)],source,target)
    if(value!==undefined)setValue(result,key,structuredClone(value))
  }
  resolveSeams(result,rates,source,target)
  return result
}
const short=s=>Array.from(s).slice(0,2).join('')
export function combine(a,b,ratios={}){
  const rates={palette:unit(ratios.palette,.5),typography:unit(ratios.typography,.5),code:unit(ratios.code,.5)}
  if(Object.values(rates).every(t=>t===0))return structuredClone(a)
  if(Object.values(rates).every(t=>t===1))return structuredClone(b)
  const theme=merge(a,b,rates)
  const stamp=hash(JSON.stringify([theme.palette,theme.tokens])).toString(36)
  theme.zh=short(a.zh)+'与'+short(b.zh)
  theme.en=a.en.slice(0,28)+' + '+b.en.slice(0,28)
  theme.id='mix-'+stamp
  theme.description='融合「'+a.zh+'」和「'+b.zh+'」的配色、排版与代码风格。'
  return repair(theme)
}

export function vary(theme,{seed=1,locks=[],traits={},stats={}}={}){
  const prefix=theme.id.split('-')[0]
  const known=recipes.has(prefix)
  const roll=random(hash(theme.id+':'+seed))
  const recipe=known?recipes.get(prefix):styles[Math.floor(roll()*styles.length)]
  const codeOnly=locks.includes('palette')&&locks.includes('typography')&&!locks.includes('code')
  const donor=codeOnly?recipes.get(['alpine','orbit','dune'][Math.abs(Number.isSafeInteger(seed)?seed:hash(String(seed)))%3]):recipe
  const candidate=generate({id:donor.id,seed,traits,stats})
  const ratios={}
  for(const k of ['palette','typography','code']){
    ratios[k]=locks.includes(k)?0:(known ? .7+roll()*.3 : .24+roll()*.36)
  }
  if(codeOnly)ratios.code=1
  const result=merge(theme,candidate,ratios)
  const stamp=hash(JSON.stringify([theme.id,seed,result.palette,result.tokens])).toString(36)
  result.id=recipe.id+'-'+stamp
  const variant=nameFor(recipe,seed,theme.zh)
  result.zh=known?variant.zh:short(theme.zh)+variant.zh.slice(-2)
  result.en=known?variant.en:theme.en.slice(0,40)+' '+variant.en.split(' ').at(-1)
  if(known)result.description=describe(result)
  if(codeOnly)result.description='沿用原主题的配色与排版，代码样式取自「'+donor.zh+'」。'
  return repair(result,locks)
}
