<script setup lang="ts">
import {computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch} from 'vue'
import {Box, ChevronDown, Maximize2, Minimize2, Minus, Plus, RotateCcw, X} from 'lucide-vue-next'
import catalog from './lab/catalog.json'
import {mountViewer, readModel, type View} from './lab/viewer'

const selection = defineModel<{code:string, scheme:number, exploded:boolean}>({required:true})
const model = computed(() => catalog.find(item => item.code === selection.value.code)!)
const systems: Record<string,string> = {
  fan:'风机组件', spray:'喷淋管组', coil:'换热盘管', fill:'填料组件',
  body:'箱体结构', basin:'集水箱', pump:'水泵组件'
}
const stage = ref<HTMLElement>()
const dialog = ref<HTMLDialogElement>()
const large = ref(false)
const status = ref<'loading'|'ready'|'error'>('loading')
const available = ref(new Set<string>())
const emit=defineEmits<{find:[keyword:string]}>()
const picked = ref('')
const keyword = ref('')
// Text search only. Groups are not verified BOM identities.
const terms:Record<string,string>={fan:'风机',spray:'喷淋',coil:'盘管',fill:'填料',pump:'水泵',body:'箱',basin:'水箱'}
const home = {yaw:.585, pitch:.465, zoom:1, panX:0, panY:0}
const view = reactive<View>({...home, scheme:selection.value.scheme, spread:selection.value.exploded?100:0, group:''})
let viewer: ReturnType<typeof mountViewer> | undefined
let request: AbortController | undefined
const pointers = new Map<number, {x:number, y:number}>()
let start = {x:0,y:0}, moved = false
const clamp = (n:number,a:number,b:number) => Math.min(b,Math.max(a,n))

function clearPick() {
  if (picked.value) viewer?.pick()
  picked.value = ''
}
function reset() {
  clearPick()
  Object.assign(view,home)
  if (view.group === 'fan') view.pitch = 1.03
  if (view.group === 'coil') Object.assign(view,{yaw:.32,pitch:.41})
}
function selectModel(e:Event) {
  selection.value = {...selection.value, code:(e.target as HTMLSelectElement).value, scheme:0}
  view.scheme = 0
  view.group = ''
  reset()
}
function changeScheme(e:Event) {
  view.scheme = Number((e.target as HTMLSelectElement).value)
  selection.value = {...selection.value, scheme:view.scheme}
  available.value = viewer?.groups(view.scheme) ?? new Set()
  if (!available.value.has(view.group)) view.group = ''
  reset()
}
function switchMode(exploded:boolean) {
  selection.value = {...selection.value, exploded}
  view.spread = exploded ? 100 : 0
  view.group = ''
  reset()
}
function toggleSize() {
  const el = dialog.value
  if (!el) return
  if (large.value) el.close()
  else el.showModal()
  large.value = el.open
  nextTick(() => {
    stage.value?.focus({preventScroll:true})
    viewer?.invalidate()
  })
}
function cleanup() {
  request?.abort()
  viewer?.dispose()
  viewer = undefined
  pointers.clear()
}
async function load() {
  cleanup()
  status.value = 'loading'
  const {signal} = request = new AbortController()
  const fail = () => { if (!signal.aborted) status.value = 'error' }
  try {
    const data = await readModel(model.value.code, signal)
    if (signal.aborted || !stage.value) return
    viewer = mountViewer(stage.value,data,view,()=>{ status.value = 'ready' },fail)
    available.value = viewer.groups(view.scheme)
  } catch { fail() }
}
watch(() => model.value.code, load)
watch(view, () => viewer?.invalidate())
onMounted(load)
onBeforeUnmount(cleanup)

