import readExcelFile from 'read-excel-file/universal-single-thread'

export type Material = string[]
export const fields=['物料名称','规格型号','单位','需求数量','本次采购数量','备注']
const aliases=[
  ['品名','名称','物料','材料名称','零件名称','产品名称','货品名称','物品名称','项目名称','配件名称','商品名称','设备名称','零件名','物资名称','货物名称','材料','品项','name','item','partname','materialname','description'],
  ['型号规格','规格','型号','规格参数','规格及型号','型号及规格','尺寸','技术参数','参数','spec','model','specification','specifications'],
  ['计量单位','数量单位','采购单位','单位名称','unit','uom'],
  ['数量','用量','需要数量','需求量','使用数量','需用量','总数量','总用量','总数','合计数量','计划数量','所需数量','qty','quantity','requiredqty','demand'],
  ['采购量','采购数量','订购数量','订货数量','实购数量','购买数量','本次采购量','本次数量','本次下单数量','下单数量','申购数量','请购数量','采购数','purchaseqty','orderqty','purchasequantity'],
  ['说明','备注信息','附注','其他说明','描述','备注说明','note','notes','remark','remarks','comment']
]
const key=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/\([^)]*\)/g,'').replace(/[\s/\\,、:_.*\-【】\[\]]/g,'')
export function mapColumns(row:string[]){
  const labels=row.map(key)
  return fields.map((name,i)=>{
    for(const alias of [name,...aliases[i]]) {
      const at=labels.indexOf(key(alias))
      if(at>=0)return at
    }
    return -1
  })
}
export function isD26(cells:string[]){
  return cells.some(s=>/(^|[^a-z0-9])d[\s_\-]*26(?![a-z0-9])/i.test(s.normalize('NFKC')))
}
export function amount(s:string){
  const v=s.trim().normalize('NFKC')
  if (!/^(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)$/.test(v)) return NaN
  const n=Number(v.replaceAll(',',''))
  return n<=Number.MAX_SAFE_INTEGER?n:NaN
}
export function issue(cells:Material){
  if(isD26(cells))return 'D26 已锁定为待定'
  if(!cells[0].trim())return '请填写物料名称'
  if(!cells[2].trim())return '请填写单位'
  for(const j of [3,4]) if(!Number.isFinite(amount(cells[j])))return fields[j]+'须为非负数字'
  return ''
}
export function canOrder(row:Material){return !issue(row)&&amount(row[4])>0}
export type Line={source:number,cells:Material}
export type Sheet={name:string,grid:string[][],header:number,score:number}
export async function workbook(file:File){
  if(!/\.xlsx$/i.test(file.name))throw Error('请将文件另存为 .xlsx 格式后重试。')
  if(file.size>16*1024*1024)throw Error('文件超过 16 MB，请拆分工作簿后重试。')
  const data=await readExcelFile(await file.arrayBuffer()).catch(()=>{throw Error('无法读取文件，请检查是否加密或损坏，再另存为 .xlsx。')})
  const sheets:Sheet[]=data.map(({sheet,data})=>{
    const grid=data.map(row=>row.map(c=>c==null?'':c instanceof Date?c.toISOString().slice(0,10):String(c).trim()))
    let header=0,score=0
    grid.forEach((row,i)=>{
      const cols=mapColumns(row)
      const n=cols.filter(c=>c>=0).length+(cols[0]>=0?3:0)+(cols[3]>=0||cols[4]>=0?3:0)
      if(n>score){header=i;score=n}
    })
    return {name:sheet,grid,header,score}
  })
  if(!sheets.some(s=>s.grid.length))throw Error('未找到工作表数据，请检查文件。')
  return sheets
}

export function metadata(grid:string[][],header:number){
  const tags=[['塔型','塔型型号','冷却塔型号','塔型号','设备型号'],['塔数量','塔数','塔台数','台数','冷却塔数量','整塔数量','数量'],['配置','方案','配置方案','配置或规格','配置规格','规格配置']]
  const values=['','','']
  for(const row of grid.slice(0,header))row.forEach((cell,i)=>{
    const [name,...rest]=cell.split(/[:：]/)
    const index=tags.findIndex(t=>t.includes(key(name)))
    if(index<0)return
    const value=rest.join('：').trim()||row.slice(i+1).find(v=>v)||''
    if(value&&!tags.flat().includes(key(value))) values[index]=value
  })
  return values
}

export function materialize(grid:string[][],header:number,map:number[]){
  const lines:Line[]=[]
  let protectedRows=0,summary=0
  grid.forEach((row,i)=>{
    if(i<=header||!row.some(Boolean))return
    if(isD26(row)){protectedRows++;return}
    const cells=map.map(j=>row[j]??'')
    if(!cells.some(Boolean))return
    if(row.slice(0,4).some(s=>/^(总计|合计|小计|总合计|合共|subtotal|total)[:：]?$/i.test(s))||
      (mapColumns(row)[0]>=0&&mapColumns(row).filter(c=>c>=0).length>=3)){summary++;return}
    if(map[3]<0)cells[3]=cells[4]
    if(map[4]<0)cells[4]=cells[3]
    lines.push({source:i+1,cells})
  })
  return {lines,protectedRows,summary}
}
