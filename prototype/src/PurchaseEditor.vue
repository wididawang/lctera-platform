<script setup lang="ts">
import {computed,nextTick,ref,shallowRef} from 'vue'
import {FileSpreadsheet, PencilLine, Plus, Trash2, Upload, X, LockKeyhole} from 'lucide-vue-next'
import {fields, issue, mapColumns, materialize, metadata, workbook, type Line, type Material, type Sheet} from './purchase'
const props=defineProps<{rows:Material[]}>()
const emit=defineEmits<{commit:[rows:Line[], mode:'edit'|'append'|'replace',params:string[]]}>()
const modal=ref<HTMLDialogElement>(), picker=ref<HTMLInputElement>(),body=ref<HTMLElement>()
const sheets=shallowRef<Sheet[]>([])
const page=ref(0), header=ref(1), mapping=ref<number[]>([]), lines=ref<Line[]>([])
const importing=ref(false),busy=ref(false),fileName=ref(''),error=ref('')
const mode=ref<'append'|'replace'>('append')
const ignored=ref(0),locked=ref(0),params=ref<string[]>([]),syncParams=ref(false)
const sheet=computed(()=>sheets.value[page.value])
const titles=computed(()=>sheet.value?.grid[header.value-1]||[])
const mapError=computed(()=>{
  if(!importing.value)return ''
  if(!Number.isInteger(header.value)||header.value<1||header.value>sheet.value?.grid.length)return '请选择有效的表头行'
  const indexes=mapping.value.filter(n=>n>=0)
  if(new Set(indexes).size!==indexes.length)return '同一列不能同时对应多个字段'
  if(mapping.value[0]<0||mapping.value[3]<0&&mapping.value[4]<0)return '请匹配物料名称和至少一列数量'
  return ''
})
const invalid=computed(()=>lines.value.filter(l=>issue(l.cells)))
const quantityError=computed(()=>syncParams.value&&params.value[1]&&(!/^\d+$/.test(params.value[1])||!Number.isSafeInteger(Number(params.value[1]))||Number(params.value[1])<1))
let generation=0,seq=0
function open(isImport:boolean){
  importing.value=isImport
  error.value=fileName.value=''
  busy.value=syncParams.value=false
  mode.value='append'
  sheets.value=[]
  params.value=[]
  lines.value=isImport?[]:props.rows.slice(0,-1).map((row,i)=>({source:i+1,cells:[...row]}))
  modal.value?.showModal()
}
function close(){
  generation++
  modal.value?.close()
  sheets.value=[]
  lines.value=[]
  params.value=[]
  fileName.value=''
  busy.value=false
}
function rebuild(){
  if(!sheet.value||mapError.value){lines.value=[];return}
  const result=materialize(sheet.value.grid,header.value-1,mapping.value)
  lines.value=result.lines
  ignored.value=result.summary
  locked.value=result.protectedRows
}
function setHeader(){
  mapping.value=mapColumns(titles.value)
  params.value=metadata(sheet.value.grid,header.value-1)
  params.value[1]=params.value[1].replace(/\s*台$/,'')
  syncParams.value=false
  rebuild()
}
function changeSheet(){
  header.value=sheet.value.header+1
  setHeader()
}
async function read(file?:File){
  if(!file)return
  const current=++generation
  busy.value=true
  sheets.value=[]
  params.value=[]
  lines.value=[]
  error.value=''
  fileName.value=file.name
  if(picker.value)picker.value.value=''
  try{
    const data=await workbook(file)
    if(generation!==current)return
    sheets.value=data
    page.value=data.reduce((i,s,j)=>s.score>data[i].score||!data[i].grid.length?j:i,0)
    changeSheet()
  }catch(e){
    if(current===generation)error.value=e instanceof Error?e.message:'读取失败，请检查文件。'
  }finally{if(current===generation)busy.value=false}
}
function add(){
  lines.value.push({source:--seq,cells:fields.map(()=>'')})
  nextTick(()=>body.value?.querySelector<HTMLInputElement>('tbody tr:last-child input')?.focus())
}
function save(){
  if(invalid.value.length||quantityError.value||mapError.value||!lines.value.length)return
  const clean=lines.value.map(l=>({source:l.source,cells:l.cells.map(s=>s.trim())}))
  emit('commit',clean,importing.value?mode.value:'edit',syncParams.value?params.value.map(s=>s.trim()):[])
  close()
}
function jump(){
  body.value?.querySelector('tr.invalid')?.scrollIntoView({block:'center'})
}
function letter(k:number):string{return (k>=26?letter(Math.floor(k/26)-1):'')+String.fromCharCode(65+k%26)}
</script>
<template>
 <div class="edTools">
  <button class="secondary" @click="open(false)"><PencilLine/>编辑清单</button>
  <button class="primary" @click="open(true)"><FileSpreadsheet/>导入 Excel</button>
 </div>
 <dialog ref="modal" class="editor" aria-labelledby="editTitle" @cancel.prevent="close">
  <div class="edHead">
   <div class="tile"><FileSpreadsheet v-if="importing"/><PencilLine v-else/></div>
   <div><h2 id="editTitle">{{importing?'导入 Excel 采购清单':'编辑采购清单'}}</h2>
    <small>{{importing?'文件只在本机读取，确认后才会写入清单。':'可直接修改各列，使用 Tab 切换单元格。'}}</small></div>
   <button class="close" aria-label="关闭编辑" @click="close"><X/></button>
  </div>
  <div class="edBody" ref="body">
   <template v-if="importing">
    <input type="file" hidden accept=".xlsx" aria-label="选择 Excel 文件" ref="picker" @change="read(picker?.files?.[0])">
    <button v-if="!sheet" class="drop" :disabled="busy" @click="picker?.click()" @dragover.prevent @drop.prevent="read($event.dataTransfer?.files[0])">
     <Upload/><strong>{{busy?'正在识别参数…':'选择 Excel 文件或拖到这里'}}</strong>
     <span>支持 .xlsx，最大 16 MB。自动查找工作表、表头和物料参数。</span>
    </button>
    <p v-if="error" class="warn" role="alert">{{error}}</p>
    <template v-if="sheet">
     <div class="fileOptions">
      <button class="text change" @click="picker?.click()"><FileSpreadsheet/><span>{{fileName}}</span> 换文件</button>
      <label>工作表<select v-model="page" @change="changeSheet"><option v-for="(s,i) in sheets" :key="i" :value="i">{{s.name}}</option></select></label>
      <label>表头行<input type="number" v-model.number="header" min="1" :max="sheet.grid.length" @change="setHeader"></label>
      <label>导入方式<select v-model="mode"><option value="append">追加到清单</option><option value="replace">替换原清单</option></select></label>
     </div>
     <div v-if="params.some(Boolean)" class="meta">
      <span v-for="(v,i) in params" :key="i" v-show="v">{{['塔型','塔数量','配置'][i]}}　<b>{{v}}</b></span>
      <label><input type="checkbox" v-model="syncParams">同步已识别的选型</label>
     </div>
     <p class="warn" v-if="quantityError">塔数量须为正整数，请取消同步或修正源表。</p>
     <details class="mapping" :open="!!mapError">
      <summary>字段匹配　{{mapping.filter(n=>n>=0).length}} / 6　<span>调整工作表、表头或列匹配会重新读取预览</span></summary>
      <div class="mapGrid"><label v-for="(f,i) in fields" :key="f">{{f}}
       <select v-model="mapping[i]" @change="rebuild">
        <option :value="-1">未匹配</option>
        <option v-for="(name,j) in titles" :key="j" :value="j">{{letter(j)}}　{{name||'无列名'}}</option>
       </select></label></div>
     </details>
     <p v-if="mapError" class="warn">{{mapError}}</p>
     <template v-else>
      <p v-if="mapping[3]<0||mapping[4]<0" class="noticeLine">只匹配到一列数量，需求和采购暂用同一数值，请核对。</p>
      <p v-if="locked||ignored" class="noticeLine">已跳过 {{locked}} 行 D26 和 {{ignored}} 行合计或重复表头。D26 仍为待定。</p>
      <p v-if="mode==='replace'" class="warn">确认后将替换原有 {{rows.length-1}} 条可编辑物料，并清空勾选。已创建的订单不变。</p>
     </template>
    </template>
   </template>
   <template v-if="!importing||sheet&&!mapError">
    <div class="edSummary"><strong>{{importing?'导入预览':'物料明细'}}　{{lines.length}} 项</strong>
     <button v-if="invalid.length" class="warn" @click="jump">{{invalid.length}} 行待修正，点击定位</button>
     <button class="text" @click="add"><Plus/>新增一行</button>
    </div>
    <div class="gridPane">
     <table class="edTable">
      <thead><tr><th>{{importing?'原行':'序号'}}</th><th v-for="(f,i) in fields" :key="f" :class="{numeric:i===3||i===4}">{{f}}</th><th>操作</th></tr></thead>
      <tbody><tr v-for="(line,i) in lines" :key="line.source" :class="{invalid:issue(line.cells)}">
       <td>{{importing?(line.source>0?line.source:'新'):i+1}}</td>
       <td v-for="(f,j) in fields" :key="f"><input v-model="line.cells[j]" :aria-label="f+' 第'+(i+1)+'行'" :class="{numeric:j===3||j===4}" :inputmode="j===3||j===4?'decimal':'text'" :placeholder="j===1||j===5?'选填':'必填'">
        <small v-if="j===0&&issue(line.cells)">{{issue(line.cells)}}</small></td>
       <td><button class="trash" :aria-label="'删除第'+(i+1)+'行'" title="移除此行" @click="lines.splice(i,1)"><Trash2/></button></td>
      </tr></tbody>
     </table>
    </div>
    <p v-if="!lines.length" class="noticeLine">没有可写入的明细。请检查表头或新增一行。</p>
    <p class="lock"><LockKeyhole/>辅机 D26 保持待定。采购数量为 0 的物料可留在清单中，不参与下单。</p>
   </template>
  </div>
  <div class="edFoot"><button class="secondary" @click="close">取消</button>
   <button class="primary" :disabled="!lines.length||!!invalid.length||!!mapError||!!quantityError||busy" @click="save">{{importing?(mode==='append'?'确认追加':'确认替换'):'保存修改'}}</button>
  </div>
 </dialog>