function zoom(factor:number) {
  const next = clamp(view.zoom * factor,.55,4)
  view.panX *= next/view.zoom
  view.panY *= next/view.zoom
  view.zoom = next
}
function rotate(dx:number,dy:number) {
  view.yaw -= dx
  view.pitch = clamp(view.pitch+dy,-1.54,1.54)
}
function press(e:PointerEvent) {
  if (e.button !== 0 && e.button !== 2) return
  const pos = {x:e.clientX,y:e.clientY}
  if (!pointers.size) { start = pos; moved = e.button !== 0 }
  else moved = true
  pointers.set(e.pointerId,pos)
  stage.value?.setPointerCapture(e.pointerId)
}
function drag(e:PointerEvent) {
  const prev = pointers.get(e.pointerId)
  if (!prev) return
  const x=e.clientX, y=e.clientY
  if (Math.hypot(x-start.x,y-start.y)>4) moved = true
  if (!moved) return
  if (pointers.size===2) {
    const other = Array.from(pointers.values()).find(p=>p!==prev)!
    const distance = Math.hypot(prev.x-other.x,prev.y-other.y)
    if (distance>4) zoom(Math.hypot(x-other.x,y-other.y)/distance)
  } else if (e.shiftKey || (e.buttons & 2)) {
    view.panX += x-prev.x
    view.panY += y-prev.y
  } else rotate((x-prev.x)*.008,(y-prev.y)*.008)
  pointers.set(e.pointerId,{x,y})
}
function release(e:PointerEvent) {
  if (!pointers.delete(e.pointerId) || moved || !stage.value) return
  const box = stage.value.getBoundingClientRect()
  const part = viewer?.pick([e.clientX-box.left,e.clientY-box.top])
  keyword.value = part ? terms[part.group]||part.name : ''
  picked.value = part ? systems[part.group] + ' · ' + part.name : ''
}
function keys(e:KeyboardEvent) {
  const actions: Record<string,()=>void> = {
    ArrowLeft:()=>rotate(-.15,0), ArrowRight:()=>rotate(.15,0),
    ArrowUp:()=>rotate(0,.12), ArrowDown:()=>rotate(0,-.12),
    '+':()=>zoom(1.2), '=':()=>zoom(1.2), '-':()=>zoom(1/1.2), Home:reset
  }
  if (Object.hasOwn(actions,e.key)) { e.preventDefault(); actions[e.key]() }
}
</script>

<template>
 <dialog class="viewerDialog" ref="dialog" aria-label="三维装配大图" @cancel.prevent="toggleSize" @click.self="toggleSize"></dialog>
 <Teleport :to="large && dialog ? dialog : 'body'" :disabled="!large">
  <section class="drawing" :class="{large}" aria-label="冷却塔三维参考模型">
   <div class="modelHead">
    <div class="modelSelect" :title="model.note">
     <Box/><select aria-label="切换参考模型" :value="model.code" @change="selectModel">
      <option v-for="m in catalog" :key="m.code" :value="m.code">{{m.model}}{{m.code.startsWith('400')?' · '+m.label:''}}</option>
     </select><ChevronDown/>
    </div>
    <div class="viewSwitch" role="group" aria-label="三维视图">
     <button :aria-pressed="!selection.exploded" @click="switchMode(false)">总装</button>
     <button :aria-pressed="selection.exploded" @click="switchMode(true)">分层爆炸</button>
    </div>
    <button class="square" :aria-label="large?'退出大图':'放大查看'" :title="large?'退出大图 (Esc)':'放大查看'" @click="toggleSize">
     <Minimize2 v-if="large"/><Maximize2 v-else/>
    </button>
   </div>

   <div class="modelSpace">
    <div class="machine" ref="stage" role="img" tabindex="0" :aria-label="model.model+' 三维模型。方向键旋转，加减键缩放，Home 复位。'"
     :aria-busy="status==='loading'" @pointerdown="press" @pointermove="drag" @pointerup="release"
     @pointercancel="pointers.delete($event.pointerId)" @lostpointercapture="pointers.delete($event.pointerId)"
     @contextmenu.prevent @wheel.prevent="zoom(Math.exp(-Math.sign($event.deltaY)*.13))" @keydown="keys" @dblclick="reset"></div>
    <div v-if="status!=='ready'" class="loadMessage" role="status">
     <template v-if="status==='loading'">正在载入 {{model.model}}…</template>
     <template v-else>无法载入模型 <button @click="load">重新载入</button></template>
    </div>
    <div v-else class="camera">
     <button class="square" aria-label="放大模型" title="放大模型" @click="zoom(1.25)" :disabled="view.zoom>=4"><Plus/></button>
     <button class="square" aria-label="缩小模型" title="缩小模型" @click="zoom(.8)" :disabled="view.zoom<=.55"><Minus/></button>
     <button class="square" aria-label="重置视角" title="重置视角" @click="reset"><RotateCcw/></button>
    </div>
    <div v-if="picked" class="pick">
      <span>{{picked}}</span>
      <button class="find" title="按关键词搜索当前配置的物料，不代表工程匹配" @click="emit('find',keyword)">搜物料</button>
      <button title="清除零件选择" aria-label="清除零件选择" @click="clearPick"><X/></button>
    </div>
   </div>

   <div class="modelFoot">
    <div v-if="selection.exploded" class="splitControls">
     <div class="modelSelect">
      <select v-model="view.group" aria-label="查看装配系统" @change="reset">
       <option value="">全塔装配</option>
       <option v-for="g in Object.keys(systems).filter(g=>available.has(g))" :key="g" :value="g">{{systems[g]}}</option>
      </select><ChevronDown/>
     </div>
     <span>展开</span><input aria-label="展开比例" type="range" min="0" max="100" v-model.number="view.spread" @input="clearPick">
     <output>{{view.spread}}%</output>
    </div>
    <div class="modelMeta">
     <div v-if="model.schemes.length" class="modelSelect">
      <select aria-label="参考模型管束方案" :value="view.scheme" @change="changeScheme">
       <option v-for="(s,i) in model.schemes" :value="i" :key="s">{{s}}</option>
       <option :value="-1">全部叠加</option>
      </select><ChevronDown/>
     </div>
     <span v-if="model.code==='300'" class="caution">缺吊装板 × 4</span>
     <span class="hint">拖动旋转 · 滚轮缩放 · 点击查件</span>
     <span class="scope">仅供参考 · 未关联选型</span>
    </div>
    <div v-if="large" class="modelNote">{{model.model}} · {{model.label}}　{{model.note}}　右键拖动平移，双击复位。</div>
   </div>
  </section>
 </Teleport>
