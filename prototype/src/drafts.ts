import {computed,ref} from 'vue'
import {canOrder,type Material,type Line} from './purchase'

type ListData={rows:Material[],origins:string[],selected:number[],holds:string[]}
type Draft=ListData&{id:number,params:string[],source:string,undo?:ListData}
function copy(data:ListData):ListData{
  return {rows:data.rows.map(row=>[...row]),origins:[...data.origins],selected:[...data.selected],holds:[...data.holds]}
}
export function useDrafts(template:Material[],initial:string[]){
  const drafts=ref<Draft[]>([]),activeId=ref(0)
  const draft=computed(()=>drafts.value.find(d=>d.id===activeId.value)!)
  function add(params:string[],source='演示清单',items=template.slice(0,-1),origins=items.map(()=>'演示物料')){
    const id=drafts.value.length+1
    drafts.value.unshift({id,params:[...params],source,rows:[...items.map(r=>[...r]),[...template[template.length-1]]],
      origins:[...origins,'待签认'],selected:[],holds:[]})
    activeId.value=id
  }
  add(initial)
  draft.value.selected=[0,1,3,4,5]
  const rows=computed(()=>draft.value.rows)
  const selected=computed({get:()=>draft.value.selected,set:(ids:number[])=>{draft.value.selected=ids}})
  const same=(a:string[],b:string[])=>a.every((v,i)=>v===b[i])
  function switchTo(params:string[]){
    if(same(draft.value.params,params))return ''
    const existing=drafts.value.find(d=>same(d.params,params))
    if(existing)activeId.value=existing.id
    else add(params)
    return existing?'已恢复该配置的草稿':'已新建独立草稿，原配置保留在草稿列表中'
  }
  function apply(lines:Line[],mode:'append'|'edit'|'replace',holds:string[]){
    const d=draft.value
    d.undo=copy(d)
    const before=new Set(d.selected)
    const append=mode==='append'
    const materials=lines.map(l=>l.cells)
    const sources=lines.map(l=>l.origin||d.origins[l.source-1]||'手动新增')
    if(mode==='edit')d.selected=lines.flatMap((l,i)=>before.has(l.source-1)&&canOrder(l.cells)?[i]:[])
    if(mode==='replace')d.selected=[]
    d.origins=[...(append?d.origins.slice(0,-1):[]),...sources,'待签认']
    d.rows=[...(append?d.rows.slice(0,-1):[]),...materials,[...template[template.length-1]]]
    d.holds=mode==='replace'?holds:[...d.holds,...holds]
  }
  function undo(){
    const d=draft.value
    if(d.undo)Object.assign(d,d.undo,{undo:undefined})
  }
  return {drafts,draft,activeId,rows,selected,add,switchTo,apply,undo}
}
