export const categories=['CAD 图纸','Inventor 模型','配套文件']
export type RecordData={name:string,type:string,version:string,desc:string,scope:string,links:number[],file:File|null}
export type DocumentItem=RecordData & {id:number,sample:boolean}
const samples=[
 {name:'冷却塔总装布置图.dwg',type:'CAD 图纸',fmt:'DWG',version:'V1.3',desc:'整塔外形与布置示意',links:[2,4]},
 {name:'喷淋管路装配图.dwg',type:'CAD 图纸',fmt:'DWG',version:'V1.1',desc:'喷淋管路布置示意',links:[2,5]},
 {name:'整塔装配模型.iam',type:'Inventor 模型',fmt:'IAM',version:'V2.0',desc:'装配入口，关联风机子件',links:[0,1,3]},
 {name:'风机支架零件.ipt',type:'Inventor 模型',fmt:'IPT',version:'V1.2',desc:'整塔装配中的支架零件',links:[2]},
 {name:'安装技术说明.pdf',type:'配套文件',fmt:'PDF',version:'V1.0',desc:'与总装布置图配套的技术说明',links:[0]},
 {name:'管路连接明细.pdf',type:'配套文件',fmt:'PDF',version:'V1.1',desc:'喷淋管路配套文件',links:[1]}
]

export function initialFiles():DocumentItem[]{
  return samples.map(({name,type,version,desc,links},id)=>({
    id,name,type,version,desc,links:[...new Set([...links,...samples.flatMap((s,i)=>s.links.includes(id)?[i]:[])])],
    sample:true,scope:'',file:null
  }))
}
export function format(item:RecordData){
  return (item.file?.name||item.name).match(/\.([a-z0-9]{1,15})$/i)?.[1].toUpperCase()||'文件'
}
export function category(name:string){
  return categories[/\.(dwg|dxf|dwt)$/i.test(name)?0:/\.(iam|ipt|idw|ipn)$/i.test(name)?1:2]
}
export function sizeText(n:number){
  return n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB'
}
export function identity(item:RecordData){
  return JSON.stringify([item.name,item.version].map(s=>s.trim().normalize('NFKC').toLowerCase()))
}
// Keep relations on both ends and refer to stable IDs, independent of sorting.
export function saveFiles(files:DocumentItem[],entries:RecordData[],editId?:number){
  const old=files.find(item=>item.id===editId)
  let next=files.reduce((n,item)=>Math.max(n,item.id+1),0)
  const updates:DocumentItem[]=entries.map(item=>({
    ...item,id:old?.id??next++,sample:false,name:item.name.trim(),version:item.version.trim(),
    desc:item.desc.trim(),scope:item.scope.trim(),links:[...item.links]
  }))
  const result=files.map(item=>{
    if(item.id===editId)return updates[0]
    const links=item.links.filter(id=>id!==editId)
    for(const update of updates)if(update.links.includes(item.id))links.push(update.id)
    return {...item,links}
  })
  return old?result:[...updates,...result]
}

export function download(blob:Blob,name:string){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}

// Length-prefixed UTF-8 manifest and original bytes. No decoding, executing or
// embedding attachments into HTML. Blob slices keep large CAD files off the JS heap.
const signature='LCTERA1\n'
const maxManifest=16*1024*1024
export function bundle(items:DocumentItem[]){
  const parts:Blob[]=[]
  const manifest=items.map(({file,...rest})=>{
    if(file)parts.push(file)
    return {...rest,file:file?{name:file.name,size:file.size}:null}
  })
  const index=new TextEncoder().encode(JSON.stringify(manifest))
  if(index.length>maxManifest)throw Error('资料索引超过 16 MB，请减少记录或说明后重试。')
  const length=new DataView(new ArrayBuffer(4))
  length.setUint32(0,index.length)
  return new Blob([signature,length,index,...parts],{type:'application/octet-stream'})
}

export async function readBundle(pack:File):Promise<DocumentItem[]>{
  const invalid=()=>{throw Error('资料包格式不正确或内容不完整，原资料库已保留。')}
  if(pack.size<12||await pack.slice(0,8).text()!==signature)return invalid()
  const n=new DataView(await pack.slice(8,12).arrayBuffer()).getUint32(0)
  let offset=12+n
  if(n>maxManifest||offset>pack.size)return invalid()
  let records:unknown
  try{records=JSON.parse(await pack.slice(12,offset).text())}catch{return invalid()}
  if(!Array.isArray(records)||!records.length)return invalid()
  const ids=new Map<number,Set<number>>(),keys=new Set<string>()
  const items:DocumentItem[]=records.map(raw=>{
    if(!raw||typeof raw!=='object')return invalid()
    const {id,name,type,version,desc,scope,links,file,sample}=raw
    if(!Number.isSafeInteger(id)||id<0||id>0xffffffff||ids.has(id)||typeof sample!=='boolean'||
      ![name,type,version,desc,scope].every(s=>typeof s==='string')||!name.trim()||!version.trim()||
      !categories.includes(type)||!Array.isArray(links)||links.includes(id)||new Set(links).size!==links.length)return invalid()
    ids.set(id,new Set(links))
    let attachment:File|null=null
    if(file!==null){
      if(sample||!file||typeof file.name!=='string'||!file.name.trim()||/[\\/\0]/.test(file.name)||
        !Number.isSafeInteger(file.size)||file.size<0||file.size>pack.size-offset)return invalid()
      attachment=new File([pack.slice(offset,offset+file.size)],file.name,{type:'application/octet-stream'})
      offset+=file.size
    }
    const item={id,name,type,version,desc,scope,links,file:attachment,sample}
    const key=identity(item)
    if(keys.has(key))return invalid()
    keys.add(key)
    return item
  })
  if(offset!==pack.size||items.some(item=>item.links.some(id=>!ids.get(id)?.has(item.id))))return invalid()
  return items
}
