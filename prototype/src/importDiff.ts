import {amount, type Line, type Material} from './purchase'

type Mode = 'append' | 'replace' | 'new'
type Entry = {label:string, cells:Material}
type Group = {key:string, before:Entry[], incoming:Entry[]}

// A comparison hint, never a part ID. Keep punctuation and internal spaces.
function identity(row:Material){
  return JSON.stringify(row.slice(0,3).map(s=>s.normalize('NFKC').trim().toLowerCase()))
}

function sameRow(a:Material,b:Material){
  return a.every((value,i)=>i===3||i===4
    ? amount(value)===amount(b[i])
    : value.trim()===b[i].trim())
}

function classify(group:Group, mode:Mode){
  const {before,incoming}=group
  if(!incoming.length) return mode==='replace'?'移除':''
  if(incoming.length>1 || (mode==='append' && before.length)) return '疑似重复'
  if(!before.length) return '新增'
  if(before.length>1) return '多行变更'
  return sameRow(before[0].cells,incoming[0].cells)?'不变':'修改'
}

export function compareImport(current:Material[],lines:Line[],mode:Mode){
  const groups=new Map<string,Group>()
  function get(row:Material){
    const key=identity(row)
    if(!groups.has(key))groups.set(key,{key,before:[],incoming:[]})
    return groups.get(key)!
  }
  if(mode!=='new')current.forEach((cells,i)=>{
    get(cells).before.push({label:'原清单 '+(i+1),cells})
  })
  for(const {cells,source} of lines){
    get(cells).incoming.push({label:source>0?'表格第 '+source+' 行':'手动新增',cells})
  }
  const changes=[]
  const counts:Record<string,number>={}
  for(const group of groups.values()){
    const kind=classify(group,mode)
    if(!kind)continue
    counts[kind]=(counts[kind]||0)+1
    if(kind!=='不变' && (mode==='replace'||kind==='疑似重复')){
      changes.push({...group,kind})
    }
  }
  const summary=mode==='replace'
    ? ['新增','修改','移除','多行变更','不变'].filter(k=>counts[k]).map(k=>k+' '+counts[k]+' 组').join(' · ')
    : (mode==='append'?'追加 ':'另建草稿 ')+lines.length+' 行'
  const duplicates=counts['疑似重复']||0
  changes.sort((a,b)=>Number(b.kind==='疑似重复')-Number(a.kind==='疑似重复'))
  return {changes,duplicates,summary}
}
