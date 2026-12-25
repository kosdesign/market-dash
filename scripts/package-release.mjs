// Build an allowlisted, self-contained Node runtime from the tested dist.
// Do not copy environment files, editor assets, session queues or development dependencies.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { gunzipSync } from 'node:zlib'
import assert from 'node:assert/strict'

const root=mkdtempSync(join(tmpdir(),'market-package-'))
const out='output/release/market-dash-7.10-rc.tar.gz'
try{
  mkdirSync('output/release',{recursive:true})
  const assets=[
    'server/applebell.ts','server/index.ts','server/naka-platform.ts','server/simulation.ts',
    'shared/game.ts','shared/powerups.ts','shared/match-setup.ts','shared/protocol.ts',
    'design/applebell/online/phrases.js','design/applebell/online/simulation.js',
    'design/applebell/online/wire.js','design/applebell/powers/rules.js',
    'design/applebell/floor.js','design/applebell/race.js',
    'design/moonberry/rules.js','design/moonberry/stock.json',
    'scripts/qa-release.mjs','RELEASE.md','node_modules/ws'
  ]
  for(const stage of ['applebell','moonberry']){
    const file='dist/'+stage+'.html'
    const html=readFileSync(file)
    assert(html.equals(gunzipSync(readFileSync(file+'.gz'))))
    assert(html.includes('data-market="'+stage+'"'))
    assert(!html.includes('NAKA_SERVER_KEY'))
    assets.push(file,file+'.gz')
  }
  for(const file of assets)cpSync(file,join(root,file),{recursive:true})
  const pkg=JSON.parse(readFileSync('package.json','utf8'))
  const ws=JSON.parse(readFileSync('node_modules/ws/package.json','utf8'))
  assert.equal(ws.version,pkg.dependencies.ws)
  writeFileSync(join(root,'package.json'),JSON.stringify({
    name:pkg.name,private:true,type:'module',engines:{node:'>=22.13'},
    scripts:{start:pkg.scripts.start,'qa:release':pkg.scripts['qa:release']},
    dependencies:{ws:ws.version}
  },null,2))
  execFileSync('tar',['-czf',out,'-C',root,'.'],{env:{...process.env,COPYFILE_DISABLE:'1'}})
  console.log(out)
}finally{
  rmSync(root,{recursive:true,force:true})
}
