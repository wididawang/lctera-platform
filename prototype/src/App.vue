<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import {
  LayoutDashboard, ListChecks, FolderOpen, ClipboardList, ChevronRight, ChevronDown,
  ArrowRight, Check, Plus, Minus, Info, Box, Layers3,
  X, CircleHelp, PencilLine, Files,
  PanelLeft, Search, FilePlus2, Monitor
} from 'lucide-vue-next'
import Tower from './Tower.vue'
import FileLibrary from './FileLibrary.vue'
import {initialFiles} from './library'
import {template} from './demo'
import PurchaseEditor from './PurchaseEditor.vue'
import {useDrafts} from './drafts'
import {downloadList} from './export'
import {Download, Copy, Undo2, AlertTriangle} from 'lucide-vue-next'
import {canOrder,review,mismatch, type Line, type Material} from './purchase'

const nav = [
  {name:'业务工作台',icon:LayoutDashboard}, {name:'采购清单',icon:ListChecks},
  {name:'技术资料',icon:FolderOpen}, {name:'客户订单',icon:ClipboardList}
]
const models=ref(['KBL-250T','DEMO-180T','DEMO-320T'])
const configs=ref(['方案 A · 标准型','方案 B · 低噪型'])
const names=['塔型配置','本次采购清单','技术资料与工程文件','客户订单']
const hints=['选择演示塔型、数量和配置，开始本次选型。','编辑物料或导入 Excel，勾选本次采购项目后创建模拟订单。','管理图纸、模型和配套文件，按版本和关联关系查找资料。','仅保存在当前页面的浏览器内存中，刷新后清空。']
const page=ref(0), model=ref(models.value[0]), qty=ref<number|string>(1), cfg=ref(0)
const compact=ref(false)
// The laboratory model is independent of the unconfirmed KBL configuration.
const preview=ref({code:'250hl', scheme:0, exploded:false})
const valid=computed(()=>models.value.includes(model.value) && Number.isSafeInteger(qty.value) && Number(qty.value)>0)
const label=computed(()=>model.value+'  /  '+qty.value+' 台  /  '+configs.value[cfg.value])
const params=computed(()=>[model.value,String(Number(qty.value)),configs.value[cfg.value]])
const {drafts,draft,activeId,rows,selected,add,switchTo,apply,undo}=useDrafts(template,params.value)
const eligible=computed(()=>rows.value.flatMap((r,i)=>canOrder(r)?[i]:[]))
const selectedSet=computed(()=>new Set(selected.value))
const chosen=computed(()=>eligible.value.filter(i=>selectedSet.value.has(i)))
const updateNote=ref(''),filter=ref(''),scope=ref('all'),reason=ref('')
const flags=computed(()=>rows.value.map(review))
const warnings=computed(()=>chosen.value.filter(i=>flags.value[i]))
const eligibleSet=computed(()=>new Set(eligible.value))
const visible=computed(()=>{
  const term=filter.value.trim().toLowerCase()
  return rows.value.flatMap((r,i)=>{
    if(scope.value==='picked'&&!selectedSet.value.has(i))return []
    if(scope.value==='review'&&!flags.value[i])return []
    if(scope.value==='hold'&&eligibleSet.value.has(i))return []
    return !term||r.join(' ').toLowerCase().includes(term)?[i]:[]
  })
})
const target=computed(()=>visible.value.filter(i=>eligibleSet.value.has(i)))
const pickedCount=computed(()=>target.value.filter(i=>selectedSet.value.has(i)).length)
const all=computed(()=>!!target.value.length&&pickedCount.value===target.value.length)
function selectVisible(pick:boolean){
  const next=new Set(selected.value)
  for(const i of target.value){if(pick)next.add(i);else next.delete(i)}
  selected.value=[...next]
}
function resetView(){filter.value='';scope.value='all';updateNote.value=''}
function restore(){
  const [tower,count,spec]=draft.value.params
  model.value=tower;qty.value=Number(count);cfg.value=configs.value.indexOf(spec)
  resetView()
}
function commit(lines:Line[],mode:'edit'|'append'|'replace',incoming:string[],holds:string[]){
  const changed=mismatch(params.value,incoming).length>0
  if(changed&&mode!=='replace')return
  resetView()
  if(changed){
    const [tower,count,spec]=incoming
    if(tower){
      if(!models.value.includes(tower))models.value.push(tower)
      model.value=tower
    }
    if(count)qty.value=Number(count)
    if(spec){
      let index=configs.value.findIndex(c=>c===spec||c.split(' · ')[1]===spec)
      if(index<0)index=configs.value.push(spec)-1
      cfg.value=index
    }
    add(params.value,'Excel 导入',lines.map(l=>l.cells),lines.map(l=>l.origin||'导入'))
    draft.value.holds=holds
    updateNote.value='已另建草稿，原清单已保留。请重新勾选物料'
    return
  }
  apply(lines,mode,holds)
  updateNote.value=mode==='edit'?'修改已保存':(mode==='replace'?'已替换清单，导入 ':'已追加 ')+lines.length+' 项，请勾选'
}
function exportSelected(){
  if(chosen.value.length)downloadList(params.value,chosen.value.map(i=>rows.value[i]),chosen.value.map(i=>draft.value.origins[i]),'草稿'+activeId.value)
}
const documents=ref(initialFiles())
const library=ref<InstanceType<typeof FileLibrary>>()
type Order={id:string,model:string,qty:number,config:string,items:Material[],origins:string[],reason:string,date:string}
const orders=ref<Order[]>([]), detail=ref<Order>()
const modal=ref<HTMLDialogElement>(), kind=ref(''), created=ref(false)
const error=ref(''), top=ref<HTMLElement>()
function go(n:number){
  if(n===1&&!valid.value){page.value=0;error.value='请输入有效的演示塔型和正整数数量。';return}
  if(n===1){
    const note=switchTo(params.value)
    if(note){resetView();updateNote.value=note}
  }
  error.value='';page.value=n
  nextTick(()=>{window.scrollTo({top:0});top.value?.focus({preventScroll:true})})
}
function edit(){
  updateNote.value=''
  error.value=''
}
function step(delta:number){
  const n=Number(qty.value)
  qty.value=Number.isSafeInteger(n)&&n>0?Math.max(1,n+delta):1
  edit()
}
function toggle(i:number){
  if(!eligible.value.includes(i))return
  selected.value=chosen.value.includes(i)?chosen.value.filter(j=>j!==i):[...chosen.value,i]
}
function open(k:string){
  if(k==='create')reason.value=''
  kind.value=k
  nextTick(()=>{modal.value?.showModal()})
}
function showOrder(o:Order,isNew=false){
  detail.value=o;created.value=isNew;open('order')
}
function create(){
  if(!chosen.value.length||!valid.value||kind.value!=='create')return
  if(warnings.value.length&&!reason.value.trim())return
  const now=new Date()
  const o:Order={id:'SIM-'+String(orders.value.length+1).padStart(4,'0'),model:model.value,qty:Number(qty.value),config:configs.value[cfg.value],items:chosen.value.map(i=>[...rows.value[i]]),origins:chosen.value.map(i=>draft.value.origins[i]),reason:reason.value.trim(),date:now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0')}
  orders.value.unshift(o);modal.value?.close();go(3);showOrder(o,true)
}
const displayed=computed(()=>kind.value==='create'?chosen.value.map(i=>rows.value[i]):detail.value?.items??[])
function copyOrder(o:Order){
  add([o.model,String(o.qty),o.config],'复制自 '+o.id,o.items,o.origins)
  restore()
  updateNote.value='已复制订单明细，请核对后重新勾选。原订单不变'
  modal.value?.close()
  go(1)
}
function exportOrder(o:Order){
  downloadList([o.model,String(o.qty),o.config],o.items,o.origins,o.id,o.reason)
}
function findGroup(keyword:string){
  go(1)
  if(page.value===1){
    resetView()
    filter.value=keyword
    updateNote.value='按名称检索参考部件，未建立工程绑定'
  }
}
</script>

<template>
<div class="shell" :class="{compact}">
 <aside>
  <div class="logo"><svg viewBox="0 0 40 40" width="39" aria-hidden="true"><path fill="#55dcc4" d="M3 9 15 2v21l18 10-11 6L3 28Z"/><path fill="#bcf8e9" d="M20 0 37 10v11L20 11z"/><path fill="#20b0a0" d="m20 15 17 10v5L20 20z"/></svg><div><b>LCTERA</b><span>冷却塔技术平台</span></div></div>
  <div class="navlabel">工作空间</div>
  <nav aria-label="主导航"><button v-for="(n,i) in nav" :key="n.name" :class="{active:i===page}" :aria-current="page===i?'page':undefined" :aria-label="n.name" :title="n.name" @click="go(i)"><component :is="n.icon"/><span>{{n.name}}</span><i v-if="i===3&&orders.length">{{orders.length}}</i></button></nav>
  <div class="sidebottom"><button class="help" aria-label="操作指南" @click="open('help')"><CircleHelp/><span>操作指南</span></button>
  <div class="sidefoot"><div class="screen"><Monitor/></div><div><strong>本地预览环境</strong><small>UI PREVIEW　/　01</small></div></div></div>
 </aside>
 <div class="workspace">
  <header><button class="collapse" title="切换导航宽度" aria-label="切换导航宽度" @click="compact=!compact"><PanelLeft/></button><span class="bread">工作空间</span><ChevronRight class="bread"/><strong>{{nav[page].name}}</strong>
   <span class="notice"><Info/>模拟数据，仅供界面预览</span><span class="status"><i/>仅本页保存</span></header>
  <main ref="top" tabindex="-1">
   <div :key="page" class="enter">
    <div class="title">
     <div><div class="overline"><b/>{{['CONFIGURATION','PURCHASE LIST','ENGINEERING FILES','CUSTOMER ORDERS'][page]}}</div>
      <h1>{{names[page]}}</h1><p>{{hints[page]}}</p></div>
     <div v-if="page<2" class="steps">
       <template v-for="(s,i) in ['配置选型','采购清单','创建订单']" :key="s"><div :class="{current:i===page,done:i<page}"><span><Check v-if="i<page"/><template v-else>0{{i+1}}</template></span>{{s}}</div><b v-if="i<2"/></template>
     </div>
     <div v-if="page===2" class="file-actions"><button class="secondary" @click="go(1)"><ListChecks/>查看采购清单</button><button class="primary" @click="library?.add()"><Plus/>新增文件</button></div>
     <button v-if="page===3&&orders.length" class="primary" @click="go(1)"><Plus/>新建模拟订单</button>
    </div>

    <template v-if="page===0">
     <div class="card configure">
      <form @submit.prevent="go(1)" novalidate>
       <div class="section"><div class="tile"><Layers3/></div><h2>选型参数</h2><span class="pill">演示数据</span></div>
       <label for="tower">塔型型号 <em>*</em></label>
       <div class="select"><Box/><select id="tower" v-model="model" @change="edit"><option v-for="m in models" :key="m">{{m}}</option></select><ChevronDown/></div>
       <label for="qty">塔数量 <em>*</em></label>
       <div class="counter"><button type="button" aria-label="减少数量" :disabled="Number(qty)<=1" @click="step(-1)"><Minus/></button>
       <input id="qty" type="number" v-model.number="qty" min="1" step="1" @input="edit" @keydown.enter.prevent="go(1)"><span>台</span><button type="button" aria-label="增加数量" @click="step(1)"><Plus/></button></div>
       <label for="spec">配置或规格 <em>*</em></label>
       <div class="select"><Layers3/><select id="spec" v-model="cfg" @change="edit"><option v-for="(c,i) in configs" :value="i" :key="c">{{c}}</option></select><ChevronDown/></div>
       <div class="note" :class="{error:error||!valid}" role="status"><Info/>{{error||(!valid?'请输入正整数数量。':'按塔型、台数和方案保存本页草稿，演示用量不自动换算。')}}</div>
       <button class="primary generate">打开采购清单 <ArrowRight/></button>
      </form>
      <Tower v-model="preview" @find="findGroup"/>
     </div>
     <button class="resource card" @click="go(2)"><span class="tile"><FolderOpen/></span><span><strong>技术资料与工程文件</strong><small>添加和管理 CAD 图纸、Inventor 模型与配套文件</small></span><span class="jump">浏览资料 <ArrowRight/></span></button>
    </template>

    <template v-if="page===1">
     <div class="summary card"><Box/><strong>{{model}}</strong><b/>{{qty}} 台<b/>{{configs[cfg]}}<span class="pill">演示配置</span><button class="text" @click="go(0)"><PencilLine/>修改配置</button></div>
      <div class="card tablecard">
       <div class="listBar">
        <select aria-label="切换采购草稿" v-model.number="activeId" @change="restore">
         <option v-for="d in drafts" :key="d.id" :value="d.id">草稿 {{d.id}} · {{d.source}} / {{d.params[0]}} / {{d.params[1]}} 台 / {{d.params[2]}}</option>
        </select>
        <button v-if="draft.undo" class="text" @click="undo();resetView();updateNote='已撤销上次清单变更'"><Undo2/>撤销变更</button>
        <button class="secondary" :disabled="!chosen.length" @click="exportSelected"><Download/>导出已选</button>
       </div>
       <div class="toolbar purchaseTools"><h2>物料明细</h2><small>共 {{rows.length}} 项</small><span class="grow"/><button class="text" @click="selectVisible(true)">全选</button><span class="divide"/><button class="text" @click="selectVisible(false)">取消选择</button><PurchaseEditor :rows="rows" :current="params" @commit="commit"/></div>
       <div class="filters">
        <div class="search"><Search/><input aria-label="搜索物料" placeholder="搜索物料、规格或备注" v-model="filter" type="search"></div>
        <div class="tabs" role="group" aria-label="筛选清单">
         <button v-for="f in [['all','全部',rows.length],['picked','已选',chosen.length],['review','需复核',flags.filter(Boolean).length],['hold','不可选',rows.length-eligible.length]]" :key="f[0]" :class="{on:scope===f[0]}" :aria-pressed="scope===f[0]" @click="scope=String(f[0])">{{f[1]}} {{f[2]}}</button>
        </div>
       </div>
       <p class="hintBar" v-if="filter||scope!=='all'">批量勾选仅作用于当前结果。全部已选 {{chosen.length}} 项，含隐藏 {{chosen.length-pickedCount}} 项。<button class="text" @click="resetView">清除筛选</button></p>
       <details v-if="draft.holds.length" class="reviewBox"><summary>已隔离 {{draft.holds.length}} 行待定辅机，未计入采购</summary><p v-for="(msg,i) in draft.holds" :key="i">{{msg}}</p></details>
      <div v-if="updateNote" class="updated" role="status"><Check/>{{updateNote}}<button aria-label="关闭更新提示" @click="updateNote=''"><X/></button></div>
      <div class="scroll"><table class="purchase">
       <thead><tr><th><input type="checkbox" aria-label="选择全部可采购项目" :checked="all" :indeterminate="!!pickedCount&&!all" :disabled="!target.length" @change="selectVisible(!all)"></th><th>序号</th><th>物料名称</th><th>规格型号</th><th>单位</th><th class="num">需求数量</th><th class="num">本次采购数量</th><th>备注</th></tr></thead>
       <tbody><tr v-for="i in visible" :key="i" :class="{picked:selectedSet.has(i),hold:!eligibleSet.has(i)}" @click="toggle(i)">
        <td><input type="checkbox" :aria-label="'选入订单 '+rows[i][0]" :checked="selectedSet.has(i)" :disabled="!eligibleSet.has(i)" @click.stop @change="toggle(i)"></td><td class="index">{{String(i+1).padStart(2,'0')}}</td>
        <td v-for="(v,j) in rows[i]" :key="j" :class="{num:j===3||j===4,amount:j===4}"><span v-if="v==='待定'" class="pending">待定</span><template v-else>{{v}}</template>
         <small v-if="j===0&&draft.origins[i]!=='演示物料'&&i<rows.length-1" class="origin">{{draft.origins[i]}}</small>
         <small v-if="j===4&&flags[i]" class="flag">{{flags[i]}}</small>
        </td>
       </tr></tbody>
      </table></div>
       <p v-if="!visible.length" class="noResults">无匹配物料，请调整筛选条件。</p>
       <div class="tablefoot"><span class="count" aria-live="polite">已选 <strong>{{chosen.length}}</strong> / {{eligible.length}} 项<small v-if="warnings.length" class="flag">其中 {{warnings.length}} 项需复核</small></span>
       <button class="secondary" @click="go(2)"><Files/>技术资料</button><button class="primary" :disabled="!chosen.length" @click="open('create')"><FilePlus2/>创建模拟订单</button></div>
     </div>
     <p class="disclaimer"><Info/>仅供演示，数量不随塔数计算。D26 辅机待定。修改、导入和模拟订单仅保存在当前页面，刷新清空。</p>
    </template>

    <FileLibrary v-if="page===2" ref="library" v-model="documents" :selection="valid?label:''"/>

    <template v-if="page===3">
     <div v-if="!orders.length" class="card empty"><div class="emptyicon"><ClipboardList/></div><h2>还没有模拟订单</h2><p>先在采购清单中勾选需要的物料，再创建订单。</p><button class="primary" @click="go(1)">前往采购清单<ArrowRight/></button></div>
     <div class="card tablecard" v-else>
      <div class="toolbar"><h2>订单列表</h2><small>共 {{orders.length}} 笔</small><span class="grow"/><span class="pill">浏览器内存模拟</span></div>
      <div class="scroll"><table class="orders"><thead><tr><th>客户订单编号</th><th>塔型</th><th>数量</th><th>选中采购项目</th><th>创建日期</th><th>订单状态</th><th>操作</th></tr></thead>
      <tbody><tr v-for="o in orders" :key="o.id"><td><strong>{{o.id}}</strong></td><td>{{o.model}}</td><td>{{o.qty}} 台</td><td>{{o.items.length}} 项</td><td>{{o.date}}</td><td><span class="badge"><i/>模拟已创建</span></td><td><button class="text" @click="showOrder(o)">查看详情<ChevronRight/></button></td></tr></tbody></table></div>
     </div>
     <p class="disclaimer"><Info/>此处为浏览器内存模拟，没有写入数据库。刷新或关闭当前页面后，模拟订单将清空。</p>
    </template>
   </div>
  </main>
 </div>

 <dialog ref="modal" @click.self="modal?.close()" aria-labelledby="dlg-title">
  <article>
   <div class="dialoghead"><h2 id="dlg-title">{{kind==='help'?'原型操作指南':kind==='create'?'确认创建模拟订单':created?'模拟订单已创建':'模拟订单详情'}}</h2><button class="close" aria-label="关闭" @click="modal?.close()"><X/></button></div>
   <template v-if="kind==='help'"><div class="guide"><p>01　选择演示塔型、正整数数量和方案，打开独立采购草稿。</p><p>右侧可切换互动实验室的 13 套三维装配。拖动旋转，滚轮或双指缩放，点选零件查看名称。分层后可单独查看系统。模型和管束只供对照，不改变选型或清单。</p><p>02　勾选采购项。切换配置自动分开草稿，同一配置可切回。筛选仅影响可见行的批量勾选，导出和下单包含所有已选物料。技术资料可批量添加本机文件、编辑版本和设置关联。离开前请导出资料包，之后可在技术资料页恢复。</p><p>03　确认创建后可在订单列表查看当时的选择。刷新后清空。</p><p>本原型不连接数据库，不计算工程用量。整塔配置与 D26 辅机仍待确认。</p></div></template>
   <template v-else>
    <div class="brief"><strong v-if="kind==='order'">{{detail?.id}}　·　{{detail?.date}}</strong>
    <strong v-else>已选 {{displayed.length}} 项物料</strong>
    <p>{{kind==='create'?label:detail?.model+' / '+detail?.qty+' 台 / '+detail?.config}}</p></div>
    <div class="minirow minihead"><span>选中采购项目</span><span>本次采购数量</span></div>
    <div v-for="(r,i) in displayed" :key="i" class="minirow"><span>{{r[0]}}<small>{{[r[1],r[5]].filter(Boolean).join(' · ')}}</small>
      <small>需求 {{r[3]}} {{r[2]}} · {{kind==='create'?draft.origins[chosen[i]]:detail?.origins[i]}}</small>
      <small v-if="review(r)" class="flag">{{review(r)}}</small></span><strong>{{r[4]}} {{r[2]}}</strong></div>
    <div v-if="kind==='create'&&warnings.length" class="reviewBox">
      <label for="reviewReason"><AlertTriangle/> {{warnings.length}} 项数量需复核，请说明原因</label>
      <input id="reviewReason" aria-label="复核说明" v-model="reason" maxlength="160" placeholder="例如，额外采购 1 台备用">
    </div>
    <p v-if="kind==='order'&&detail?.reason" class="reviewBox">复核说明　{{detail.reason}}</p>
    <p class="disclaimer"><Info/>仅在浏览器内存中模拟，刷新后清空，不保存到数据库。</p>
    <div class="actions" v-if="kind==='create'"><button class="secondary" @click="modal?.close()">返回修改</button><button class="primary" :disabled="!!warnings.length&&!reason.trim()" @click="create"><Check/>确认创建</button></div>
    <div v-else-if="detail" class="actions"><button class="secondary" @click="exportOrder(detail)"><Download/>导出订单</button><button class="secondary" @click="copyOrder(detail)"><Copy/>复制为草稿</button><button class="primary" @click="modal?.close()">返回订单列表</button></div>
   </template>
  </article>
 </dialog>
</div>
</template>