</template>

<style scoped>
.viewerDialog {
  width:min(96vw,1720px); height:94dvh; max-width:none; max-height:none;
  padding:0; background:#142b39; overflow:hidden
}
.viewerDialog::backdrop {background:#04151fd1}
.drawing {
  position:relative; isolation:isolate; container-type:inline-size;
  min-width:0; min-height:405px; display:grid; grid-template-rows:auto 1fr auto;
  overflow:hidden; color:#d2e5ed; padding:19px 21px 16px;
  background-color:#132c3a;
  background-image:linear-gradient(90deg,#94cbd509 1px,transparent 1px),
    linear-gradient(#94cbd509 1px,transparent 1px),radial-gradient(ellipse at 49% 44%,#315064,#142c3a 83%);
  background-size:25px 25px,25px 25px,auto
}
.large {height:100%; min-height:0; padding:clamp(12px,2.4vw,36px)}
.modelHead,.modelMeta,.modelSelect,.splitControls,.viewSwitch,.pick {display:flex;align-items:center}
.modelHead,.modelMeta,.splitControls {gap:12px}
.modelHead {min-width:0; justify-content:space-between}
.modelSelect {position:relative; min-width:0; color:#edfafa}
.modelSelect svg {position:absolute;pointer-events:none}
.modelSelect svg:first-child {left:0;color:#79e0cf;width:21px;height:21px}
.modelSelect svg:last-child {right:7px;width:14px;color:#b9d4de}
.modelSelect select {
  display:block; width:auto; field-sizing:content; min-width:0; max-width:100%; white-space:nowrap;
  text-overflow:ellipsis; height:31px; padding:0 25px 0 10px;
  background:#0e2534c9; color:inherit; border:1px solid #496573; font-size:12px; font-weight:500; border-radius:6px
}
.modelSelect select:hover,.square:hover:enabled {background:#315768;border-color:#72a8b4}
.modelSelect select:focus-visible,.drawing button:focus-visible,.machine:focus-visible {
  outline:2px solid #6ce5ce;outline-offset:2px
}
.modelSelect option {background:#fff;color:#1a3642}
.modelHead .modelSelect {margin-right:auto}
.modelHead select {padding-left:30px; background:transparent; border-color:transparent; height:36px; font-size:17px; font-weight:650; letter-spacing:.4px}
.viewSwitch {border:1px solid #456170;padding:3px;border-radius:8px;gap:2px;background:#0b2231;flex:none}
.viewSwitch button {font-size:12px;border-radius:5px;color:#c0d8e3;height:28px;padding:0 13px}
.viewSwitch button:hover {background:#254657;color:#fff}
.viewSwitch button[aria-pressed=true] {background:#245963;color:#adf8e9;font-weight:600}
.square {width:33px;height:33px;flex:none;color:#d6e8ef;border-radius:7px;background:#102735bc;border:1px solid #446170}
.square svg {width:16px;height:16px}
.modelSpace {position:relative; min-height:0; margin:5px 0 7px}
.modelSpace:before {content:""; position:absolute; inset:76% 15% 0; background:radial-gradient(ellipse,#020f1763,transparent 68%); pointer-events:none}
.machine {position:absolute;inset:0 31px 0 3px;touch-action:none;cursor:grab;outline:none;user-select:none;border-radius:6px}
.machine:active {cursor:grabbing}
.machine :deep(canvas) {display:block;width:100%;height:100%}
.camera {position:absolute;right:0;top:50%;transform:translateY(-50%);display:grid;gap:5px}
.pick,.loadMessage {position:absolute;left:50%;transform:translateX(-50%);border-radius:6px;color:#defbf7;background:#0b2435ed}
.pick {max-width:86%;bottom:4px;font-size:12px;padding:6px 9px;border:1px solid #519689}
.pick span {overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pick button{padding:3px 5px;color:white}
.pick .find{margin-left:6px;color:#79f4d9;border-left:1px solid #64808c;padding-left:9px}
.pick svg {width:14px;height:14px}
.pick:active:not(:disabled) {transform:translate(-50%,1px)}
.loadMessage {top:44%;padding:9px 13px;font-size:13px;white-space:nowrap}
.loadMessage button {color:#86f3dc}
.modelFoot {min-width:0}
.modelMeta,.splitControls,.modelNote {font-size:12px;color:#bed4df;white-space:nowrap}
.scope {margin-left:auto;color:#b0c9d3}
.caution {color:#ffd99a}
.splitControls {padding-bottom:10px}
.splitControls input {accent-color:#66e3c5;flex:1;min-width:28px;height:20px;margin:0;cursor:pointer}
.splitControls output {min-width:35px;text-align:right;color:#94f5df;font-variant-numeric:tabular-nums}
.modelNote {border-top:1px solid #ffffff21;margin-top:13px;padding-top:12px;white-space:normal}
@media(max-width:880px){.drawing:not(.large){height:clamp(355px,75vw,510px);min-height:0;padding:14px}}
@container (max-width:520px) {
  .modelHead,.modelMeta,.splitControls {gap:8px}
  .modelHead select {font-size:15px}
  .viewSwitch button {padding-inline:10px}
  .modelMeta:has(.caution) .hint {display:none}
  .hint {font-size:11px}
}
@container (max-width:425px) {
  .hint {display:none}
  .modelHead .modelSelect svg:first-child {display:none}
  .modelHead select {font-size:14px;padding-left:0}
  .viewSwitch button {font-size:11px;padding-inline:7px;height:25px}
  .square {width:29px;height:29px}
  .scope,.caution {font-size:11px}
  .machine {right:26px;left:0}
  .modelMeta {flex-wrap:wrap}
  .modelMeta .modelSelect {max-width:54%}
  .splitControls,.modelSelect select {font-size:11px}
  .modelSelect select {padding-left:7px}
  .modelHead select {padding-left:1px}
}
@container (max-width:320px) {
  .modelHead {gap:5px}
  .modelHead select {font-size:13px;letter-spacing:0}
  .viewSwitch button {padding-inline:5px}
  .hint,.modelMeta:has(.caution) .scope {display:none}
}
@media(max-height:510px){.large .modelNote {display:none}.large {padding:10px 16px}}
</style>
