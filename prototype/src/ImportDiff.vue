<script setup lang="ts">
import type {compareImport} from './importDiff'
defineProps<{diff:ReturnType<typeof compareImport>}>()
</script>

<template>
 <details class="diff" :class="{alert:diff.duplicates}">
  <summary>
   <strong>导入对比</strong>
   <span v-if="diff.duplicates" class="risk">疑似重复 {{diff.duplicates}} 组</span>
   <span>{{diff.summary}}</span>
  </summary>
  <p>按名称、规格和单位分组，仅供核对。重复行会分别保留，不合并数量。</p>
  <ul v-if="diff.changes.length">
   <li v-for="group in diff.changes" :key="group.key">
    <b :class="{risk:group.kind==='疑似重复'||group.kind==='移除'}">{{group.kind}}</b>
    <div>
     <strong>{{(group.incoming[0]||group.before[0]).cells.slice(0,2).filter(Boolean).join(' · ')}}</strong>
     <div v-for="(entry,i) in [...group.before,...group.incoming]" :key="i" class="line">
      <span>{{entry.label}}</span>
      <span v-if="group.incoming.length&&entry.cells.slice(0,2).some((v,j)=>v!==group.incoming[0].cells[j])">{{entry.cells.slice(0,2).join(' · ')}}</span>
      <span>需求 {{entry.cells[3]||'—'}} {{entry.cells[2]}}　采购 {{entry.cells[4]||'—'}} {{entry.cells[2]}}</span>
      <span>{{entry.cells[5]}}</span>
     </div>
    </div>
   </li>
  </ul>
  <p v-else>未发现差异。</p>
 </details>
</template>

<style scoped>
.diff{margin:10px 0;background:#eff9f6;border:1px solid #cbe8e0;border-radius:8px;padding:10px 14px;font-size:13px;overflow-wrap:anywhere}
.alert{background:#fffaef;border-color:#f0d7a7}
summary{cursor:pointer;color:var(--ink)}
summary span{margin-left:10px;display:inline-block;font-variant-numeric:tabular-nums}
.risk{color:#9d461a;font-weight:600}
p{font-size:12px;margin:6px 0}
ul{margin:0;padding:0;list-style:none;max-height:27vh;overflow:auto}
li{display:grid;grid-template-columns:68px minmax(0,1fr);gap:8px;padding:8px 0;border-top:1px solid #172f3a1a}
b{color:var(--teal)}
.line{display:flex;gap:2px 18px;flex-wrap:wrap;align-items:baseline;margin-top:3px;font-size:12px;font-variant-numeric:tabular-nums}
.line span:first-child{width:96px;color:#536975}
.line span:last-child{color:#536975}
@media(max-width:560px){li{grid-template-columns:1fr;gap:3px}.line{gap:0 8px}.line span:first-child{width:100%}summary span{margin:3px 6px 0 0}summary strong{display:inline-block;margin-right:8px}}
</style>
