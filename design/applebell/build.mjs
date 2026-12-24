// Build a single offline file so the new market can be reviewed without a server.
import sharp from 'sharp'
import { build } from 'vite'
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
const local = path => fileURLToPath(new URL(path, import.meta.url))
const out = '../../output/applebell/'
const asset = path => gzipSync(readFileSync(local(path)), {level: 9}).toString('base64')
const result = await build({
  configFile: false,
  build: {write: false, target:'es2022', minify: 'esbuild',
    lib: {entry: local('market.js'), name:'AppleBell', formats:['iife']}},
})
const hall = await sharp(local(out + 'Hall.png')).webp({ quality: 94 }).toBuffer()
const font = readFileSync(local('../../node_modules/@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2'))
const fontLicense = readFileSync(local('../../node_modules/@fontsource-variable/outfit/LICENSE'),'utf8')
const page = readFileSync(local('market.html'),'utf8').replace('HALL_IMAGE', hall.toString('base64'))
  .replace('/* HUD_STYLES */',readFileSync(local('hud/style.css'),'utf8'))
  .replace('OUTFIT_FONT', font.toString('base64'))
const license = readFileSync(local('../../node_modules/three/LICENSE'),'utf8')
const models = [asset(out + 'Market.glb'), asset('../mochi-mint/animated/Mochi.glb'),
  asset('../friends/Pip.glb'), asset('../friends/Boba.glb'), asset('../friends/Miso.glb'), asset('powers/Powers.glb'), asset('impact/Impact.glb')]
const sound = Object.fromEntries(['Applebell','FinalDash','Calls'].map(name =>
  [name, readFileSync(local('sound/'+name+'.mp3')).toString('base64')]))
const script = result[0].output[0].code.replaceAll('</script>', '<\\/script>')
writeFileSync(local(out + 'Applebell.html'), page + '\n<!-- ' + license + fontLicense + ' -->\n<script>const models=' +
  JSON.stringify(models) + ', soundFiles=' + JSON.stringify(sound) + ';' + script + '</script>')
