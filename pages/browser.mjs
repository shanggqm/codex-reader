// The Pages editor has no local server. Validation and storage stay in this browser.
import {protectedThemes} from '../design-tokens.mjs'
import {resolveValues} from '../theme-values.mjs'
import {themes,validate} from 'reader:catalog'

export const browserOnly=true
const key='ai-reader.themes.v1'
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
function check(theme){
  if(!validate(theme)){
    const issue=validate.errors[0]
    throw Error('主题格式错误 · '+(issue.instancePath||'/')+' '+issue.message)
  }
  resolveValues(theme)
}
function library(){
  const saved=JSON.parse(localStorage.getItem(key)??'{"themes":[]}')
  if(!Array.isArray(saved.themes))throw Error('主题库格式有误')
  for(const theme of saved.themes){
    check(theme)
    if(protectedThemes.includes(theme.id))throw Error('内置主题不可覆盖')
  }
  return saved
}

export async function api(path,{theme,original,apply}={}){
  if(path==='themes'){
    const issues=[]
    let saved
    try{saved=library()}catch{issues.push('浏览器主题库无法读取，请检查网站存储权限')}
    const list=themes.concat(saved?.themes??[])
    const current=list.find(t=>t.id===saved?.current)?.id??list[0].id
    return {themes:list,current,issues}
  }
  check(theme)
  if(path==='validate')return {ok:true}
  if(path!=='save')throw Error('不支持的操作')
  let saved
  try{saved=library()}catch{throw Error('无法读取浏览器主题库，请先导出 JSON')}
  const installed=themes.find(t=>t.id===theme.id)
  if(protectedThemes.includes(theme.id)){
    if(!apply||!same(installed,theme))throw Error('请用新的 ID 保存副本')
  }else{
    const old=saved.themes.find(t=>t.id===theme.id)
    if(!same(old,original)&&!(apply&&same(old,theme)))throw Error('主题 ID 已存在或已被其他页面修改，请换一个 ID 另存')
    saved.themes=saved.themes.filter(t=>t.id!==theme.id).concat(theme)
  }
  if(apply)saved.current=theme.id
  try{localStorage.setItem(key,JSON.stringify(saved))}
  catch{throw Error('无法写入浏览器存储，请导出 JSON 留存')}
  return {ok:true}
}
