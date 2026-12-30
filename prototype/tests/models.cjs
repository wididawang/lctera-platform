// Run with Node and a local Playwright installation. The only network
// target allowed here is the project's loopback preview.
const {chromium} = require(process.argv[2] || 'playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {pathToFileURL} = require('node:url')
const {createHash} = require('node:crypto')
const catalog = require('../src/lab/catalog.json')
const offline = process.argv[3]
const output = process.argv[4]
const origin = 'http://127.0.0.1:59984'
const reports = []
const hash = buf => createHash('sha256').update(buf).digest('hex')

async function verify(browser, mode) {
  const file = mode === 'offline'
  const fallback = mode === 'canvas'
  const context = await browser.newContext({
    offline:file, viewport:{width:1366,height:810}, locale:'zh-CN', reducedMotion:'reduce'
  })
  try {
    const errors = [], requests = [], images = [], checks = []
    const report = {mode, engine:browser.version(), images, checks, requests, errors}
    reports.push(report)
    const p = await context.newPage()
    p.setDefaultTimeout(12500)
    if (fallback) await p.addInitScript(()=>{
      const get = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function(type,...args) {
        return type === 'webgl2' ? null : get.call(this,type,...args)
      }
    })
    await context.route(/^https?:/, route=>{
      const u = new URL(route.request().url())
      if (file || u.origin !== origin) { errors.push('Unexpected HTTP'); return route.abort() }
      if (u.pathname.startsWith('/models/')) requests.push(u.pathname)
      return route.continue()
    })
    p.on('pageerror',e=>errors.push(e.message.slice(0,100)))
    p.on('console',m=>{ if (['warning','error'].includes(m.type())) errors.push(m.text().slice(0,100)) })
    p.on('response',r=>{if (r.status()>=400) errors.push('HTTP '+r.status())})
    const button = name=>p.getByRole('button',{name,exact:true})
    const click = name=>button(name).click()
    const choose = (name,value)=>p.getByLabel(name,{exact:true}).selectOption(value)
    const stage = p.locator('.machine')
    const snap = async name=>{
      if (output && mode==='live') await p.screenshot({path:path.join(output,name+'.png'),fullPage:true})
    }
    const settle = async ()=>{
      await p.locator('.camera').waitFor()
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
    }
    // Read the actual canvas rather than treating a selected option or
    // the presence of the canvas element as evidence of rendered geometry.
    async function pixels() {
      await settle()
      const result = await p.locator('.machine canvas').evaluate(canvas=>{
        const c = document.createElement('canvas')
        c.width=240; c.height=170
        const ctx=c.getContext('2d')
        ctx.drawImage(canvas,0,0,c.width,c.height)
        const v=ctx.getImageData(0,0,c.width,c.height).data
        let count=0, sum=0, border=0, sample=null
        for(let i=0;i<v.length;i+=4) {
          if(v[i+3]<80) continue
          const x=i/4%c.width, y=Math.floor(i/4/c.width)
          count++
          if (!x || !y || x===c.width-1 || y===c.height-1) border++
          if (v[i+3]>250 && x>100 && x<140 && y>80 && y<100) sample=[x/240,y/170]
          sum=(Math.imul(sum,31)+v[i]+257*v[i+1]+65537*v[i+2]+i)>>>0
        }
        return {count,sum,border,sample,renderer:canvas.dataset.renderer}
      })
      assert(result.count>180,'empty drawing: '+JSON.stringify(result))
      assert.equal(result.renderer,fallback?'canvas':'webgl2')
      return result
    }
    await p.goto(file ? pathToFileURL(offline).href : origin,{waitUntil:'domcontentloaded'})
    const select = p.getByLabel('切换参考模型')
    assert.equal(await select.inputValue(),'250hl')
    assert.equal(await select.locator('option').count(),catalog.length)
    const first=await pixels()
    if (!file) assert.deepEqual(requests,['/models/250hl.json'])
    if (file) {
      const records = await p.locator('script[id^="model-"]').evaluateAll(els=>els.map(e=>[e.id,e.textContent]))
      assert.equal(records.length,catalog.length)
      for(const [id,data] of records) assert.equal(hash(data),catalog.find(m=>'model-'+m.code===id).assetSha256)
    }
    if (mode==='live') {
      for(const item of catalog) {
        const r=await context.request.get(origin+'/models/'+item.code+'.json')
        assert.equal(r.status(),200)
        assert.equal(hash(await r.body()),item.assetSha256)
      }
    }
    checks.push(fallback?'default model':'original data hashes and default model')
    const all = [catalog.find(m=>m.code==='250hl'),...catalog.filter(m=>m.code!=='250hl')]
    for (const item of fallback ? all.slice(0,1) : all) {
      if (item.code!=='250hl') await select.selectOption(item.code)
      const assembled=await pixels()
      assert.equal(assembled.border,0,'assembly clipped '+item.code)
      await click('分层爆炸')
      const exploded=await pixels()
      assert.equal(exploded.border,0,'explosion clipped '+item.code)
      assert.notEqual(assembled.sum,exploded.sum)
      assert.equal(await p.locator('.splitControls option').count(),8)
      images.push({code:item.code,assembled:assembled.count,exploded:exploded.count,renderer:assembled.renderer})
      await click('总装')
    }
    console.log(mode,images.length,'assemblies and explosions rendered')
    await select.selectOption('250hl')
    const base=await pixels()
    assert.equal(base.sum,first.sum)
    const fullWidth=await stage.locator('canvas').evaluate(c=>c.width)
    const bounds=await stage.boundingBox()
    const [x,y] = base.sample
    await stage.click({position:{x:bounds.width*x,y:bounds.height*y}})
    await p.locator('.pick').waitFor()
    await p.locator('.pick').click()
    await p.mouse.move(bounds.x+bounds.width*.5,bounds.y+bounds.height*.5)
    await p.mouse.down()
    await p.mouse.move(bounds.x+bounds.width*.75,bounds.y+bounds.height*.42,{steps:4})
    await p.mouse.up()
    assert.notEqual((await pixels()).sum,base.sum)
    await click('重置视角')
    await click('放大模型')
    assert((await pixels()).count > base.count)
    await click('缩小模型')
    await click('重置视角')
    // The laboratory's software renderer reduces the raster during a drag.
    // Wait for its full-resolution repaint before comparing the reset pose.
    if (fallback) {
      await settle()
      await p.waitForFunction(w=>document.querySelector('.machine canvas')?.width===w,fullWidth)
    }
    assert.equal((await pixels()).sum,base.sum)
    await click('分层爆炸')
    await choose('查看装配系统','coil')
    const originalCoil=await pixels()
    await choose('参考模型管束方案','1')
    assert.notEqual(originalCoil.sum,(await pixels()).sum)
    await choose('参考模型管束方案','-1')
    await pixels()
    await choose('参考模型管束方案','0')
    await p.getByLabel('展开比例').fill('42')
    assert.equal(await p.locator('output').innerText(),'42%')
    assert.notEqual(originalCoil.sum,(await pixels()).sum)
    await click('放大查看')
    await pixels()
    assert((await stage.boundingBox()).width > bounds.width)
    await snap('07_换热盘管大图')
    await p.keyboard.press('Escape')
    await settle()
    assert.equal(await p.locator('.viewerDialog[open]').count(),0)
    for(const key of ['fan','spray','body','pump','basin','fill']) {
      await choose('查看装配系统',key)
      await pixels()
    }
    checks.push('picking, drag, zoom, reset, 7 groups, tube banks, 42% slider, enlarged view and Escape')
    await click('总装')
    await click('生成采购清单')
    await click('全选')
    assert.equal(await p.locator('tbody input:checked').count(),7)
    assert.equal(await p.locator('.pending').count(),2)
    await click('修改配置')
    await settle()
    await select.selectOption('400unit')
    await pixels()
    assert.equal(await p.locator('#tower').inputValue(),'KBL-250T')
    await click('生成采购清单')
    assert.equal(await p.locator('tbody input:checked').count(),7)
    await click('创建模拟订单');await click('确认创建');await click('返回订单列表')
    await click('查看详情')
    const detail=await p.locator('dialog[open]').innerText()
    assert(detail.includes('SIM-0001')&&detail.includes('KBL-250T')&&!detail.includes('D26'))
    await click('关闭');await click('业务工作台')
    await settle()
    assert.equal(await select.inputValue(),'400unit')
    checks.push('independent model choice, selection retained, D26 pending and excluded, mock order')
    if(mode==='live'){
      // Returning to the workbench must survive a GPU context loss in place.
      await stage.locator('canvas').evaluate(canvas=>canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext())
      await stage.locator('canvas[data-renderer="canvas"]').waitFor()
      await settle()
      assert(await stage.locator('canvas').evaluate(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0)))
      checks.push('software recovery after lost WebGL context')
      await select.selectOption('800')
      await pixels()
      await click('分层爆炸')
      for (const width of [1440,1280,1041,1024,881,768,390,360,320]) {
        await p.setViewportSize({width,height:800})
        await settle()
        const issues = await p.evaluate(()=>{
          const results=[]
          if(document.documentElement.scrollWidth>innerWidth) results.push('body')
          for(const box of document.querySelectorAll('.modelHead,.modelMeta,.splitControls,.drawing')){
            if(box.scrollWidth>box.clientWidth+1||box.scrollHeight>box.clientHeight+1) results.push(box.className)
          }
          return results
        })
        assert.deepEqual(issues,[],width+' '+issues.join(','))
      }
      checks.push('9 viewport widths from 320 to 1440')
    }
    assert.deepEqual(errors,[])
    console.log(mode,checks.slice(1).join(' / '),'PASS')
  } finally { await context.close() }
}
;(async()=>{
  const browser = await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking','--disable-sync']})
  try {
    for(const mode of process.argv[5]?.split(',') || ['live','offline','canvas']) await verify(browser,mode)
    if (output) fs.writeFileSync(path.join(output,'三维浏览器测试.json'),JSON.stringify(reports,null,2))
  } finally { await browser.close() }
})().catch(e=>{console.error(e.stack.slice(0,760));process.exitCode=1})
