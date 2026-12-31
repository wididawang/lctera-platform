<script setup lang="ts">
import {computed,ref,nextTick} from 'vue'
import {Archive,ArchiveRestore,Check,ChevronRight,Download,FileBox,FileText,Info,Link2,Paperclip,PencilLine,Plus,ScanLine,Search,Trash2,Upload,X} from 'lucide-vue-next'
import {bundle,categories,category,download,format,identity,readBundle,saveFiles,sizeText,type DocumentItem,type RecordData} from './library'

const files=defineModel<DocumentItem[]>({required:true})
defineProps<{selection:string}>()
const dialog=ref<HTMLDialogElement>(),picker=ref<HTMLInputElement>(),restorePicker=ref<HTMLInputElement>()
const tab=ref('全部文件'),query=ref(''),status=ref(''),alert=ref(''),reading=ref(false)
const mode=ref<'edit'|'detail'|'remove'|'restore'|'backup'>('edit')
const current=ref<DocumentItem>(),pending=ref<DocumentItem[]>([])
const rows=ref<RecordData[]>([]),scope=ref(''),desc=ref(''),links=ref<number[]>([]),linkQuery=ref('')
const editing=computed(()=>!!current.value)
const attached=computed(()=>files.value.filter(f=>f.file).length)
const countSize=(items:DocumentItem[])=>sizeText(items.reduce((n,f)=>n+(f.file?.size||0),0))
const match=(f:DocumentItem,q:string)=>[f.name,f.file?.name,f.type,format(f),f.version,f.desc,f.scope].join(' ').toLowerCase().includes(q.trim().toLowerCase())
const visible=computed(()=>files.value.filter(f=>(tab.value==='全部文件'||f.type===tab.value)&&match(f,query.value)))
const targets=computed(()=>files.value.filter(f=>f.id!==current.value?.id&&match(f,linkQuery.value)))
const related=computed(()=>files.value.filter(f=>current.value?.links.includes(f.id)))
const title=computed(()=>({edit:editing.value?'编辑文件':'新增文件',detail:'文件详情',remove:'移除文件',restore:'恢复资料包',backup:'导出资料包'})[mode.value])
const error=computed(()=>{
  const keys=new Set(files.value.filter(f=>f.id!==current.value?.id).map(identity))
  for(const row of rows.value){
    if(!row.name.trim())return '请填写文件名称或选择本机文件。'
    if(!row.version.trim())return '请填写版本。'
    if(keys.has(identity(row)))return '「'+row.name+'」已有相同版本，请更改名称或版本。'
    keys.add(identity(row))
  }
  return ''
})
function clear(){tab.value='全部文件';query.value=''}
function show(next:typeof mode.value){
  mode.value=next
  status.value=alert.value=''
  if(!dialog.value?.open)dialog.value?.showModal()
  nextTick(()=>{dialog.value?.querySelector('.body')?.scrollTo(0,0)})
}
function close(){
  dialog.value?.close()
  pending.value=[]
  current.value=undefined
  rows.value=[]
  links.value=[]
}
function blank(file:File|null=null):RecordData{
  return {name:file?.name||'',file,version:'V1.0',type:category(file?.name||''),scope:'',desc:'',links:[]}
}
function edit(item?:DocumentItem){
  current.value=item
  rows.value=[item?{...item}:blank()]
  scope.value=item?.scope||''
  desc.value=item?.desc||''
  links.value=[...(item?.links||[])]
  linkQuery.value=''
  show('edit')
}
function add(){edit()}
defineExpose({add})
function pick(list?:FileList|null){
  const picked=Array.from(list||[])
  if(!picked.length)return
  if(editing.value||rows.value.length===1&&!rows.value[0].file){
    const first=rows.value[0],file=picked.shift()!
    if(!first.name.trim()||first.name===first.file?.name||editing.value&&!first.file&&first.name===current.value?.name){
      first.name=file.name
      first.type=category(file.name)
    }
    first.file=file
  }
  if(!editing.value)rows.value.push(...picked.map(file=>blank(file)))
  if(picker.value)picker.value.value=''
}
function detail(item:DocumentItem){
  current.value=item
  show('detail')
}
function save(){
  if(error.value||!rows.value.length)return
  const entries=rows.value.map(f=>({...f,scope:scope.value,desc:desc.value,links:links.value}))
  files.value=saveFiles(files.value,entries,current.value?.id)
  status.value=editing.value?'已保存文件修改':'已新增 '+entries.length+' 份资料'
  clear()
  close()
}
function remove(){
  const id=current.value!.id
  files.value=files.value.filter(f=>f.id!==id).map(f=>({...f,links:f.links.filter(i=>i!==id)}))
  status.value='已移除资料及其关联，本机原件不受影响。'
  close()
}
function backup(){
  try{
    download(bundle(files.value),'LCTERA-技术资料包.lctera')
    close()
    status.value='已请求下载，请检查资料包是否保存成功。'
  }catch(e){alert.value=e instanceof Error?e.message:'无法导出，请重试。'}
}
async function read(file?:File){
  if(!file||reading.value)return
  if(restorePicker.value)restorePicker.value.value=''
  reading.value=true
  status.value=alert.value=''
  try{
    pending.value=await readBundle(file)
    if(dialog.value)show('restore')
  }catch{alert.value='资料包格式不正确或内容不完整，原资料库已保留。'}
  finally{reading.value=false}
}
function restore(){
  files.value=pending.value
  status.value='已恢复 '+files.value.length+' 份资料'
  clear()
  close()
}
</script>

