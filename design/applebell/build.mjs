// Build a single offline file so the new market can be reviewed without a server.
import { gameModel } from './optimize.mjs'
import {stock, pads} from './online/simulation.js'
import sharp from 'sharp'
import { build } from 'vite'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { gzipSync, gunzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
const local = path => fileURLToPath(new URL(path, import.meta.url))
const out = '../../output/applebell/'
const pack = data => gzipSync(gameModel(data), {level: 9}).toString('base64')
const asset = path => pack(readFileSync(local(path)))
const result = await build({
  configFile: false,
  build: {write: false, target:'es2022', minify: 'esbuild',
    lib: {entry: local('market.js'), name:'AppleBell', formats:['iife']}},
})
if(process.argv.includes('--bake')){
  await sharp(local(out+'Hall.png')).webp({quality:94}).toFile(local('baked/Hall.webp'))
  writeFileSync(local('baked/Market.glb.gz'),gzipSync(readFileSync(local(out+'Market.glb')),{level:9}))
}
const hall = readFileSync(local('baked/Hall.webp'))
const market = readFileSync(local('baked/Market.glb.gz'))
const glb=gunzipSync(market)
const {nodes}=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)))
for(const [prefix,layout] of [['Pickup',stock],['Checkout',pads]]){
  const pieces=nodes.filter(n=>n.name?.startsWith(prefix)).sort((a,b)=>a.name.localeCompare(b.name))
  if(pieces.length!==layout.length || pieces.some(({translation:[x,,z],extras},i)=>
    x!==layout[i].x || z!==layout[i].z || extras?.sku!==layout[i].type))throw Error('Update the Applebell '+prefix+' layout')
}
const font = readFileSync(local('../../node_modules/@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2'))
const fontLicense = readFileSync(local('../../node_modules/@fontsource-variable/outfit/LICENSE'),'utf8')
const postcard=id=>readFileSync(local('online/'+id+'.webp')).toString('base64')
const page = readFileSync(local('market.html'),'utf8')
  .replace('/* HUD_STYLES */',readFileSync(local('hud/style.css'),'utf8'))
  .replace('/* ROOM_STYLES */',readFileSync(local('online/style.css'),'utf8'))
  .replace('DAY_POSTCARD',postcard('applebell'))
  .replace('NIGHT_POSTCARD',postcard('moonberry'))
  .replace('OUTFIT_FONT', font.toString('base64'))
const license = readFileSync(local('../../node_modules/three/LICENSE'),'utf8')
const models = [pack(glb), asset('../mochi-mint/animated/Mochi.glb'),
  asset('../friends/Pip.glb'), asset('../friends/Boba.glb'), asset('../friends/Miso.glb'), asset('powers/Powers.glb'), asset('impact/Impact.glb'),
  asset('../friends/Taro.glb'), asset('../friends/Sunny.glb')]
function soundtrack(night){
  const music=night?['LanternRun','StarSprint','NightMarket']:['Applebell','FinalDash']
  const folder=night?'../moonberry/sound/':'sound/'
  const read=path=>readFileSync(local(path+'.mp3')).toString('base64')
  return {Calls:read('sound/Calls'),...Object.fromEntries(music.map(name=>[name,read(folder+name)]))}
}
const script = result[0].output[0].code.replaceAll('</script>', '<\\/script>')
const festivalDir='../moonberry/baked/'
if(process.argv.includes('--festival')){
  mkdirSync(local(festivalDir),{recursive:true})
  await sharp(local('../../output/moonberry/Plaza.png')).webp({quality:94}).toFile(local(festivalDir+'Plaza.webp'))
  writeFileSync(local(festivalDir+'Festival.glb.gz'),gzipSync(readFileSync(local('../../output/moonberry/Festival.glb')),{level:9}))
}
models.push(pack(gunzipSync(readFileSync(local(festivalDir+'Festival.glb.gz')))))
const plaza=readFileSync(local(festivalDir+'Plaza.webp'))
const sounds={...soundtrack(false),...soundtrack(true)}
for(const night of [false,true]){
  const name=night?'Moonberry':'Applebell'
  const html=page.replace('MARKET_ID',name.toLowerCase())
    .replace('Applebell Market',night?'Moonberry Night Market':'Applebell Market')
    .replace('HALL_IMAGE',hall.toString('base64'))
    .replace('PLAZA_IMAGE',plaza.toString('base64')) + '\n<!-- ' + license + fontLicense + ' -->\n<script>const models=' +
    JSON.stringify(models) + ', soundFiles=' + JSON.stringify(sounds) + ';' + script + '</script>'
  mkdirSync(local(out),{recursive:true})
  writeFileSync(local(out+name+'.html'),html)
  if(process.argv.includes('--web')){
    mkdirSync(local('../../dist'),{recursive:true})
    writeFileSync(local('../../dist/'+name.toLowerCase()+'.html'),html)
    writeFileSync(local('../../dist/'+name.toLowerCase()+'.html.gz'),gzipSync(html))
  }
}
