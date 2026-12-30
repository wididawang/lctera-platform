# LCTERA 网页原型 · 采购清单编辑和 Excel 导入

## 1. 当前总目标与验收标准

负责人已认可三维模型。最新要求是采购清单可自定义修改，可导入 Excel 并自动识别参数。本轮已实现并通过本机和离线 Edge 测试，等待用户用脱敏表反馈。修改、导入只在内存中生效，已建模拟订单必须保留当时的明细。D26 待定且禁选。P1 未通过，不进入 P2，环境任务 R02 继续暂停。

## 2. 已完成改动清单

- 正式项目根是现有 LCTERA 本地独立仓库。prototype/src/PurchaseEditor.vue 的 open、read、changeSheet、setHeader、rebuild、save 管理编辑草稿、增删、导入预览、匹配、调整、校验、取消、追加和替换。
- prototype/src/purchase.ts 的 workbook、mapColumns、metadata、materialize、issue、isD26、canOrder 处理工作表、表头、六项物料列、表头上方的塔型与数量及方案、跳过汇总与 D26、数量校验。仅支持 .xlsx，原型单文件上限 16 MB。仅有一列数量时复用并提示，零采购量不能选入订单。
- prototype/src/App.vue 的 commit、chosen、create、displayed 维护修改、勾选和订单明细快照。选型同步由用户勾选，默认不改。prototype/src/style.css 更新工具栏和明细样式。prototype/package.json、package-lock.json 新增 read-excel-file 9.3.33 及传递依赖，项目内 npm 官方源，未改全局配置。prototype/tests/purchase.cjs 为新增回归测试。
- 本次窗口 2026-12-29/new-chat 的 outputs/LCTERA-采购清单版/ 有新版离线 HTML、采购清单导入示例.xlsx、界面截图与测试 JSON。work/excel/ 有 fixtures.mjs、variants.xlsx 和本次修改前的 App.vue、依赖清单、HANDOFF.md。之前的三维验收包仍为历史版本。

## 3. 已运行验证与真实结果

- 在 prototype 运行 npm run typecheck、npm run build、npm run offline -- <输出 HTML>，最终均为 0。首次 TS7053 因 models 已改为 Ref 而初始取值仍为 models[0]，已修为 models.value[0]。测试工作簿由本机 Artifact Tool 生成，示例 A1:F4 导出再读回相符。
- Node 运行本次窗口 work/flow.cjs、项目 prototype/tests/models.cjs 均为 0。Edge 四页和 16 组布局通过，13 套装配和爆炸图在网页与断网 HTML 均通过，Canvas 回退通过。保持原有 127.0.0.1:59984 服务。
- Node 运行 prototype/tests/purchase.cjs <本机 Playwright 路径> <离线 HTML> <交付目录> <work/excel/variants.xlsx> 最终退出 0。首次测试报 locator.inputValue Timeout 4500ms exceeded，工作表下拉使用嵌套标签，测试已限定到文件选项内的下拉框。网页与断网均通过新增、删除、取消、负数、零、小数、D26、损坏文件、旧格式提示、表头第 3 行、多工作表、手动匹配、单列数量、纠错、选型同步、追加、替换、订单快照和刷新清空。全部采用模拟数据，未实测用户原表。

## 4. 未完成事项与下一步第一条指令

1. 先通读本文件、prototype/src/App.vue、PurchaseEditor.vue、purchase.ts、prototype/tests/purchase.cjs、prototype/tools/offline.mjs。检查 git status 与 http://127.0.0.1:59984/，已有预览时不要重复启动。首次复核可在采购清单中导入本次示例表。
2. 等负责人提供具体反馈或脱敏样表，如需适配再扩充参数别名、表头及映射测试。不要预设新的正式业务规则。真实 Excel 文件不进入日志、Git、截图或复审包。
3. 仅明确恢复 R02 时才读取前一版 HANDOFF 和 docs/planning/P1 继续环境工作。先前的 13 条业务决定与历史验证记录保持原状。

## 5. 关键约束与已排雷结论

只在本机内存演示，刷新清空，未开发服务器上传、正式 BOM 或存储。旧 .xls 请先另存为 .xlsx。导入仅识别常见表头和表头前带标签的选型参数，不执行公式或宏，公式请先在 Excel 重算保存。切换表头、工作表或列匹配会重建导入草稿，确认替换会清空旧勾选。D26 独立保留，禁止补零。三维预览与选型独立，250T-HL 和 KBL-250T 未建立工程对应。不要改变已确认的三维模型。
保留 main 暂存的 47 项、无提交、无远程，不重建仓库。依赖仅走已批准的官方渠道，禁止上传项目、修改全局配置、连接生产、启用正式业务。此前三维与环境历史详见同窗口 work/excel/HANDOFF.md。
