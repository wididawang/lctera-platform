import { strToU8, zipSync } from 'fflate'
import { amount, fields, review, type Material } from './purchase'

const xml=(text:string)=>text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'')
  .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const ns='http://schemas.openxmlformats.org/'
const main=ns+'spreadsheetml/2006/main'
const rel=ns+'officeDocument/2006/relationships'
const mime='application/vnd.openxmlformats-officedocument.spreadsheetml.'
const relationships=(links:string)=>strToU8('<Relationships xmlns="'+ns+'package/2006/relationships">'+links+'</Relationships>')

// Only literal strings and finite quantities. Never interpret imported names as formulas.
export function makeWorkbook(sheets:{name:string,rows:(string|number)[][]}[]){
  const parts:Record<string,Uint8Array>={}
  let links='',tabs='',types=''
  sheets.forEach(({name,rows},i)=>{
    const id=i+1,path='worksheets/sheet'+id+'.xml'
    tabs+='<sheet name="'+xml(name)+'" sheetId="'+id+'" r:id="rId'+id+'"/>'
    links+='<Relationship Id="rId'+id+'" Type="'+rel+'/worksheet" Target="'+path+'"/>'
    types+='<Override PartName="/xl/'+path+'" ContentType="'+mime+'worksheet+xml"/>'
    const data=rows.map((row,r)=>'<row r="'+(r+1)+'">'+row.map((v,c)=>{
      const pos=String.fromCharCode(65+c)+(r+1)
      return typeof v==='number'&&Number.isFinite(v)?'<c r="'+pos+'"><v>'+v+'</v></c>':
        '<c r="'+pos+'" t="inlineStr"><is><t xml:space="preserve">'+xml(String(v))+'</t></is></c>'
    }).join('')+'</row>').join('')
    const cols=[26,30,12,16,20,32,31,32].map((w,j)=>'<col min="'+(j+1)+'" max="'+(j+1)+'" width="'+w+'" customWidth="1"/>').join('')
    parts['xl/'+path]=strToU8('<worksheet xmlns="'+main+'"><cols>'+cols+'</cols><sheetData>'+data+'</sheetData></worksheet>')
  })
  parts['[Content_Types].xml']=strToU8('<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="'+mime+'sheet.main+xml"/>'+types+'</Types>')
  parts['_rels/.rels']=relationships('<Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/>')
  parts['xl/_rels/workbook.xml.rels']=relationships(links)
  parts['xl/workbook.xml']=strToU8('<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets>'+tabs+'</sheets></workbook>')
  return zipSync(parts)
}

export function downloadList(config:string[],lines:Material[],origins:string[],id='草稿',reason=''){
  const data=makeWorkbook([{name:'模拟采购清单',rows:[
    ['演示数据，禁止正式采购',id,'复核说明',reason],
    ['塔型',config[0],'台数',Number(config[1]),'方案',config[2]],
    [...fields,'来源','复核提示'],
    ...lines.map((row,i)=>[row[0],row[1],row[2],amount(row[3]),amount(row[4]),row[5],origins[i],review(row)])
  ]}])
  downloadWorkbook(data,'模拟采购-'+id+'-'+config[0]+'-'+config[1]+'台')
}

export function downloadWorkbook(data:Uint8Array,filename:string){
  const url=URL.createObjectURL(new Blob([new Uint8Array(data)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))
  const a=document.createElement('a')
  a.href=url
  a.download=filename.replace(/[\\/:*?"<>|]/g,'_')+'.xlsx'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
