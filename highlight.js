/* Called in the preview document with the pinned Highlight.js browser build. */
function installReader(hljs) {
  window.__readerStop?.()
  const prefix='reader-'
  const editorSelector='[data-editor-search-surface] .cm-content'
  const legacySelector='.relative.rounded-lg.overflow-auto.h-full.bg-surface > .px-4.py-3 .text-size-chat'
  const theme=document.getElementById('local-codex-reader').sheet
  const motif=theme.cssRules[0]?.style?.getPropertyValue('--cr-motif').trim()
  const numbered=['seal','orbit','snow'].includes(motif)
  const roots=new Map()
  const palette={
    keyword:'key',tag:'key',meta:'key',literal:'number',number:'number',
    string:'string',regexp:'regexp',comment:'comment',variable:'var',params:'var',
    type:'type','title.class':'type','title.class.inherited':'type',
    attr:'property',attribute:'property',property:'property',
    title:'call',name:'call',built_in:'call',
    'selector-class':'type','selector-id':'var','selector-pseudo':'key',
    addition:'string',deletion:'regexp'
  }
  const linkKinds=['link','anchor','local','mail']
  const highlightNames=new Set([...Object.values(palette),...linkKinds,'mark'])
  // CodeMirror owns the editable DOM. Map the visible rows to a stylesheet
  // outside that DOM, without changing any of the Markdown or its text nodes.
  const layoutSheets=new Map()
  // CodeMirror can discard even the widest row. Keep the column proportions
  // with the immutable document revision, independent of which rows are mounted.
  const tableCache=new WeakMap()
  // Defer the computed-style read until we actually encounter a table.
  let minWidth,cellFont,cellOverhead
  function readTableSettings(){
    const style=getComputedStyle(document.documentElement)
    minWidth=parseFloat(style.getPropertyValue('--cr-table-column-min'))||84
    cellFont=parseFloat(style.getPropertyValue('--cr-table-size'))||14
    const inset=parseFloat(style.getPropertyValue('--cr-table-padding').trim().split(' ')[1])
    cellOverhead=1+2*(Number.isFinite(inset)?inset:14)
  }
  function tableMetrics(row){
    const source=sourceLine(row)
    if(!source)return
    const {doc,here}=source
    if(!minWidth)readTableSettings()
    if(!tableCache.has(doc))tableCache.set(doc,new Map())
    const cache=tableCache.get(doc)
    if(cache.has(here))return cache.get(here)
    const split=text=>text.trim().replace(/\\\|/g,'∣').replace(/^\||\|$/g,'').split('|').map(s=>s.trim())
    let start=here
    while(start>1&&doc.line(start-1).text.includes('|'))start--
    if(start>=doc.lines)return
    const divider=split(doc.line(start+1).text)
    if(!divider.every(c=>/^:?-+:?$/.test(c)))return
    const weights=divider.map(()=>minWidth)
    let end=start
    for(;end<=doc.lines;end++){
      const text=doc.line(end).text
      if(!text.includes('|'))break
      if(end===start+1)continue
      const cells=split(text)
      for(let i=0;i<Math.min(weights.length,cells.length);i++){
        let width=cellOverhead
        for(const ch of cells[i].replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/[*_~]/g,'')){
          width+=ch.codePointAt(0)>255?cellFont:Math.round(cellFont*4/7)
          if(width>=600)break
        }
        weights[i]=Math.max(weights[i],width)
      }
    }
    const tracks=weights.map(w=>'minmax(var(--cr-table-column-min),'+w+'fr)').join(' ')
    for(let line=start;line<end;line++)cache.set(line,{tracks,start,line,count:weights.length})
    return cache.get(here)
  }
  const alertPattern=/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]$/i
  function sourceLine(row){
    const tile=row.cmTile, doc=tile?.root?.view?.state?.doc, pos=tile?.posAtStart
    if(!doc?.line||!Number.isInteger(pos)||pos<0||pos>doc.length)return
    return {doc,here:doc.lineAt(pos).number}
  }
  // Look outside the viewport only at the two ends of a mounted quote.
  function quoteEdges(row,first,last){
    const source=sourceLine(row)
    if(!source)return {}
    const {doc,here}=source
    const quoted=i=>i>=1&&i<=doc.lines&&/^ {0,3}>/.test(doc.line(i).text)
    if(!quoted(here))return {}
    const bottom=last&&quoted(here+1)
    let start=here
    if(first)while(quoted(start-1))start--
    const title=doc.line(start).text.replace(/^ {0,3}>/,'').trim()
    return {top:start<here,bottom,icon:here===start+1,kind:title.match(alertPattern)?.[1].toLowerCase()}
  }
  // A blank Markdown line already takes up one line box. Give that box
  // the extra paragraph space only when it separates two prose lines.
  function isProse(row){
    return row?.matches('.cm-line:not(.cm-markdown-blockquote,.cm-markdown-code-line,.cm-markdown-table-row)') &&
      row.textContent.trim() && !row.querySelector('.file-editor-heading,.cm-markdown-list-marker,img,video,hr,.katex-display,svg')
  }
  function paragraphGap(row){
    if(!row.classList.contains('cm-line')||row.textContent.trim()||
       !isProse(row.previousElementSibling)||!isProse(row.nextElementSibling))return false
    const source=sourceLine(row)
    return source ? !source.doc.line(source.here).text.trim() : row.matches(':empty,:has(> br:only-child)')
  }
  // Visible siblings alone cannot give a stable chapter number after a jump.
  // Index only as far as needed and discard the index with the editor revision.
  const outlines=new WeakMap()
  function address(row){
    const source=sourceLine(row)
    if(!source)return
    const {doc,here}=source
    let index=outlines.get(doc)
    if(!index){
      index={line:0,chapter:0,sub:0,headings:new Map(),fence:null}
      outlines.set(doc,index)
    }
    while(index.line<here){
      const text=doc.line(++index.line).text
      const fence=text.match(/^ {0,3}(`{3,}|~{3,})(.*)$/)
      if(index.fence){
        if(fence&&fence[1].startsWith(index.fence)&&!fence[2].trim())index.fence=null
        continue
      }
      if(fence){index.fence=fence[1];continue}
      const level=text.match(/^ {0,3}(#{2,3})(?=\s|$)/)?.[1].length
      if(!level)continue
      if(level===2){index.chapter++;index.sub=0}
      else index.sub++
      index.headings.set(index.line,'--reader-chapter:'+index.chapter+';--reader-sub:'+index.sub)
    }
    return index.headings.get(here)
  }
  function renderLayout(){
    const active=new Set()
    for(const content of roots.keys()){
      const host=content.closest('.cm-editor')
      if(!host)continue
      const rules=[]
      let kind='',label=false
      const rows=content.children
      for(let i=0;i<rows.length;i++){
        const row=rows[i]
        const index=i+1
        if(paragraphGap(row)){
          rules.push('.cm-content[data-language="markdown"] > .cm-line:nth-child('+index+'){height:var(--cr-paragraph-gap)!important;min-height:0!important;line-height:var(--cr-paragraph-gap)!important;padding-block:0!important;margin-block:0!important}')
        }
        // Fall back to the browser's intrinsic grid when no source mapping is available.
        if(row.classList.contains('cm-markdown-table')){
          const table='.cm-content[data-language="markdown"] > .cm-markdown-table:nth-child('+index+')'
          const metrics=tableMetrics(row)
          let columns=0
          for(const tr of row.children){
            if(!tr.classList.contains('cm-markdown-table-row'))continue
            columns=Math.max(columns,tr.querySelectorAll(':scope > .cm-markdown-table-cell').length)
          }
          if(columns){
            rules.push(table+'{--reader-layout:grid;--reader-columns:'+columns+'}')
            if(metrics?.count===columns){
              rules.push(table+'{grid-template-columns:'+metrics.tracks+'}')
              if((metrics.line-metrics.start)%2){
                rules.push(table+' > .cm-markdown-table-row:nth-child(even){--reader-row:var(--cr-table);background:transparent!important}')
                rules.push(table+' > .cm-markdown-table-row:nth-child(odd){--reader-row:var(--cr-stripe);background:var(--cr-stripe)!important}')
              }
            }
          }
        }
        if(numbered&&row.querySelector('.file-editor-heading-2,.file-editor-heading-3')){
          const values=address(row)
          if(values)rules.push('.cm-content[data-language="markdown"] > .cm-line:nth-child('+index+'){'+values+'}')
        }
        // CodeMirror groups levels 4–6 under one class and recycles the spans on scroll.
        if(row.querySelector('.file-editor-heading-4')){
          const tile=row.cmTile, doc=tile?.root?.view?.state?.doc
          if(doc && Number.isInteger(tile.posAtStart) && tile.posAtStart>=0 && tile.posAtStart<=doc.length){
            const level=doc.lineAt(tile.posAtStart).text.match(/^ {0,3}(#{5,6})(?=\s|$)/)?.[1].length
            if(level)rules.push('.cm-content[data-language="markdown"] > .cm-line:nth-child('+index+'):has(.file-editor-heading-4){--reader-level-ink:var(--cr-'+(level===5?'link':'secondary')+');--reader-size:var(--cr-h'+level+');--reader-pad:var(--cr-pad'+level+');--reader-mark:var(--cr-mark'+level+')}')
          }
        }
        if(!row.classList.contains('cm-markdown-blockquote')){kind='';label=false;continue}
        const first=!row.previousElementSibling?.classList.contains('cm-markdown-blockquote')
        const match=row.textContent.trim().match(alertPattern)
        const hasBody=row.nextElementSibling?.classList.contains('cm-markdown-blockquote')
        const edge=first||!hasBody?quoteEdges(row,first,!hasBody):{}
        const line='.cm-content[data-language="markdown"] > .cm-line.cm-markdown-blockquote:nth-child('+index+')'
        if(edge.top){
          rules.push(line+'{--rq-open:none;padding-top:0!important;border-start-start-radius:0;border-start-end-radius:0}')
          kind=edge.kind
          label=edge.icon
        }
        if(edge.bottom)rules.push(line+'{--rq-close:none;padding-bottom:0!important;border-end-start-radius:0;border-end-end-radius:0}')
        if(first&&!edge.top&&(hasBody||edge.bottom)&&match)kind=match[1].toLowerCase()
        if(!kind)continue
        rules.push(line+'{--rq-clip:padding-box;--rq-fill:var(--cr-'+kind+'-bg);--rq-indent:calc(var(--cr-quote-pad-x) + 34px);--rq-pattern:none;--rq-align:start;--rq-font:var(--cr-body-font);--rq-close:none;--rq-open:none}')
        if(first&&!edge.top){
          // Use the marker row as the top inset and put the icon beside the first sentence.
          rules.push(line+'{height:var(--cr-quote-pad-y)!important;min-height:0!important;padding-block:0!important;overflow:hidden;font-size:0!important;line-height:0!important}'+line+' > *{visibility:hidden!important}')
          label=true
        }else if(label){
          rules.push(line+'{--rq-content:"";--rq-ink:var(--cr-'+kind+'-icon);--rq-image:var(--rq-'+kind+'-mask)}')
          label=false
        }
      }
      if(!rules.length)continue
      active.add(host)
      let style=layoutSheets.get(host)
      if(!style){
        style=document.createElement('style')
        layoutSheets.set(host,style)
      }
      if(style.parentNode!==host)host.append(style)
      const css='@scope { '+rules.join('\n')+' }'
      if(style.textContent!==css)style.textContent=css
    }
    for(const [host,style] of layoutSheets){
      if(!active.has(host)){style.remove();layoutSheets.delete(host)}
    }
  }
  // Read the editor's generated token rules, but change only our own scoped CSS.
  // Unlike attributes on individual spans, these survive line recycling.
  let boundSheet,inlineBound=false
  function bindEmphasis(){
    const sheet=document.getElementById('local-codex-reader')?.sheet
    if(!sheet||boundSheet===sheet||!roots.size)return
    const classes={strong:[],strike:[],inline:[],em:[]}
    for(const style of document.querySelectorAll('style')){
      if(!style.sheet||!style.textContent.includes('.ͼ'))continue
      for(const rule of style.sheet.cssRules){
        if(!/^\.ͼ[\w-]+$/.test(rule.selectorText))continue
        if(['bold','600','700'].includes(rule.style.fontWeight)&&!rule.style.textDecorationLine)
          classes.strong.push(rule.selectorText)
        if(rule.style.textDecorationLine==='line-through')classes.strike.push(rule.selectorText)
        if(rule.style.fontStyle==='italic')classes.em.push(rule.selectorText)
        if(rule.style.backgroundColor.includes('--color-codex-editor-inline-code-background'))
          classes.inline.push(rule.selectorText)
      }
    }
    if(!classes.strong.length||!classes.strike.length)return
    function bind(rules){
      for(const rule of rules){
        if(rule.cssRules?.length)bind(rule.cssRules)
        if(!rule.selectorText?.includes('.reader-'))continue
        rule.selectorText=rule.selectorText.replace(/\.reader-(strong|strike|inline|em)\b/g,(original,kind)=>classes[kind].join(', ')||original)
      }
    }
    bind(sheet.cssRules)
    boundSheet=sheet
    inlineBound=classes.inline.length>0
  }
  // Each CodeMirror edit produces a new Text object. Parse definitions once per revision.
  const references=new WeakMap()
  const normalize=label=>label.trim().replace(/\s+/g,' ').toLowerCase()
  function reference(doc,label){
    if(!references.has(doc)){
      const map=new Map()
      for(const [,name,url] of doc.toString().matchAll(/^ {0,3}\[([^\]\n]+)\]:[ \t]*<?([^\s>]+)/gm)){
        if(!map.has(normalize(name)))map.set(normalize(name),url)
      }
      references.set(doc,map)
    }
    return references.get(doc).get(normalize(label))
  }
  // Keep tokenization out of the scroll path for previously seen code.
  const tokens=new Map()
  function tokenize(language,source){
    const key=language+'\n'+source
    if(!tokens.has(key)){
      const tree=hljs.highlight(source,{language,ignoreIllegals:true})._emitter.rootNode
      if(tokens.size>=24)tokens.delete(tokens.keys().next().value)
      tokens.set(key,tree)
    }
    return tokens.get(key)
  }
  // Recover the fence and lexical context of a partial code block.
  // Bound both lookups and tokenization by the same size limit.
  const blocks=new WeakMap()
  const codeLimit=50000
  function sourceBlock(row){
    const location=sourceLine(row)
    if(!location)return
    const {doc,here}=location
    const base=doc.line(here).from
    if(!doc.sliceString)return
    if(!blocks.has(doc))blocks.set(doc,new Map())
    const cache=blocks.get(doc)
    let block=cache.get(here)
    if(!block){
      for(let i=here-1;i>0;i--){
        const line=doc.line(i)
        if(base-line.from>codeLimit)return
        const open=line.text.match(/^ {0,3}(`{3,}|~{3,})\s*(\S*)/)
        if(!open)continue
        const language=open[2].toLowerCase()
        if(!language||!hljs.getLanguage(language))return
        const begin=doc.line(i+1).from
        const endFence=new RegExp('^ {0,3}'+open[1][0]+'{'+open[1].length+',}\\s*$')
        let last=here
        for(;last<=doc.lines;last++){
          const item=doc.line(last)
          if(item.from-begin>codeLimit)return
          if(endFence.test(item.text))break
        }
        const end=last>doc.lines?doc.length:doc.line(last).from
        if(end-begin>codeLimit)return
        const text=doc.sliceString(begin,end)
        block={begin,language,text:text.endsWith('\n')?text:text+'\n'}
        for(let j=i+1;j<last;j++)cache.set(j,block)
        break
      }
    }
    if(block)return {...block,offset:base-block.begin}
  }
  function render(){
    renders++
    bindEmphasis()
    renderLayout()
    const colors=new Map()
    function paint(node,start,end,color){
      if(!color||end<=start)return
      const range=new Range()
      range.setStart(node,start);range.setEnd(node,end)
      if(!colors.has(color))colors.set(color,new Highlight())
      colors.get(color).add(range)
    }
    if(motif&&motif!=='plain')for(const root of roots.keys()){
      for(const row of root.querySelectorAll('.cm-line:not(.cm-markdown-code-line)')){
        if(!row.textContent.includes('=='))continue
        const walker=document.createTreeWalker(row,NodeFilter.SHOW_TEXT)
        for(let n=walker.nextNode();n;n=walker.nextNode()){
          if(n.parentElement.closest('code,.katex,svg,[contenteditable=false],[data-reader-kind="inline"]'))continue
          for(const m of n.data.matchAll(/(?<![=\\])==([^=\n]+?)==(?!=)/g)){
            if(m[1]===m[1].trim())paint(n,m.index+2,m.index+2+m[1].length,'mark')
          }
        }
      }
    }
    for(const root of roots.keys())for(const span of root.querySelectorAll('.cm-line:not(.cm-markdown-code-line) span[class]:not([contenteditable=false])')){
      const tile=span.cmTile, doc=tile?.root?.view?.state?.doc
      const start=tile?.posAtStart
      if(!doc||!Number.isInteger(start)||start<0||start>doc.length)continue
      const line=doc.lineAt(start)
      const before=line.text.slice(0,start-line.from)
      const after=line.text.slice(start-line.from+span.textContent.length)
      let kind=''
      let target
      if(before.endsWith('[')&&after.startsWith(']')){
        target=after.match(/^\]\(<?([^\s)>]+)/)?.[1]
        if(!target){
          const label=after.match(/^\]\[([^\]]*)\]/)?.[1]||span.textContent
          target=reference(doc,label)
        }
      }
      const auto=before.endsWith('<')&&after.startsWith('>')
      if(target||auto||/^(https?:\/\/|mailto:)/i.test(span.textContent)){
        const url=target||span.textContent
        kind=url.startsWith('#')?'anchor':/^(mailto:|[^\s/]+@)/i.test(url)?'mail':/^(https?:)?\/\//i.test(url)?'link':'local'
      }else if(!inlineBound&&before.endsWith('`')&&after.startsWith('`'))kind='inline'
      else if(!boundSheet&&/(\*\*|__)$/.test(before)&&/^(\*\*|__)/.test(after))kind='strong'
      else if(!boundSheet&&before.endsWith('~~')&&after.startsWith('~~'))kind='strike'
      // CodeMirror can remove custom attributes from link spans while it redraws.
      // Paint ranges directly; no DOM edits or replacement of native click targets.
      if(linkKinds.includes(kind)){
        const walker=document.createTreeWalker(span,NodeFilter.SHOW_TEXT)
        for(let node=walker.nextNode();node;node=walker.nextNode())paint(node,0,node.length,kind)
        kind=''
      }
      if(kind){
        if(span.dataset.readerKind!==kind)span.dataset.readerKind=kind
      }else if(span.hasAttribute('data-reader-kind'))delete span.dataset.readerKind
    }
    for(const root of roots.keys())for(const first of root.querySelectorAll('.cm-markdown-code-line')){
      const header=first.classList.contains('cm-markdown-code-line-first')
      if(!header&&first.previousElementSibling?.classList.contains('cm-markdown-code-line'))continue
      const body=header?first.nextElementSibling:first
      if(!body?.classList.contains('cm-markdown-code-line')||body.classList.contains('cm-markdown-code-line-last'))continue
      const block=sourceBlock(body)
      const language=(block?.language||first.dataset.language||'').trim().split(/\s/)[0].toLowerCase()
      if(!language||!hljs.getLanguage(language)||['text','plaintext','txt'].includes(language))continue
      let source=''
      const nodes=[]
      for(let line=body;line?.classList.contains('cm-markdown-code-line')&&!line.classList.contains('cm-markdown-code-line-last')&&!line.classList.contains('cm-markdown-code-line-first');line=line.nextElementSibling){
        const walker=document.createTreeWalker(line,NodeFilter.SHOW_TEXT)
        for(let n=walker.nextNode();n;n=walker.nextNode()){
          nodes.push([source.length,n]);source+=n.data
        }
        source+='\n'
        if(source.length>codeLimit)break
      }
      if(!source||source.length>codeLimit)continue
      if(block?.text.startsWith(source,block.offset)){
        for(const item of nodes)item[0]+=block.offset
        source=block.text
      }
      let pos=0,index=0
      function visit(token,color){
        if(typeof token!=='string'){
          const next=palette[token.scope]||palette[token.scope?.split('.')[0]]||color
          for(const child of token.children)visit(child,next)
          return
        }
        const end=pos+token.length
        while(index<nodes.length&&nodes[index][0]<end){
          const [base,node]=nodes[index]
          paint(node,Math.max(0,pos-base),Math.min(node.length,end-base),color)
          if(base+node.length>end)break
          index++
        }
        pos=end
      }
      visit(tokenize(language,source))
    }
    for(const name of highlightNames){
      if(colors.has(name))CSS.highlights.set(prefix+name,colors.get(name))
      else CSS.highlights.delete(prefix+name)
    }
  }
  function clearPreview(){
    for(const style of layoutSheets.values())style.remove()
    layoutSheets.clear()
    tokens.clear()
    for(const name of highlightNames)CSS.highlights.delete(prefix+name)
  }
  // Only mounted Markdown editors produce content updates. The shared
  // highlight registry needs ranges from all remaining editors after a close.
  let frame=0,dirty=false,renders=0
  function schedule(){
    if(!frame)frame=requestAnimationFrame(refresh)
  }
  function watch(root,host){
    const observer=new MutationObserver(records=>{
      if(records.every(({target})=>
        (target.nodeType===1?target:target.parentElement)?.closest('.katex,svg,.mermaid')))return
      dirty=true
      schedule()
    })
    observer.observe(root,{subtree:true,childList:true,characterData:true,
      attributes:true,attributeFilter:['class','data-language']})
    roots.set(root,{observer,host})
  }
  function release(root){
    roots.get(root).observer.disconnect()
    roots.delete(root)
    for(const span of root.querySelectorAll('[data-reader-kind]'))delete span.dataset.readerKind
  }
  function refresh(){
    frame=0
    const next=new Set(document.querySelectorAll(editorSelector+'[data-language="markdown"]'))
    // The launcher checks for the style element on every poll. Keep it in
    // place but remove the theme from the cascade until a preview needs it.
    const idle=!next.size&&!document.querySelector(legacySelector)
    if(theme.disabled!==idle)theme.disabled=idle
    for(const root of roots.keys()){
      if(next.has(root))continue
      release(root)
      dirty=true
    }
    for(const root of next){
      // The client can move a scroller to a new editor without touching
      // its content. The scoped layout stylesheet belongs to the host.
      const host=root.closest('.cm-editor'),entry=roots.get(root)
      if(entry){
        const sheet=layoutSheets.get(host)
        if(entry.host===host&&(!sheet||sheet.parentNode===host))continue
        entry.host=host
      }else watch(root,host)
      dirty=true
    }
    if(!dirty)return
    dirty=false
    if(roots.size)render()
    else clearPreview()
  }
  // A session switch may replace thousands of chat nodes. Do not walk the
  // mutation records or subscribe to text/class churn outside the editor.
  const discovery=new MutationObserver(schedule)
  discovery.observe(document.body,{subtree:true,childList:true,attributes:true,
    attributeFilter:['data-editor-search-surface','data-language']})
  window.__readerStats=()=>({roots:roots.size,renders,layouts:layoutSheets.size,pending:frame?1:0})
  window.__readerStop=()=>{
    discovery.disconnect()
    cancelAnimationFrame(frame)
    frame=0
    for(const root of roots.keys())release(root)
    clearPreview()
    theme.disabled=true
  }
  refresh()
}
