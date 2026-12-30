<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import {
  LayoutDashboard, ListChecks, FolderOpen, ClipboardList, ChevronRight, ChevronDown,
  ArrowRight, Check, Plus, Minus, Info, Box, Layers3, FileText, FileBox,
  X, CircleHelp, PencilLine, Files, Link2, ScanLine,
  PanelLeft, Search, FilePlus2, Monitor
} from 'lucide-vue-next'
import Tower from './Tower.vue'
import PurchaseEditor from './PurchaseEditor.vue'
import {canOrder, type Line, type Material} from './purchase'

const nav = [
  {name:'业务工作台',icon:LayoutDashboard}, {name:'采购清单',icon:ListChecks},
  {name:'技术资料',icon:FolderOpen}, {name:'客户订单',icon:ClipboardList}
]
const models=ref(['KBL-250T','DEMO-180T','DEMO-320T'])
const configs=ref(['方案 A · 标准型','方案 B · 低噪型'])
const names=['塔型配置','本次采购清单','技术资料与工程文件','客户订单']
const hints=['选择演示塔型、数量和配置，开始本次选型。','编辑物料或导入 Excel，勾选本次采购项目后创建模拟订单。','按分类查看示例文件、版本和关联关系。','仅保存在当前页面的浏览器内存中，刷新后清空。']
const page=ref(0), model=ref(models.value[0]), qty=ref<number|string>(1), cfg=ref(0)
const compact=ref(false)
// The laboratory model is independent of the unconfirmed KBL configuration.
const preview=ref({code:'250hl', scheme:0, exploded:false})
const valid=computed(()=>models.value.includes(model.value) && Number.isSafeInteger(qty.value) && Number(qty.value)>0)
const label=computed(()=>model.value+'  /  '+qty.value+' 台  /  '+configs.value[cfg.value])
const rows=ref<Material[]>([
 ['冷却风机','AX–900 / 3 kW','台','3','3','顶部组件'],
 ['淋水填料','PVC · 915 × 1442','张','120','96','分区配套'],
 ['喷淋水泵','5.5 kW · 100 m³/h','台','2','1','循环组件'],
 ['换热盘管','Φ22 × 3950','支','40','36','管组 A'],
 ['连接法兰','DN200 · 8 孔','片','4','4','配套连接'],
 ['喷淋分管','DN80 · PVC','根','8','6','管路组件'],
 ['控制柜','户外式 · IP55','台','1','1','电气配套'],
 ['辅机 D26','规格暂定','—','待定','待定','未签认，不可选']
])
const eligible=computed(()=>rows.value.flatMap((r,i)=>canOrder(r)?[i]:[]))
const selected=ref<number[]>([0,1,3,4,5])
const selectedSet=computed(()=>new Set(selected.value))
const chosen=computed(()=>eligible.value.filter(i=>selectedSet.value.has(i)))
const all=computed(()=>!!eligible.value.length&&chosen.value.length===eligible.value.length)
const updateNote=ref('')
function commit(lines:Line[],mode:'edit'|'append'|'replace',params:string[]){
  const old=rows.value.slice(0,-1)
  const hold=rows.value[rows.value.length-1]
  const added=lines.map(l=>l.cells)
  const [tower,count,spec]=params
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
  if(mode==='replace'||params.length)selected.value=[]
  if(mode==='edit'){
    const before=selectedSet.value
    selected.value=lines.flatMap((l,i)=>before.has(l.source-1)&&canOrder(l.cells)?[i]:[])
  }
  rows.value=[...(mode==='append'?old:[]),...added,hold]
  updateNote.value=mode==='edit'?'修改已保存':(mode==='replace'?'已替换清单，导入 ':'已追加 ')+lines.length+' 项，请勾选'
}
const files=[
 {name:'冷却塔总装布置图.dwg',type:'CAD 图纸',fmt:'DWG',version:'V1.3',desc:'整塔外形与布置示意',links:[2,4]},
 {name:'喷淋管路装配图.dwg',type:'CAD 图纸',fmt:'DWG',version:'V1.1',desc:'喷淋管路布置示意',links:[2,5]},
 {name:'整塔装配模型.iam',type:'Inventor 模型',fmt:'IAM',version:'V2.0',desc:'装配入口，关联风机子件',links:[0,1,3]},
 {name:'风机支架零件.ipt',type:'Inventor 模型',fmt:'IPT',version:'V1.2',desc:'整塔装配中的支架零件',links:[2]},
 {name:'安装技术说明.pdf',type:'配套文件',fmt:'PDF',version:'V1.0',desc:'与总装布置图配套的技术说明',links:[0]},
 {name:'管路连接明细.pdf',type:'配套文件',fmt:'PDF',version:'V1.1',desc:'喷淋管路配套文件',links:[1]}
]
const tabs=['全部文件','CAD 图纸','Inventor 模型','配套文件']
const tab=ref(0), query=ref(''), fileIndex=ref(0)
const visibleFiles=computed(()=>files.filter(f=>(!tab.value||f.type===tabs[tab.value])&&(f.name+f.fmt+f.version).toLowerCase().includes(query.value.trim().toLowerCase())))
type Order={id:string,model:string,qty:number,config:string,items:Material[],date:string}
const orders=ref<Order[]>([]), detail=ref<Order>()
const modal=ref<HTMLDialogElement>(), kind=ref(''), created=ref(false)
const error=ref(''), top=ref<HTMLElement>()
function go(n:number){
  if(n===1&&!valid.value){page.value=0;error.value='请输入有效的演示塔型和正整数数量。';return}
  error.value='';page.value=n
  nextTick(()=>{window.scrollTo({top:0});top.value?.focus({preventScroll:true})})
}
function edit(){
  selected.value=[]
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
  kind.value=k
  nextTick(()=>{modal.value?.showModal()})
}
function showOrder(o:Order,isNew=false){
  detail.value=o;created.value=isNew;open('order')
}
function showFile(f:number){fileIndex.value=f;open('file')}
function create(){
  if(!chosen.value.length||!valid.value||kind.value!=='create')return
  const now=new Date()
  const o:Order={id:'SIM-'+String(orders.value.length+1).padStart(4,'0'),model:model.value,qty:Number(qty.value),config:configs.value[cfg.value],items:chosen.value.map(i=>[...rows.value[i]]),date:now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0')}
  orders.value.unshift(o);modal.value?.close();go(3);showOrder(o,true)
}
const displayed=computed(()=>kind.value==='create'?chosen.value.map(i=>rows.value[i]):detail.value?.items??[])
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
   <span class="notice"><Info/>模拟数据，仅供界面预览</span><span class="status"><i/>本机运行中</span></header>
  <main ref="top" tabindex="-1">
   <div :key="page" class="enter">
    <div class="title">
     <div><div class="overline"><b/>{{['CONFIGURATION','PURCHASE LIST','ENGINEERING FILES','CUSTOMER ORDERS'][page]}}</div>
      <h1>{{names[page]}}</h1><p>{{hints[page]}}</p></div>
     <div v-if="page<2" class="steps">
       <template v-for="(s,i) in ['配置选型','采购清单','创建订单']" :key="s"><div :class="{current:i===page,done:i<page}"><span><Check v-if="i<page"/><template v-else>0{{i+1}}</template></span>{{s}}</div><b v-if="i<2"/></template>
     </div>
     <button v-if="page===2" class="secondary" @click="go(1)"><ListChecks/>查看采购清单</button>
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
       <div class="note" :class="{error:error||!valid}" role="status"><Info/>{{error||(!valid?'请输入正整数数量。':'整塔配置待确认，以上选项仅作演示。')}}</div>
       <button class="primary generate">生成采购清单 <ArrowRight/></button>
      </form>
      <Tower v-model="preview"/>
     </div>
     <button class="resource card" @click="go(2)"><span class="tile"><FolderOpen/></span><span><strong>技术资料与工程文件</strong><small>查看 CAD 图纸、Inventor 模型与配套文件的示例关联</small></span><span class="jump">浏览资料 <ArrowRight/></span></button>
    </template>

    <template v-if="page===1">
     <div class="summary card"><Box/><strong>{{model}}</strong><b/>{{qty}} 台<b/>{{configs[cfg]}}<span class="pill">演示配置</span><button class="text" @click="go(0)"><PencilLine/>修改配置</button></div>
     <div class="card tablecard">
      <div class="toolbar purchaseTools"><h2>物料明细</h2><small>共 {{rows.length}} 项</small><span class="grow"/><button class="text" @click="selected=[...eligible]">全选</button><span class="divide"/><button class="text" @click="selected=[]">取消选择</button><PurchaseEditor :rows="rows" @commit="commit"/></div>
      <div v-if="updateNote" class="updated" role="status"><Check/>{{updateNote}}<button aria-label="关闭更新提示" @click="updateNote=''"><X/></button></div>
      <div class="scroll"><table class="purchase">
       <thead><tr><th><input type="checkbox" aria-label="选择全部可采购项目" :checked="all" :indeterminate="!!chosen.length&&!all" @change="selected=all?[]:[...eligible]"></th><th>序号</th><th>物料名称</th><th>规格型号</th><th>单位</th><th class="num">需求数量</th><th class="num">本次采购数量</th><th>备注</th></tr></thead>
       <tbody><tr v-for="(row,i) in rows" :key="i" :class="{picked:chosen.includes(i),hold:i===rows.length-1}" @click="toggle(i)">
        <td><input type="checkbox" :aria-label="'选入订单 '+row[0]" :checked="chosen.includes(i)" :disabled="!eligible.includes(i)" @click.stop @change="toggle(i)"></td><td class="index">{{String(i+1).padStart(2,'0')}}</td>
        <td v-for="(v,j) in row" :key="j" :class="{num:j===3||j===4,amount:j===4}"><span v-if="v==='待定'" class="pending">待定</span><template v-else>{{v}}</template></td>
       </tr></tbody>
      </table></div>
      <div class="tablefoot"><span class="count" aria-live="polite">已选 <strong>{{chosen.length}}</strong> / {{eligible.length}} 项</span>
       <button class="secondary" @click="go(2)"><Files/>技术资料</button><button class="primary" :disabled="!chosen.length" @click="open('create')"><FilePlus2/>创建模拟订单</button></div>
     </div>
     <p class="disclaimer"><Info/>仅供演示，数量不随塔数计算。D26 辅机待定。修改、导入和模拟订单仅保存在当前页面，刷新清空。</p>
    </template>

    <template v-if="page===2">
     <div class="card tablecard">
      <div class="toolbar filebar"><div class="tabs" role="group" aria-label="资料分类"><button v-for="(t,i) in tabs" :key="t" :class="{on:tab===i}" @click="tab=i">{{t}}</button></div>
       <div class="search"><Search/><input placeholder="搜索文件名、格式或版本" aria-label="搜索资料" type="search" v-model="query"></div>
      </div>
      <div class="scroll"><table class="filetable"><thead><tr><th>文件名称</th><th>文件类型</th><th>版本</th><th>关联配置</th><th>关联文件</th><th>操作</th></tr></thead>
       <tbody><tr v-for="f in visibleFiles" :key="f.name"><td><div class="file"><span :class="['fileicon',f.fmt]"><component :is="f.fmt==='PDF'?FileText:f.fmt==='DWG'?ScanLine:FileBox"/></span><div><strong>{{f.name}}</strong><small>{{f.fmt}}</small></div></div></td><td>{{f.type}}</td><td><span class="version">{{f.version}}</span></td><td>{{model}} · {{cfg<2?(cfg?'B':'A'):configs[cfg]}}</td><td>{{f.links.length}} 个</td><td><button class="text" :aria-label="'查看关联 '+f.name" @click="showFile(files.indexOf(f))">查看关联 <ChevronRight/></button></td></tr></tbody>
      </table></div>
      <div v-if="!visibleFiles.length" class="empty"><Search/><h2>未找到相关文件</h2><button class="text" @click="query='';tab=0">清空筛选</button></div>
     </div>
     <p class="disclaimer"><Info/>关联配置随演示选项切换。文件名、版本与依赖均为模拟信息，不提供真实下载或解析。</p>
    </template>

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
   <div class="dialoghead"><h2 id="dlg-title">{{kind==='file'?'文件关联关系':kind==='help'?'原型操作指南':kind==='create'?'确认创建模拟订单':created?'模拟订单已创建':'模拟订单详情'}}</h2><button class="close" aria-label="关闭" @click="modal?.close()"><X/></button></div>
   <template v-if="kind==='help'"><div class="guide"><p>01　选择演示塔型、正整数数量和方案，生成采购清单。</p><p>右侧可切换互动实验室的 13 套三维装配。拖动旋转，滚轮或双指缩放，点选零件查看名称。分层后可单独查看系统。模型和管束只供对照，不改变选型或清单。</p><p>02　勾选采购项。修改塔型、数量或方案后，需重新选择。可随时切换到技术资料查看文件关联。</p><p>03　确认创建后可在订单列表查看当时的选择。刷新后清空。</p><p>本原型不连接数据库，不计算工程用量。整塔配置与 D26 辅机仍待确认。</p></div></template>
   <template v-else-if="kind==='file'">
    <div class="brief"><strong>{{files[fileIndex].name}}　{{files[fileIndex].version}}</strong><p>{{files[fileIndex].desc}} · {{configs[cfg]}}</p></div>
    <h3>关联文件 · {{files[fileIndex].links.length}}</h3>
    <button class="related" v-for="i in files[fileIndex].links" :key="i" @click="fileIndex=i"><Link2/>{{files[i].name}} <span>{{files[i].version}}</span><ChevronRight/></button>
    <p class="disclaimer">模拟关联，仅供界面预览。</p>
   </template>
   <template v-else>
    <div class="brief"><strong v-if="kind==='order'">{{detail?.id}}　·　{{detail?.date}}</strong>
    <strong v-else>已选 {{displayed.length}} 项物料</strong>
    <p>{{kind==='create'?label:detail?.model+' / '+detail?.qty+' 台 / '+detail?.config}}</p></div>
    <div class="minirow minihead"><span>选中采购项目</span><span>本次采购数量</span></div>
    <div v-for="(r,i) in displayed" :key="i" class="minirow"><span>{{r[0]}}<small>{{[r[1],r[5]].filter(Boolean).join(' · ')}}</small></span><strong>{{r[4]}} {{r[2]}}</strong></div>
    <p class="disclaimer"><Info/>仅在浏览器内存中模拟，刷新后清空，不保存到数据库。</p>
    <div class="actions" v-if="kind==='create'"><button class="secondary" @click="modal?.close()">返回修改</button><button class="primary" @click="create"><Check/>确认创建</button></div>
    <div v-else class="actions"><button class="primary" @click="modal?.close()">返回订单列表</button></div>
   </template>
  </article>
 </dialog>
</div>
</template>


