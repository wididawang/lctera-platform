const assert=require('node:assert/strict')

function launch(chromium){
 const executablePath=process.env.LCTERA_BROWSER_PATH
 const channel=process.env.LCTERA_BROWSER || (process.platform==='win32'?'msedge':'chromium')
 const args=['--disable-background-networking','--disable-sync']
 if(process.env.CI)args.push('--use-angle=swiftshader','--enable-unsafe-swiftshader')
 return chromium.launch({
   headless:true,args,
   ...(executablePath?{executablePath}:channel==='chromium'?{}:{channel})
 })
}

function previewOrigin(){
 const url=new URL(process.env.LCTERA_PREVIEW_URL||'http://127.0.0.1:59984')
 assert.equal(url.hostname,'127.0.0.1')
 assert.equal(url.protocol,'http:')
 return url.origin
}
function monitorConsole(page,errors){
 page.on('console',message=>{
   const text=message.text()
   // Software WebGL reports synchronous pixel reads as driver stalls. The
   // model tests deliberately read the rendered canvas for verification.
   if(message.type()==='warning'&&/^\[\.WebGL-.*\]GL Driver Message \(OpenGL, Performance, .*\): GPU stall due to ReadPixels/.test(text))return
   if(['warning','error'].includes(message.type()))errors.push(text.slice(0,180))
 })
}
module.exports={launch,previewOrigin,monitorConsole}
