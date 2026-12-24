// Build a single offline file so camera choices can be reviewed without a server.
import { build } from 'vite'
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
const local = path => fileURLToPath(new URL(path, import.meta.url))
const out = '../../output/crossroads/'
const asset = path => gzipSync(readFileSync(local(path)), {level: 9}).toString('base64')
const result = await build({
  configFile: false,
  build: {write: false, target:'es2022', minify: 'esbuild',
    lib: {entry: local('camera.js'), name:'CameraStudy', formats:['iife']}},
})
const page = readFileSync(local('study.html'),'utf8')
const license = readFileSync(local('../../node_modules/three/LICENSE'),'utf8')
const models = [asset(out + 'Market.glb'), asset('../mochi-mint/animated/Mochi.glb')]
const script = result[0].output[0].code.replaceAll('</script>', '<\\/script>')
writeFileSync(local(out + 'Green-Mart.html'), page + '\n<!-- ' + license + ' -->\n<script>const models=' +
  JSON.stringify(models) + ';' + script + '</script>')
