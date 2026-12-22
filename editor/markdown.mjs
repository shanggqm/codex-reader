import {Marked} from '/vendor/marked.esm.js'
import DOMPurify from '/vendor/purify.es.mjs'
import katex from '/vendor/katex.mjs'

const escape=text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const tags='p br hr h1 h2 h3 h4 h5 h6 em strong mark del ol ul li input blockquote code pre table thead tbody tr th td a img span'.split(' ')
const attributes='start type checked disabled class align href src alt title'.split(' ')
function clean(html,allowedTags=tags,allowedAttrs=attributes){
  return DOMPurify.sanitize(html,{RETURN_DOM_FRAGMENT:true,ALLOWED_TAGS:allowedTags,ALLOWED_ATTR:allowedAttrs,
    ALLOW_DATA_ATTR:false,ALLOW_ARIA_ATTR:false})
}

// Parse TeX before emphasis, escapes and autolinks, but leave code spans and fences alone.
function mathExtension(level){
  const display=level==='block'
  const name=display?'displayMath':'inlineMath'
  return {
    name,level,
    start(src){return src.search(display?/\n(?:\$\$|\\\[)/:/\$|\\\(/)},
    tokenizer(src){
      const match=display
        ? /^(?:\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\])[ \t]*(?:\n|$)/.exec(src)
        : /^(?:\$(?![\s$])((?:\\[^\n]|[^\\\n$])+?)(?<!\s)\$(?![\d$])|\\\((.+?)\\\))/.exec(src)
      if(match)return {type:name,raw:match[0],text:match[1]??match[2]}
    },
    renderer({text}){return '<span class="'+name+'">'+escape(text)+'</span>'}
  }
}

const markdown=new Marked({
  gfm:true,extensions:[mathExtension('block'),mathExtension('inline'),{
    name:'highlight',level:'inline',
    start:src=>src.indexOf('=='),
    tokenizer(src){
      const m=/^==([^=\n]+?)==(?!=)/.exec(src)
      if(m&&m[1]===m[1].trim())return {type:'highlight',raw:m[0],text:m[1]}
    },
    renderer:({text})=>'<mark>'+escape(text)+'</mark>'
  }],
  renderer:{
    html:({text})=>escape(text),
    image({href,text,title}){
      // Never put a remote image URL into the parser, even in a detached document.
      if(!/^\/editor\/[\w.-]+\.(?:png|jpe?g|webp|gif|svg|avif)$/i.test(href)&&
          !/^data:image\/(?:png|jpeg|webp|gif|avif);base64,[a-z0-9+/]+=*$/i.test(href)){
        return '<span class="md-image-alt" title="仅预览内置图片和嵌入式位图">'+escape(text||'图片')+'</span>'
      }
      if(href.startsWith('/editor/'))href=new URL(href.slice('/editor/'.length),import.meta.url).href
      return '<img src="'+escape(href)+'" alt="'+escape(text)+'"'+(title?' title="'+escape(title)+'"':'')+'>'
    }
  }
})

function links(fragment){
  const anchors=new Map()
  for(const heading of fragment.querySelectorAll('h1,h2,h3,h4,h5,h6')){
    const base=heading.textContent.trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}_ -]/gu,'').replaceAll(' ','-')
    let key=base
    for(let i=1;anchors.has(key);i++)key=base+'-'+i
    anchors.set(key,heading)
  }
  for(const a of fragment.querySelectorAll('a[href]')){
    const href=a.getAttribute('href').trim()
    if(href.startsWith('#')){
      let id=href.slice(1)
      try{id=decodeURIComponent(id)}catch{}
      const target=anchors.get(id.toLowerCase())
      a.onclick=event=>{
        event.preventDefault()
        target?.scrollIntoView({block:'start'})
      }
    }else if(/^(https?:\/\/|mailto:)/i.test(href)){
      a.target='_blank'
      a.rel='noopener noreferrer'
    }else{
      // Local file links in a preview must not navigate into the editor's HTTP API.
      a.removeAttribute('href')
      a.dataset.readerKind=href.startsWith('//')?'link':'local'
      a.title=href
    }
  }
}

function codeBlock(pre){
  const code=pre.firstElementChild
  const language=code.className.replace(/^language-/,'').toLowerCase()
  const source=code.textContent
  if(language==='math'){
    const formula=document.createElement('span')
    formula.className='displayMath'
    formula.textContent=source
    pre.replaceWith(formula)
    return
  }
  if(language==='mermaid'&&source.length<10000){
    const svg=diagram(source)
    if(svg){
      const container=document.createElement('div')
      container.className='mermaid'
      container.append(svg)
      pre.replaceWith(container)
      return
    }
  }
  const frame=document.createElement('div')
  frame.className='md-code'
  const bar=document.createElement('div')
  bar.className='md-code-bar'
  bar.textContent=language||'text'
  pre.replaceWith(frame)
  frame.append(bar,pre)
  // Match the reader's 50k limit, preserving plain text for unknown languages.
  if(source.length>50000||!window.hljs?.getLanguage(language))return
  const html=window.hljs.highlight(source,{language,ignoreIllegals:true}).value
  code.replaceChildren(clean(html,['span'],['class']))
}

