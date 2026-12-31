// Synthetic Excel inputs. Use shared strings here to cover a different XLSX
// representation from the application's inline-string exports.
const {zipSync,strToU8}=require('fflate')
const {mkdirSync,writeFileSync}=require('node:fs')
const {resolve,join}=require('node:path')
const header=['物料名称','规格型号','单位','需求数量','本次采购数量','备注']
const sample=[
 ['采购清单',[
  ['物料名称','规格型号','计量单位','需求数量','本次采购数量','备注'],
  ['示例风机','AX-900 / 3 kW','台',3,2,'模拟物料'],
  ['示例分管','DN80 PVC','米',12.5,10.5,'含小数用量'],
  ['示例法兰','DN200 8孔','片',4,4,'模拟物料']
 ]]
]
const variants=[
 ['封面',[['演示数据']]],
 ['其它表头',[
  ['采购演示'],
  ['塔型','DEMO-320T','塔数量',2,'配置','低噪型'],
  ['序号','型号规格','品名','采购量','需求量','单位','说明','物料编码'],
  [1,'DN50','模拟阀门',2.5,3,'只','备注甲','V01'],
  [2,'A-1','测试电机','错误',5,'台','请修正','M02'],
  [3,'未定','辅机',0,0,'台','不应导入','D26'],
  [null,null,'合计',0]
 ]],
 ['单数量',[['品名','单位','数量'],['测试水管','米',3.4]]],
 ['自定义',[['零件描述','尺寸参数','单位','采购数量'],['试验件','PN16','套',5]]]
]
const qa=[
 ['待定与备注',[
  ['仅用于模拟测试，请勿用于采购'],
  ['塔型','DEMO-320T',null,'台数',2],['方案','低噪型'],
  ['序号','物料名称','规格型号','采购数量','单位','备注'],
  [1,'模拟接头','QA-J',3,'个','与 D26 分开采购'],
  ...Array.from({length:20},(_,i)=>[i+2,'模拟件'+(i+2),'QA',i+2,'个','测试']),
  [22,'辅机','暂定']
 ]],
 ['重复数量列',[['物料名称','单位','数量','数量'],['模拟风机','台',2,1]]],
 ['与现有选型不同',[
  ['塔型','DEMO-320T','台数',2,'方案','低噪型'],
  header,['模拟测试水泵','QA-P','台',2,1,'纯模拟']
 ]]
]

function workbook(sheets){
 const ns='http://schemas.openxmlformats.org/'
 const main=ns+'spreadsheetml/2006/main',rel=ns+'officeDocument/2006/relationships'
 const mime='application/vnd.openxmlformats-officedocument.spreadsheetml.'
 const xml=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
 const links=body=>strToU8('<Relationships xmlns="'+ns+'package/2006/relationships">'+body+'</Relationships>')
 const parts={},strings=new Map()
 let tabs='',targets='',types=''
 for(const [i,[name,rows]] of sheets.entries()){
  const id=i+1,path='worksheets/sheet'+id+'.xml'
  tabs+='<sheet name="'+xml(name)+'" sheetId="'+id+'" r:id="rId'+id+'"/>'
  targets+='<Relationship Id="rId'+id+'" Type="'+rel+'/worksheet" Target="'+path+'"/>'
  types+='<Override PartName="/xl/'+path+'" ContentType="'+mime+'worksheet+xml"/>'
  const body=rows.map((row,r)=>'<row r="'+(r+1)+'">'+row.map((value,c)=>{
   if(value==null)return ''
   const ref=String.fromCharCode(65+c)+(r+1)
   const text=typeof value==='string'
   if(text&&!strings.has(value))strings.set(value,strings.size)
   return '<c r="'+ref+'" t="'+(text?'s':'n')+'"><v>'+(text?strings.get(value):value)+'</v></c>'
  }).join('')+'</row>').join('')
  parts['xl/'+path]=strToU8('<worksheet xmlns="'+main+'"><sheetData>'+body+'</sheetData></worksheet>')
 }
 parts['_rels/.rels']=links('<Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/>')
 parts['xl/workbook.xml']=strToU8('<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets>'+tabs+'</sheets></workbook>')
 parts['xl/_rels/workbook.xml.rels']=links(targets+'<Relationship Id="strings" Type="'+rel+'/sharedStrings" Target="sharedStrings.xml"/>')
 parts['xl/sharedStrings.xml']=strToU8('<sst xmlns="'+main+'">'+[...strings.keys()].map(s=>'<si><t>'+xml(s)+'</t></si>').join('')+'</sst>')
 parts['[Content_Types].xml']=strToU8('<Types xmlns="'+ns+'package/2006/content-types">'+
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
  '<Default Extension="xml" ContentType="application/xml"/>'+
  '<Override PartName="/xl/workbook.xml" ContentType="'+mime+'sheet.main+xml"/>'+
  '<Override PartName="/xl/sharedStrings.xml" ContentType="'+mime+'sharedStrings+xml"/>'+types+'</Types>')
 return zipSync(parts)
}
const dir=resolve(process.argv[2]||'../var/regression')
mkdirSync(dir,{recursive:true})
for(const [name,data] of [['采购清单导入示例',sample],['variants',variants],['qa',qa]]){
 writeFileSync(join(dir,name+'.xlsx'),workbook(data))
 console.log(name,data.length,'sheets')
}
