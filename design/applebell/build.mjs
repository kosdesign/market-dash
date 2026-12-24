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
const page = readFileSync(local('market.html'),'utf8').replace('HALL_IMAGE', hall.toString('base64'))
const license = readFileSync(local('../../node_modules/three/LICENSE'),'utf8')
const models = [asset(out + 'Market.glb'), asset('../mochi-mint/animated/Mochi.glb'),
  asset('../friends/Pip.glb'), asset('../friends/Boba.glb'), asset('../friends/Miso.glb')]
const script = result[0].output[0].code.replaceAll('</script>', '<\\/script>')
writeFileSync(local(out + 'Applebell.html'), page + '\n<!-- ' + license + ' -->\n<script>const models=' +
  JSON.stringify(models) + ';' + script + '</script>')
