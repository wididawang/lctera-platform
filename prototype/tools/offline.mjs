// Pack the current Vite build into a single offline document. No file:// fetch.
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve,join,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const output = process.argv[2]
assert(output?.endsWith('.html'),'Pass the destination HTML path')
const dist = fileURLToPath(new URL('../../var/r02/ui-dist/', import.meta.url))
function read(file) {
  const path = resolve(dist,file)
  assert(path.startsWith(resolve(dist)+sep))
  return readFileSync(path,'utf8')
}
const manifest = JSON.parse(readFileSync(new URL('../src/lab/catalog.json',import.meta.url),'utf8'))
const records = manifest.map(({code,assetSha256})=>{
  const data = read('models/'+code+'.json')
  assert.equal(createHash('sha256').update(data).digest('hex'), assetSha256)
  return '<script type="application/json" id="model-'+code+'">'+data.replaceAll('<','\\u003c')+'</script>'
})
let html = read('index.html')
const js = html.match(/<script type="module"[^>]*src="([^"]+)"><\/script>/)
const css = html.match(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/)
assert(js && css)
const source = read(js[1])
assert(!/<\/script/i.test(source))
html = html.replace(js[0],()=>'<script type="module">'+source+'</script>')
           .replace(css[0],()=>'<style>'+read(css[1])+'</style>')
           .replace('</body>',()=>records.join('\n')+'\n</body>')
writeFileSync(output, html)
console.log('Packed',records.length,'models in',Buffer.byteLength(html),'bytes')
