import {amount,fields, type Material} from './purchase'

export const template:Material[]=[
 ['冷却风机','AX–900 / 3 kW','台','3','3','顶部组件'],
 ['淋水填料','PVC · 915 × 1442','张','120','96','分区配套'],
 ['喷淋水泵','5.5 kW · 100 m³/h','台','2','1','循环组件'],
 ['换热盘管','Φ22 × 3950','支','40','36','管组 A'],
 ['连接法兰','DN200 · 8 孔','片','4','4','配套连接'],
 ['喷淋分管','DN80 · PVC','根','8','6','管路组件'],
 ['控制柜','户外式 · IP55','台','1','1','电气配套'],
 ['辅机 D26','规格暂定','—','待定','待定','未签认，不可选']
]

// Only the built-in example, never a user's working rows.
export function exampleSheets(){
  const header=[
    ['模拟数据，仅供导入练习'],
    ['塔型','KBL-250T','台数',1,'方案','标准型'],
    fields
  ]
  const changed=template.slice(0,-2).map(r=>[...r])
  changed[0][4]='2'
  changed.push(['模拟接头','QA-J','个','3','3','与 D26 分开采购'])
  return [
    {name:'清单变更',rows:[...header,...changed.map(row=>row.map((v,i)=>i===3||i===4?amount(v):v))]},
    {name:'疑似重复',rows:[...header,
      ['模拟接头','QA-J','个',3,2,'第一批'],
      ['模拟接头','QA-J','个',3,1,'第二批'],
      ['辅机','未定','','','','请保留待定状态']]}
  ]
}
