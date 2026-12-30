// Temporary browser context for the local synthetic probe. No real profile or external requests.
const {chromium}=require(process.argv[2]);
const base=process.argv[3];
if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(base)) process.exit(2);
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking','--no-first-run']});
 try {
   const page=await browser.newPage();
   await page.route('**/*',route=>new URL(route.request().url()).origin===base ? route.continue() : route.abort());
   await page.goto(base,{timeout:12000});
   await page.getByText('本机测试服务可用',{exact:true}).waitFor({timeout:8000});
   console.log('Browser GET page and JS health PASS');
 } finally { await browser.close(); }
})().catch(e=>{console.error('Browser failed: '+e.name);process.exitCode=1});
