export const browserOnly=false
export async function api(path,data,signal){
  let result
  try{
    const options=data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{}
    const res=await fetch('/api/'+path,{...options,signal})
    result=await res.json()
  }catch{throw Error('连接本地编辑器失败，请检查启动命令是否仍在运行。')}
  if(result.error)throw Error(result.error)
  return result
}