export function renderMarkdown(article,source){
  const fragment=clean(markdown.parse(source))
  links(fragment)
  for(const quote of fragment.querySelectorAll('blockquote')){
    const first=quote.firstElementChild
    const marker=first?.firstChild
    const match=marker?.nodeType===Node.TEXT_NODE&&marker.data.match(/^\[!(note|tip|important|warning|caution)\][ \t]*(?:\n|$)/i)
    if(!match)continue
    quote.className='markdown-alert markdown-alert-'+match[1].toLowerCase()
    marker.deleteData(0,match[0].length)
    if(!marker.length)marker.remove()
    if(first.firstChild?.nodeName==='BR')first.firstChild.remove()
    if(!first.childNodes.length)first.remove()
  }
  for(const table of fragment.querySelectorAll('table')){
    const wrap=document.createElement('div')
    wrap.className='md-table'
    table.replaceWith(wrap)
    wrap.append(table)
  }
  for(const pre of fragment.querySelectorAll('pre'))codeBlock(pre)
  for(const item of fragment.querySelectorAll('.inlineMath,.displayMath')){
    const text=item.textContent
    try{
      katex.render(text,item,{displayMode:item.className==='displayMath',trust:false,maxExpand:500,maxSize:20,strict:'ignore'})
    }catch{
      item.textContent=text
      item.classList.add('md-math-error')
      item.title='请检查公式语法'
    }
  }
  article.replaceChildren(fragment)
}

