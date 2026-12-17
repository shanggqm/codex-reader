// Development only. Inject runReaderPerf.toString() in the target window after
// installReader(hljs). The launcher may poll window.__readerBench between calls.
// ids are the two full local sidebar IDs, in the desired order for samples.to.
export function runReaderPerf(options,installReader,hljs){
  if(window.__readerBench?.status==='running')return
  const bench=window.__readerBench={status:'running',samples:[],error:null}
  const {ids,groups='ABDC',rounds=10,warmup=1,settleMs=300,timeoutMs=5000}=options??{}
  const start=async()=>{
    const byThread='[data-app-action-sidebar-thread-id]'
    const byProject='[data-sidebar-project-container-id]'
    const row=i=>Array.from(document.querySelectorAll(byThread))
      .find(el=>el.dataset.appActionSidebarThreadId===ids[i])
    const active=()=>document.querySelector(byThread+'[data-app-action-sidebar-thread-active="true"]')
      ?.dataset.appActionSidebarThreadId
    const normalize=id=>id?.replace(/^local:/,'')
    const composers=()=>new Set(Array.from(document.querySelectorAll('[data-above-composer-conversation-id]'),
      el=>normalize(el.dataset.aboveComposerConversationId)).filter(Boolean))
    const project=i=>row(i)?.closest(byProject)?.dataset.sidebarProjectContainerId
    if(!Array.isArray(ids)||ids.length!==2||ids[0]===ids[1]||
        !ids.every(id=>typeof id==='string'&&id.startsWith('local:')))throw Error('invalid ids')
    if(typeof groups!=='string'||!/^[ABCD]{1,4}$/.test(groups)||new Set(groups).size!==groups.length||
        ![rounds,warmup,settleMs,timeoutMs].every(Number.isInteger)||
        rounds<0||rounds>100||warmup<0||warmup>5||warmup+rounds<1||
        settleMs<0||settleMs>5000||timeoutMs<100||timeoutMs>30000)throw Error('invalid settings')
    const orig=ids.indexOf(active()),container=project(0)
    if(orig<0||!container||container!==project(1))throw Error('select a target in the same project')
    const actual=ids.map((id,i)=>normalize(options.composerIds?.[i]||
      (!id.startsWith('local:client-new-thread:')?id:undefined)))
    const initial=composers()
    if(initial.size===1)actual[orig]??=[...initial][0]
    if(!actual[orig]||!initial.has(actual[orig]))throw Error('initial composer mismatch, supply composerIds')
    const style=document.getElementById('local-codex-reader')
    if(!style?.sheet||!window.__readerStop)throw Error('reader missing')
    const css=style.textContent,disabled=style.sheet.disabled,media=style.getAttribute('media')
    const preview='[data-editor-search-surface] .cm-content[data-language="markdown"],'+
      '.relative.rounded-lg.overflow-auto.h-full.bg-surface > .px-4.py-3 .text-size-chat'
    const previews=()=>document.querySelectorAll(preview).length
    const turns=()=>Array.from(document.querySelectorAll('[data-turn-key]'))
    const visible=el=>{
      const box=el.getBoundingClientRect()
      return box.width>0&&box.height>0&&box.bottom>0&&box.top<innerHeight&&
        box.right>0&&box.left<innerWidth
    }
    const open=i=>{
      const item=row(i)
      if(item?.closest(byProject)?.dataset.sidebarProjectContainerId!==container)throw Error('target moved')
      const button=item.querySelector('[data-app-action-sidebar-thread-title]')?.closest('button')||
        item.querySelector('button.flex.min-w-0')
      if(!button||!item.contains(button)||button.disabled)throw Error('thread button unavailable')
      button.click()
    }
    let stop=window.__readerStop,interrupted=false,userAction=false,current=orig,clicked=orig
    const interrupt=event=>{if(event.isTrusted)userAction=interrupted=true}
    bench.abort=()=>{interrupted=true}
    const events=['pointerdown','keydown','wheel']
    const check=()=>{
      if(interrupted)throw Error('interrupted')
      if(window.__readerStop!==stop||!style.isConnected||style.textContent!==css)throw Error('reader reloaded')
    }
    const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
    const reset=()=>{
      stop()
      // Older helpers leave their ranges and inline token markers behind.
      for(const name of CSS.highlights.keys()){
        if(/^reader-(key|type|var|number|string|call|property|regexp|comment|link|anchor|local|mail)$/.test(name))
          CSS.highlights.delete(name)
      }
      for(const el of document.querySelectorAll('[data-reader-kind]'))el.removeAttribute('data-reader-kind')
      if(media===null)style.removeAttribute('media')
      else style.setAttribute('media',media)
      style.textContent=css
      // Keep the launcher readiness check satisfied in the two stopped groups.
      stop=window.__readerStop=()=>{}
    }
    const configure=group=>{
      reset()
      // A helper that enables its sheet when a preview mounts must not turn C into D.
      if(group==='C')style.media='not all'
      style.sheet.disabled=group==='A'||group==='C'
      if(group==='C'||group==='D'){
        installReader(hljs)
        stop=window.__readerStop
      }
    }
    const switchTo=async(group,to,isWarmup)=>{
      check()
      const previous=composers()
      if(active()!==ids[current]||!previous.has(actual[current]))throw Error('unexpected selection')
      const old=new Set(turns().filter(visible).map(el=>el.dataset.turnKey))
      const before=previews(),renders=window.__readerStats?.().renders
      const sample={group,to,warmup:isWarmup,previewsBefore:before}
      bench.samples.push(sample)
      const t=performance.now()
      clicked=to
      open(to)
      await new Promise((resolve,reject)=>{
        let frame,ready
        const finish=error=>{
          cancelAnimationFrame(frame)
          clearTimeout(timer)
          if(error)reject(error)
          else resolve()
        }
        const timer=setTimeout(()=>finish(Error('switch timeout')),timeoutMs)
        const tick=()=>{
          try{
            check()
            if(performance.now()-t>timeoutMs)throw Error('switch timeout')
            const mounted=composers()
            const added=[...mounted].filter(id=>!previous.has(id))
            const id=actual[to]||(added.length===1?added[0]:undefined)
            const matched=active()===ids[to]&&id&&id!==actual[current]&&mounted.has(id)
            const shown=matched?turns().filter(visible):[]
            if(shown.length&&shown.some(turn=>turn.dataset.turnKey&&!old.has(turn.dataset.turnKey))){
              if(ready===id){
                actual[to]=id
                return finish()
              }
              ready=id
            }else ready=undefined
            frame=requestAnimationFrame(tick)
          }catch(error){finish(error)}
        }
        frame=requestAnimationFrame(tick)
      })
      sample.ms=Math.round(performance.now()-t)
      current=to
      await sleep(settleMs)
      check()
      sample.previewsAfter=previews()
      sample.renders=group==='A'||group==='B'?0:
        renders===undefined?null:window.__readerStats().renders-renders
      sample.themeEnabled=!style.sheet.disabled&&style.media!=='not all'
    }
    for(const event of events)window.addEventListener(event,interrupt,true)
    try{
      for(let round=0;round<warmup+rounds;round++){
        const order=round%2?[...groups].reverse():groups
        for(const group of order){
          check()
          configure(group)
          await sleep(settleMs)
          for(const to of [1-orig,orig])await switchTo(group,to,round<warmup)
        }
      }
    }finally{
      for(const event of events)window.removeEventListener(event,interrupt,true)
      if(window.__readerStop===stop&&style.isConnected&&style.textContent===css){
        configure('D')
        if(disabled&&!window.__readerStats)style.sheet.disabled=true
      }
      if(!userAction&&clicked!==orig&&active()===ids[clicked])open(orig)
      delete bench.abort
    }
  }
  start().then(()=>{bench.status='done'},error=>{
    bench.error=error.message
    bench.status=bench.error==='interrupted'?'aborted':'error'
  })
}