</template>
<style scoped>
.edTools,.edHead,.fileOptions,.edSummary,.edFoot,.meta,.lock,.fileOptions label,.meta label{display:flex;align-items:center;gap:10px}
.edTools button{min-height:35px;padding:0 13px;gap:6px;font-size:13px}
.editor{width:min(1120px,97vw);max-width:97vw;max-height:94dvh;color:var(--ink)}
.editor[open]{display:flex;flex-direction:column}
.edHead,.edFoot{padding:16px 23px;flex:none}
.edHead{border-bottom:1px solid var(--line)}
.edHead .close,.edSummary .text{margin-left:auto}
.edBody{padding:16px 23px;overflow:auto;min-height:0}
.edFoot{border-top:1px solid var(--line);justify-content:flex-end}
.edHead small,.lock,.noticeLine,summary span,.drop span{font-size:12px;color:#607985;font-weight:400}
.drop{width:100%;padding:44px 16px;flex-direction:column;border:1px dashed #81bcb4;background:#f3faf8;color:var(--teal);border-radius:11px;white-space:normal}
.drop:hover{background:#e7f7f3}
.drop svg{width:30px;height:30px}
.fileOptions,.meta,.edSummary{flex-wrap:wrap}
.fileOptions label,.meta label,.mapGrid label{margin:0;font-size:12px;gap:6px}
.change{margin-right:auto;max-width:100%}
.change span{max-width:190px;overflow:hidden;text-overflow:ellipsis}
.editor input:not([type=checkbox]),.editor select{height:34px;border:1px solid #d1dfe3;border-radius:6px;padding:0 8px;font-size:13px;font-weight:400;min-width:0;background:white;color:var(--ink)}
.editor select{appearance:auto}
.fileOptions select{width:auto;max-width:190px}
.fileOptions input{width:64px}
.meta{font-size:12px;background:#eaf6f4;padding:10px 13px;border-radius:6px;margin:12px 0;overflow-wrap:anywhere}
.meta label{margin-left:auto;color:var(--teal);cursor:pointer}
.meta input{accent-color:var(--teal)}
.mapping{background:#f4f7fa;padding:10px 13px;border-radius:7px;margin:11px 0}
summary{cursor:pointer;font-weight:600;font-size:13px}
.mapGrid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px;margin-top:10px}
.mapGrid select{display:block;margin-top:4px}
.edSummary{min-height:36px;margin-bottom:6px}
.gridPane{overflow:auto;border-radius:8px;border:1px solid var(--line);max-height:46vh}
.edTable{table-layout:fixed;min-width:840px}
.edTable th,.edTable td{padding:6px;border:none;border-bottom:1px solid #e1e9eb;vertical-align:top;height:auto}
.edTable th{padding:10px 12px;position:sticky;top:0;z-index:1}
.edTable th:first-child,.edTable th:last-child{width:57px}
.edTable th:nth-child(4){width:9%}
.edTable th:nth-child(5){width:12%}
.edTable th:nth-child(6){width:14%}
.edTable td:first-child,.edTable td:last-child{vertical-align:middle;text-align:center;color:#69818e}
.edTable td input:not([type=checkbox]){width:100%;border-color:transparent;background:#f7f9fb}
.edTable td input:not([type=checkbox]):focus,.edTable td input:not([type=checkbox]):hover{border-color:#69b5a6;background:#fff;outline-offset:0}
.edTable .numeric{text-align:right;font-variant-numeric:tabular-nums}
.invalid{background:#fff7ee}
.invalid small,.warn{display:block;font-size:12px;color:#b04424;white-space:normal}
.noticeLine,p.warn,.lock{margin:9px 0}
.lock svg,.trash svg{width:16px}
.trash{width:32px;height:32px;border-radius:6px}
.trash:hover{color:#b23b2c;background:#fae8e7}
@media(max-width:880px){.mapGrid{grid-template-columns:repeat(3,minmax(0,1fr))}.edHead,.edFoot,.edBody{padding:12px}.edHead small{display:none}.edTools{gap:6px}.edTools button{padding-inline:9px}}
@media(max-width:560px){.mapGrid{grid-template-columns:repeat(2,minmax(0,1fr))}.edTools{width:100%}.edTools button{flex:1}.edSummary{gap:6px}.fileOptions label{max-width:100%}.fileOptions select{max-width:150px}}
</style>