<template>
<section class="library" aria-label="技术资料库">
 <div class="card tablecard">
  <div class="shelf">
   <div><strong>资料库</strong><span>{{files.length}} 份资料　{{attached}} 个附件</span></div>
   <div>
    <button class="text" :disabled="!files.length||reading" @click="show('backup')"><Archive/>导出资料包</button>
    <button class="text" :disabled="reading" @click="restorePicker?.click()"><ArchiveRestore/>{{reading?'正在读取…':'恢复资料包'}}</button>
    <input hidden ref="restorePicker" type="file" accept=".lctera" aria-label="选择资料包" @change="read(restorePicker?.files?.[0])">
   </div>
  </div>
  <div class="toolbar filebar">
   <div class="tabs" role="group" aria-label="资料分类">
    <button v-for="t in ['全部文件',...categories]" :key="t" :class="{on:tab===t}" :aria-pressed="tab===t" @click="tab=t">{{t}}</button>
   </div>
   <div class="search"><Search/><input placeholder="搜索名称、版本或配置" aria-label="搜索资料" type="search" v-model="query"></div>
  </div>
  <div v-if="status" class="updated" role="status"><Check/>{{status}}<button aria-label="关闭提示" @click="status=''"><X/></button></div>
  <p class="problem" role="alert" v-if="alert&&!dialog?.open">{{alert}}</p>
  <table v-if="visible.length" class="filetable">
   <thead><tr><th>文件名称</th><th>类别</th><th>版本</th><th>适用配置</th><th>关联文件</th><th>操作</th></tr></thead>
   <tbody>
    <tr v-for="f in visible" :key="f.id">
     <td><button class="file" @click="detail(f)" :aria-label="'查看详情 '+f.name+' '+f.version">
      <span :class="['fileicon',format(f)]"><component :is="f.type===categories[0]?ScanLine:f.type===categories[1]?FileBox:FileText"/></span>
      <span><strong>{{f.name}}</strong><small>{{format(f)}} · {{f.file?sizeText(f.file.size):f.sample?'示例':'无附件'}}</small></span>
     </button></td>
     <td>{{f.type}}</td><td><span class="version">{{f.version}}</span></td>
     <td>{{f.scope||'未指定'}}</td>
     <td><button class="text" :aria-label="'查看关联 '+f.name" @click="detail(f)"><Link2/>{{f.links.length}} 个</button></td>
     <td><div class="tools">
      <button class="text" :aria-label="'编辑 '+f.name" @click="edit(f)"><PencilLine/>编辑</button>
      <button v-if="f.file" class="icon" :aria-label="'下载 '+f.name" title="下载原附件" @click="download(f.file,f.file.name)"><Download/></button>
      <button class="icon danger" :aria-label="'移除 '+f.name" title="移除资料" @click="current=f;show('remove')"><Trash2/></button>
     </div></td>
    </tr>
   </tbody>
  </table>
  <div v-else class="empty"><FileBox/><h2>{{files.length?'未找到相关文件':'资料库暂无文件'}}</h2>
   <button v-if="files.length" class="text" @click="clear">清空筛选</button>
   <button v-else class="text" @click="add"><Plus/>添加第一份资料</button>
  </div>
 </div>
 <p class="disclaimer"><Info/>附件只在本页使用，不上传服务器。刷新或关闭后清空，请提前导出资料包。示例仅含文件信息。</p>

 <dialog ref="dialog" aria-labelledby="library-title" @cancel.prevent="close">
  <div class="head"><div class="tile"><FileBox/></div><h2 id="library-title">{{title}}</h2>
   <button class="close" aria-label="关闭资料弹窗" @click="close"><X/></button>
  </div>
  <div class="body">
   <template v-if="mode==='edit'">
    <input type="file" hidden :multiple="!editing" ref="picker" aria-label="选择本机文件" @change="pick(picker?.files)">
    <button class="drop" @click="picker?.click()" @dragover.prevent @drop.prevent="pick($event.dataTransfer?.files)">
     <Upload/><strong>{{editing&&rows[0]?.file?'更换附件':'选择本机文件'}}</strong>
     <small>{{editing?'仅替换本页附件，不修改原件':'可多选或拖入文件，也可只登记资料信息'}}</small>
    </button>
    <div class="entry" v-for="(r,i) in rows" :key="i">
     <div class="attachment" v-if="r.file"><Paperclip/><span>{{r.file.name}} · {{sizeText(r.file.size)}}</span>
      <button class="text danger" @click="rows.length>1?rows.splice(i,1):r.file=null">{{rows.length>1?'移除此项':'取消附件'}}</button>
     </div>
     <div class="grid">
      <label>文件名称<input v-model="r.name" required placeholder="填写资料名称"></label>
      <label>文件类别<select v-model="r.type"><option v-for="t in categories" :key="t">{{t}}</option></select></label>
      <label>版本<input v-model="r.version" required placeholder="如 V1.0"></label>
     </div>
    </div>
    <p v-if="rows.length>1" class="hint">以下配置、说明与关联将用于本批 {{rows.length}} 份资料。</p>
    <label for="doc-scope">适用配置 <small>选填</small></label>
    <div class="scope"><input id="doc-scope" v-model="scope" placeholder="填写适用塔型或配置"><button v-if="selection" class="text" @click="scope=selection">填入当前选型</button></div>
    <label>文件说明<textarea v-model="desc" rows="2" placeholder="用途、适用范围或修订说明"></textarea></label>
    <details class="links">
     <summary>关联文件 · 已选 {{links.length}} 个</summary>
     <p class="hint">勾选后，双方详情都能查看关联。</p>
     <input type="search" aria-label="搜索可关联文件" v-model="linkQuery" placeholder="搜索文件">
     <div class="choices">
      <label v-for="f in targets" :key="f.id"><input type="checkbox" v-model="links" :value="f.id">{{f.name}} · {{f.version}}</label>
      <small v-if="!targets.length">没有可关联的文件</small>
     </div>
    </details>
   </template>
   <template v-if="mode==='detail'&&current">
    <h3>{{current.name}}</h3><p>{{current.type}} · {{current.version}} · {{current.scope||'未指定配置'}}</p>
    <p class="description">{{current.desc||'暂无文件说明'}}</p>
    <div class="attachment" v-if="current.file"><Paperclip/><span>{{current.file.name}} · {{sizeText(current.file.size)}}</span>
     <button class="text" @click="download(current.file,current.file.name)"><Download/>下载附件</button>
    </div>
    <p v-else>{{current.sample?'示例资料，仅含文件信息。':'暂无附件，可在编辑时添加。'}}</p>
    <h3>关联文件 · {{related.length}} 个</h3>
    <button class="related" v-for="f in related" :key="f.id" @click="detail(f)"><Link2/>{{f.name}}<span>{{f.version}}</span><ChevronRight/></button>
   </template>
   <template v-if="mode==='remove'&&current">
    <h3>移除「{{current.name}}」？</h3>
    <p>本页将移除此条资料、所附文件和 {{related.length}} 个关联。本机原件不受影响。</p>
   </template>
   <template v-if="mode==='backup'">
    <h3>{{files.length}} 份资料 · {{attached}} 个附件 · {{countSize(files)}}</h3>
    <p>资料包包含文件信息、关联和全部附件原件，未经加密。请保存在受控位置，仅恢复来源可信的资料包。</p>
   </template>
   <template v-if="mode==='restore'">
    <h3>恢复 {{pending.length}} 份资料 · {{countSize(pending)}}</h3>
    <p>将替换当前 {{files.length}} 份资料及附件。未导出的修改会丢失，采购清单和订单不受影响。</p>
    <p v-for="f in pending.slice(0,5)" :key="f.id">{{f.name}} · {{f.version}}</p>
   </template>
  </div>
  <div class="foot">
   <small role="alert" v-if="mode==='edit'&&error||mode==='backup'&&alert">{{mode==='edit'?error:alert}}</small>
   <button class="secondary" @click="close">{{mode==='detail'?'关闭':'取消'}}</button>
   <button v-if="mode==='edit'" class="primary" @click="save" :disabled="!!error||!rows.length">{{editing?'保存修改':rows.length>1?'添加 '+rows.length+' 个文件':'确认添加'}}</button>
   <button v-if="mode==='detail'&&current" class="primary" @click="edit(current)"><PencilLine/>编辑文件</button>
   <button v-if="mode==='remove'" class="primary red" @click="remove">确认移除</button>
   <button v-if="mode==='restore'" class="primary" @click="restore">确认替换资料库</button>
   <button v-if="mode==='backup'" class="primary" @click="backup"><Download/>下载资料包</button>
  </div>
 </dialog>