// Used only by --test --perf in the launcher's disposable profile. No real
// session IDs, chat history, or files are needed for this regression test.
function mountFixture(preview){
  window.__readerFixture?.remove()
  const panel=window.__readerFixture=document.createElement('div')
  panel.dataset.sidebarProjectContainerId='reader-test'
  panel.style.cssText='position:fixed;inset:0;background:Canvas;color:CanvasText;overflow:hidden;z-index:9999'
  if(preview)panel.innerHTML='<div data-editor-search-surface><div class="cm-editor"><div class="cm-scroller"><div class="cm-content" data-language="markdown"><div class="cm-line cm-markdown-code-line cm-markdown-code-line-first" data-language="js"></div><div class="cm-line cm-markdown-code-line">const count = 3</div><div class="cm-line cm-markdown-code-line cm-markdown-code-line-last"></div></div></div></div></div>'
  const ids=['local:reader-test-1','local:reader-test-2']
  const chat=document.createElement('div')
  const buttons=ids.map((id,i)=>{
    const item=document.createElement('div')
    item.dataset.appActionSidebarThreadId=id
    const button=document.createElement('button')
    button.className='flex min-w-0'
    button.textContent='测试会话 '+(i+1)
    item.append(button)
    panel.append(item)
    button.onclick=()=>{
      buttons.forEach((b,j)=>b.parentElement.dataset.appActionSidebarThreadActive=String(j===i))
      chat.dataset.aboveComposerConversationId=id.slice(6)
      chat.innerHTML=Array.from({length:i?180:120},(_,j)=>
        '<article data-turn-key="'+i+'-'+j+'"><div class="text-size-chat"><p>消息 '+j+'</p><p><strong>内容</strong> <code>count</code> <span>123</span></p></div></article>'
      ).join('')
    }
    return button
  })
  panel.append(chat)
  document.body.prepend(panel)
  buttons[0].click()
  return {ids,groups:'AD',warmup:1,rounds:10,settleMs:80}
}

export async function testSwitches(evaluate,library,helper){
  for(const preview of [false,true]){
    await evaluate('(()=>{\n'+library+'\n'+helper+'\nconst options=('+mountFixture+')('+preview+');\n('+runReaderPerf+')(options,installReader,hljs)})()')
    // Poll rather than holding a Runtime.evaluate request open for the entire run.
    const deadline=Date.now()+60000
    let result
    do{
      await new Promise(resolve=>setTimeout(resolve,300))
      result=await evaluate('window.__readerBench?.status==="running"?null:window.__readerBench')
    }while(!result&&Date.now()<deadline)
    if(result?.status!=='done')throw Error(result?.error||'会话切换测试超时')
    const rows=result.samples.filter(s=>!s.warmup)
    if(rows.some(s=>s.previewsAfter!==Number(preview)||s.previewsBefore!==Number(preview)||
        s.themeEnabled!==(preview&&s.group==='D')||s.renders!==0))
      throw Error('切换时意外重新排版、样式状态错误或预览发生变化')
    for(const to of [0,1]){
      const median=g=>{
        const times=rows.filter(s=>s.group===g&&s.to===to).map(s=>s.ms).sort((a,b)=>a-b)
        if(times.length!==10)throw Error('切换样本数不足')
        return (times[4]+times[5])/2
      }
      const off=median('A'),on=median('D')
      console.log(preview?'固定模拟预览':'模拟聊天',{to,off,on,delta:on-off})
    }
    await evaluate('window.__readerFixture.remove();delete window.__readerFixture;delete window.__readerBench')
  }
}
