import {bundledThemes} from './design-tokens.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {tmpdir} from 'node:os'
import {execFileSync} from 'node:child_process'

const src=dirname(fileURLToPath(import.meta.url))
const pkg=JSON.parse(fs.readFileSync(join(src,'package.json'),'utf8'))
const dist=join(src,'dist'),name=pkg.name.replace(/^@/,'').replace('/','-')+'-'+pkg.version
const tmp=fs.mkdtempSync(join(tmpdir(),'reader-dist-'))
const home=join(tmp,'临时 HOME'),cache=join(tmp,'empty-cache'),inbox=join(tmp,'文件 下载')
const apps=join(home,'Applications'),root=join(apps,'Codex Reader'),reader=join(root,'reader')
const env={...process.env,HOME:home,npm_config_cache:cache,npm_config_offline:'true',
  npm_config_update_notifier:'false',npm_config_audit:'false',npm_config_fund:'false'}
for(const key of ['npm_config_local_prefix','npm_config_prefix','npm_config_userconfig','npm_package_json','INIT_CWD'])delete env[key]
const run=(exe,args=[],input='')=>execFileSync(exe,args,{cwd:tmp,env,encoding:'utf8',input,timeout:60000,stdio:'pipe'})
try{
  fs.mkdirSync(home)
  fs.mkdirSync(inbox)
  assert.equal(run(process.execPath,['-p','require("os").homedir()']).trim(),home)
  execFileSync('/usr/bin/shasum',['-a','256','-c','SHA256SUMS.txt'],{cwd:dist})
  const archive=join(inbox,name+'.tgz')
  fs.copyFileSync(join(dist,name+'.tgz'),archive)
  const list=run('/usr/bin/tar',['-tzf',archive]).split('\n')
  assert.deepEqual(list.filter(f=>f.startsWith('package/themes/')).sort(),bundledThemes.map(id=>'package/themes/'+id+'.json').sort())
  assert.ok(!list.some(f=>/^(package\/(reader\.py|reader\.css|swatches\.html|\.env|dist\/))/.test(f)))
  const prefix=join(tmp,'global')
  const cmr=join(prefix,'bin','cmr')
  run('npm',['install','--offline','-g','--prefix',prefix,archive])
  assert.equal(run(cmr,['-v']).trim(),pkg.version)
  assert.match(run(cmr,['list']),/1 \* misty-jiangnan/)
  assert.ok(!fs.existsSync(root))
  assert.match(run(cmr,['use','2']),/spring-breeze/)
  assert.match(run(cmr,['use','烟雨江南']),/misty-jiangnan/)
  assert.match(run(cmr,['use','Spring Breeze']),/spring-breeze/)
  run(cmr,['uninstall'])
  run('npm',['uninstall','--offline','-g','--prefix',prefix,pkg.name])
  assert.ok(!fs.existsSync(cmr))
  console.log('全局 cmr 安装、编号、中英文名称和卸载通过')
  const npx=args=>run('npx',['--offline','--yes','file:'+archive,...args])
  assert.match(npx(['install']),/已安装/)
  assert.ok(fs.existsSync(join(cache,'_npx')))
  assert.match(run(reader,['status']),/misty-jiangnan/)
  fs.rmSync(cache,{recursive:true,force:true})
  fs.unlinkSync(archive)
  assert.match(run(join(root,'切换主题.command'),[],'2\n'),/spring-breeze/)
  assert.match(run(reader,['list']),/\* spring-breeze/)
  const helper=join(root,'.reader','reader-spawn')
  fs.accessSync(helper,fs.constants.X_OK)
  run('/usr/bin/lipo',[helper,'-verify_arch','arm64','x86_64'])
  run('/usr/bin/codesign',['--verify','--all-architectures',helper])
  assert.match(run(reader,['test']),/测试通过/)
  if(fs.existsSync('/Applications/Antigravity.app')){
    assert.match(run(reader,['test','antigravity','pine-dew']),/测试通过/)
  }
  console.log('npm 离线安装、清除缓存和下载包、菜单切换、独立预览通过')
  run(reader,['uninstall'])
  assert.deepEqual(fs.readdirSync(apps),[])
  run('/usr/bin/ditto',['-x','-k',join(dist,name+'-macos.zip'),inbox])
  const installer=join(inbox,'Codex Reader '+pkg.version,'安装或更新.command')
  assert.match(run(installer),/已安装/)
  run(reader,['theme','new','cloud-river','云水','Cloud River'])
  run(reader,['use','cloud-river'])
  assert.match(run(installer),/已更新/)
  fs.rmSync(inbox,{recursive:true,force:true})
  assert.match(run(reader,['list']),/\* cloud-river/)
  assert.match(run(reader,['test','misty-jiangnan']),/测试通过/)
  assert.equal(run(join(root,'卸载阅读模式.command'),[],'n\n').includes('已卸载'),false)
  assert.match(run(join(root,'卸载阅读模式.command'),[],'y\n'),/已卸载/)
  assert.equal(fs.existsSync(root),false)
  const saved=fs.readdirSync(apps)
  assert.equal(saved.length,1)
  assert.equal(fs.existsSync(join(apps,saved[0],'themes/cloud-river.json')),true)
  console.log('ZIP 安装、保留主题更新、独立预览、取消卸载和确认卸载通过')
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