</section>
</template>

<style scoped>
.library{min-width:0;overflow-wrap:anywhere}
.shelf,.shelf>div,.tools,.head,.foot,.scope,.attachment,.drop,.choices label{display:flex;align-items:center;gap:10px}
.shelf{background:#f9fbfc;border-bottom:1px solid var(--line);padding:12px 24px;justify-content:space-between;flex-wrap:wrap}
.shelf strong{font-size:16px}
.shelf span,.hint,.file small{color:var(--dim);font-size:12px;line-height:1.6}
.shelf span,.file small{font-size:12px;font-family:inherit}
.shelf>div{gap:18px;flex-wrap:wrap}
.filetable{table-layout:fixed}
.filetable th:first-child{width:30%}
.filetable th:nth-child(4){width:19%}
.filetable th:nth-child(5){width:11%}
.filetable th:last-child{width:182px}
.filetable td,.file,.related,.version{white-space:normal;overflow-wrap:anywhere}
.file{width:100%;text-align:left;justify-content:start}
.file:hover strong{color:var(--teal)}
.fileicon{flex:none}
.fileicon.DXF{background:#e8f0fc;color:#3e71ad}
.icon{border-radius:7px;min-width:32px;height:32px;color:#536975}
.icon:hover{background:#e9f5f4;color:var(--teal)}
.tools{gap:5px}
.danger:hover,.problem,.foot small{color:#af4127}
.danger:hover{background:#fff1ed}
.problem{padding:0 22px 12px}
.red{background:#b34531}
dialog{width:min(680px,96vw);max-width:96vw;max-height:94dvh;overflow-wrap:anywhere}
dialog[open]{display:flex;flex-direction:column}
.head,.foot{padding:16px 22px;flex:none}
.head{border-bottom:1px solid var(--line)}
.head .close{margin-left:auto}
.foot{border-top:1px solid var(--line);justify-content:flex-end}
.foot small{margin-right:auto;max-height:50px;overflow:auto}
.body{padding:18px 22px;overflow:auto;min-height:0}
.body h3{font-size:16px;margin:10px 0}
.body p{margin:10px 0;line-height:1.65}
.description{white-space:pre-wrap}
.drop{flex-direction:column;background:#f2fbf9;border:1px dashed #77b9b0;border-radius:10px;padding:17px 10px;color:var(--teal);width:100%;white-space:normal;gap:5px}
.drop:hover{background:#e8f7f3}
.drop svg{width:23px;height:23px}
.entry{margin:14px 0}
.attachment{padding:9px 12px;border-radius:7px;background:#f4f7f9;font-size:13px;gap:7px;margin:8px 0}
.attachment span{flex:1;min-width:0}
.grid{display:grid;gap:12px;grid-template-columns:minmax(0,1fr) 155px 106px}
label{display:block;margin:12px 0 5px;min-width:0}
.grid label{margin:0}
label small{font-weight:400}
dialog input:not([type=checkbox]),dialog textarea,dialog select{width:100%;min-width:0;font:inherit;font-weight:400;border:1px solid #cbd9e0;background:white;border-radius:7px;color:var(--ink);padding:8px 10px}
dialog select{height:38px;appearance:auto}
label input,label select,label textarea{margin-top:5px}
textarea{display:block;resize:vertical}
.scope input{flex:1}
.links{margin-top:16px;padding:11px 14px;background:#f4f7f9;border-radius:8px}
.links summary{cursor:pointer;color:var(--teal);font-weight:600}
.choices{max-height:166px;overflow:auto;margin-top:7px}
.choices label{font-weight:400;cursor:pointer;margin:0;padding:6px 0}
.choices input{margin:0;accent-color:var(--teal);flex:none}
.related{text-align:left}
@media(max-width:1120px){
 .filetable,.filetable tbody{display:block}
 .filetable thead{display:none}
 .filetable tr{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:5px 10px;border-top:1px solid var(--line);padding:14px 18px;align-items:center}
 .filetable tr td{display:block;height:auto;padding:0;border:0;font-size:13px;max-width:none}
 .filetable tr td:first-child{grid-column:1/-1}
 .filetable tr td:nth-child(3){text-align:right}
 .filetable tr td:nth-child(4){grid-column:1/-1;color:var(--dim)}
 .filetable tr td:nth-child(4):before{content:"适用配置　"}
 .tools{justify-content:flex-end}
}
@media(max-width:620px){
 .grid{grid-template-columns:1.5fr 1fr;gap:8px}
 .grid label:first-child{grid-column:1/-1}
 .shelf,.filebar,.head,.body,.foot{padding:12px}
 .shelf>div{width:100%;justify-content:space-between;gap:4px}
 .search{width:100%}
 .filetable tr{padding:12px}
 .scope{flex-wrap:wrap}
 .foot{flex-wrap:wrap;gap:7px}
 .foot small{width:100%}
 .head h2{font-size:16px}
}
</style>