// A small, non-executing subset of Mermaid for exercising the diagram palette.
// Unsupported syntax, cycles and large graphs keep the original fenced source.
function shape(tag,attrs={},label){
  const el=document.createElementNS('http://www.w3.org/2000/svg',tag)
  for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value)
  if(label!==undefined)el.textContent=label
  return el
}
function canvas(width,height,kind,label){
  return shape('svg',{width,height,viewBox:'0 0 '+width+' '+height,role:'img','aria-roledescription':kind,'aria-label':label})
}
const textWidth=text=>Array.from(text).reduce((n,c)=>n+(c.codePointAt(0)>255?15:9),0)
function diagram(source){
  const lines=source.split(/[;\n]/).map(s=>s.trim()).filter(s=>s&&!s.startsWith('%%'))
  const header=lines.shift()
  if(!lines.length||lines.length>40)return
  const pie=header.match(/^pie(?: showData)?(?: title (.*))?$/i)
  if(pie){
    const title=pie[1]??(/^title /i.test(lines[0])?lines.shift().slice(6):undefined)
    return pieChart(lines,title)
  }
  const direction=header.match(/^(?:flowchart|graph)\s+(LR|RL|TB|TD|BT)$/)?.[1]
  if(!direction)return
  const nodes=new Map(),edges=[]
  for(const line of lines){
    const parts=line.split(/\s*(-->|---)\s*/)
    let previous
    for(let i=0;i<parts.length;i+=2){
      const match=parts[i].match(/^(?:\|([^|]{1,20})\|\s*)?([\p{L}\d_]+)\s*(?:\(\[(.+)\]\)|\(\((.+)\)\)|\((.+)\)|\[(.+)\]|\{(.+)\})?$/u)
      if(!match)return
      const [,caption,id,stadium,circle,round,action,decision]=match
      const node=nodes.get(id)??{label:id,rank:0,kind:'blue'}
      const label=stadium||circle||round||action||decision
      if(label){
        node.label=label.replace(/^"(.*)"$/,'$1')
        node.kind=decision?'gold':stadium?'mint':circle?'coral':round?'lilac':'blue'
      }
      if(node.label.length>32)return
      nodes.set(id,node)
      if(previous)edges.push({from:previous,to:node,arrow:parts[i-1]==='-->',caption})
      previous=node
    }
  }
  if(nodes.size>24||edges.length>40)return
  // Longest path from a root places each node after all of its predecessors.
  for(let i=0;i<nodes.size;i++){
    for(const {from,to} of edges)to.rank=Math.max(to.rank,from.rank+1)
  }
  const levels=[]
  for(const node of nodes.values()){
    if(node.rank>=nodes.size)return
    const level=levels[node.rank]??=[]
    level.push(node)
    node.w=Math.max(80,textWidth(node.label)+30)
    if(node.kind==='gold')node.w*=1.45
    node.h=node.kind==='gold'?62:node.kind==='coral'?66:42
    if(node.kind==='coral'){
      if(textWidth(node.label)>48)return
      node.w=node.h
    }
  }
  const horizontal=direction==='LR'||direction==='RL'
  if(direction==='RL'||direction==='BT')levels.reverse()
  const gap=Math.max(48,...edges.map(edge=>edge.caption?textWidth(edge.caption)+24:0))
  const columns=levels.map(level=>Math.max(...level.map(node=>node.w)))
  const rows=levels.map(level=>level.reduce((sum,node)=>sum+node.w+24,-24))
  const breadth=Math.max(...levels.map(level=>level.length))
  const width=horizontal?columns.reduce((a,b)=>a+b,0)+gap*(levels.length-1):Math.max(...rows)
  const height=horizontal?breadth*88:levels.length*108
  const svg=canvas(width+8,height,'flowchart',source)
  let left=4
  levels.forEach((level,i)=>{
    let x=(width-rows[i])/2+4
    level.forEach((node,index)=>{
      node.x=horizontal?left+columns[i]/2:x+node.w/2
      node.y=horizontal?(breadth-level.length+index*2+1)*44:i*108+54
      x+=node.w+24
    })
    left+=columns[i]+gap
  })
  const arrow='md-arrow-'+crypto.randomUUID()
  const marker=shape('marker',{id:arrow,markerWidth:8,markerHeight:8,refX:7,refY:4,orient:'auto'})
  marker.append(shape('path',{d:'M1 1 L7 4 L1 7Z'}))
  svg.append(marker)
  for(const edge of edges){
    const {from,to}=edge
    const sign=direction==='RL'||direction==='BT'?-1:1
    const x1=from.x+(horizontal?sign*from.w/2:0),x2=to.x-(horizontal?sign*(to.w/2+2):0)
    const y1=from.y+(horizontal?0:sign*from.h/2),y2=to.y-(horizontal?0:sign*(to.h/2+2))
    const x=(x1+x2)/2,y=(y1+y2)/2
    const controls=horizontal?[x,y1,x,y2]:[x1,y,x2,y]
    const path=shape('path',{d:'M'+[x1,y1]+' C'+[...controls,x2,y2],class:'flowchart-link',fill:'none'})
    if(edge.arrow)path.setAttribute('marker-end','url(#'+arrow+')')
    svg.append(path)
    if(edge.caption)svg.append(shape('text',{x,y:y-6,'text-anchor':'middle',class:'md-caption'},edge.caption))
  }
  for(const {x,y,w,h,label,kind} of nodes.values()){
    const node=shape('g',{class:'node md-'+kind,transform:'translate('+x+','+y+')'})
    if(kind==='gold')node.append(shape('polygon',{class:'label-container',points:[0,-h/2,w/2,0,0,h/2,-w/2,0].join(' ')}))
    else if(kind==='coral')node.append(shape('circle',{class:'label-container',r:w/2}))
    else node.append(shape('rect',{class:'label-container',width:w,height:h,x:-w/2,y:-h/2}))
    node.append(shape('text',{y:5,'text-anchor':'middle'},label))
    svg.append(node)
  }
  return svg
}

function pieChart(lines,title){
  const pieces=lines.map(line=>line.match(/^"([^"]{1,40})"\s*:\s*(\d+(?:\.\d+)?)$/))
  if(pieces.length>12||pieces.some(piece=>!piece))return
  const total=pieces.reduce((sum,piece)=>sum+Number(piece[2]),0)
  if(!Number.isFinite(total)||!total)return
  const width=Math.max(textWidth(title||'')+16,260+Math.max(...pieces.map(p=>textWidth(p[1]+' '+p[2]))))
  const height=Math.max(184,pieces.length*28+40)
  const svg=canvas(width,height,'pie',title||'饼图')
  if(title)svg.append(shape('text',{x:8,y:19},title))
  const y=height/2+12
  let angle=-Math.PI/2
  const point=()=>[90+69*Math.cos(angle),y+69*Math.sin(angle)]
  pieces.forEach(([,label,value],index)=>{
    const start=point(),ratio=Number(value)/total
    angle+=ratio*2*Math.PI
    svg.append(ratio===1?shape('circle',{class:'pieCircle',cx:90,cy:y,r:69})
      :shape('path',{class:'pieCircle',d:'M90 '+y+' L'+start+' A69 69 0 '+(ratio>.5?1:0)+' 1 '+point()+' Z'}))
    const legend=shape('g',{class:'legend',transform:'translate(195,'+(y+(index-(pieces.length-1)/2)*28)+')'})
    legend.append(shape('rect',{width:14,height:14,y:-7,rx:4}),shape('text',{x:24,y:5},label+'  '+value))
    svg.append(legend)
  })
  return svg
}
