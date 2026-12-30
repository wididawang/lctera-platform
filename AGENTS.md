# AGENTS.md · LCTERA 冷却塔技术平台（给 AI 协作者的说明）

本文件面向接手本仓库的其他 AI / 开发者。开始改动前请先读完本文件、根目录 [`README.md`](README.md) 与 [`HANDOFF.md`](HANDOFF.md)。

## 1. 项目是什么

LCTERA（原 KELDE）冷却塔技术平台。仓库目前的核心可运行产物是 `prototype/` 下的**网页原型**（Vue 3 + Vite + TypeScript）：

- **业务工作台**：塔型/数量/方案演示选型 + 右侧三维冷却塔装配预览（13 套模型：50/100/150/200/250hl/300/350/400/400unit/450/500/600/800）。
- **采购清单**：物料表格、勾选本次采购项、在线编辑（`PurchaseEditor.vue`）、导入 `.xlsx` 并自动识别表头/列映射/塔型与数量参数（`purchase.ts`）。
- **技术资料**：CAD/Inventor/配套文件关联关系示例（纯演示数据）。
- **客户订单**：把勾选项创建为模拟订单，详情为创建时的快照，仅保存在浏览器内存，刷新清空。

`docs/planning/` 是产品、架构、数据库、流程、规则确认等 16+ 份规划与签认文档，是业务口径的依据。`checks/` 是可复跑的 Python 标准库检查脚本。`backend/`、`web/` 只有环境骨架，尚未开始正式业务开发。

## 2. 目录结构

```
.
├── README.md                 项目总览 + 原 P0-002 规划索引
├── HANDOFF.md                最近一版工作交接（采购清单编辑 + Excel 导入）
├── 总进度索引.md              各阶段状态与证据
├── AGENTS.md                 本文件
├── prototype/                ★ 网页原型（唯一完整可运行的应用）
│   ├── index.html
│   ├── vite.config.ts        base:'./'；build.outDir '../var/r02/ui-dist'
│   ├── public/models/*.json  13 套三维模型（catalog.json 记录 SHA-256）
│   ├── src/
│   │   ├── App.vue           四个页面、订单、资料关联、操作指南弹窗
│   │   ├── Tower.vue         三维预览容器（缩放/旋转/分层/爆炸图/点选）
│   │   ├── PurchaseEditor.vue 采购清单编辑与 Excel 导入弹窗
│   │   ├── purchase.ts       列名别名、表头识别、元数据、校验、D26 锁定
│   │   ├── style.css
│   │   └── lab/              三维运行时
│   │       ├── runtime.js    由互动实验室提取的渲染/装配运行时（不要手改）
│   │       ├── viewer.ts     模型读取与投影、WebGL/Canvas 回退
│   │       ├── catalog.json  13 套模型目录
│   │       └── runtime.d.ts
│   ├── tests/                Playwright 回归脚本（models.cjs / purchase.cjs）
│   └── tools/                import-lab.cjs（提取互动实验室）、offline.mjs（单文件离线 HTML）
├── docs/planning/            产品与技术规划、P0-003、P1 文档
├── checks/                   verify_p0_002.py / verify_p0_003.py / verify_p1_001.py
├── tests/                    环境探针脚本（check_page.cjs / local_probe.py）
├── config/                   dev/test 示例配置
├── backend/                  Python 依赖清单（FastAPI/SQLAlchemy/Alembic/psycopg）
├── web/                      环境骨架 package.json
└── .github/workflows/deploy-pages.yml  推 main 自动构建并发布 GitHub Pages
```

## 3. 常用命令

```bash
# 网页原型（在 prototype/ 下）
npm ci
npm run typecheck
npm run build                # 输出到 ../var/r02/ui-dist（被 .gitignore 忽略）
npm run offline -- out.html  # 单文件离线版
# 回归测试（需要本机 Playwright；用法见脚本头部注释）
node tests/models.cjs <playwright路径> [离线html] [报告目录]
node tests/purchase.cjs <playwright路径> [离线html] [交付目录] [variants.xlsx]

# 文档检查（仓库根目录；仅 Python 标准库）
python checks/verify_p0_002.py
python checks/verify_p0_003.py
python checks/verify_p1_001.py
```

本地预览：`npm run dev` 或 `npm run preview`；本地历史预览服务曾固定在 `127.0.0.1:59984`。

## 4. 修改边界（重要）

1. **不碰已确认的三维模型**：`prototype/public/models/*.json`、`prototype/src/lab/runtime.js`、`catalog.json` 中记录的模型与 SHA-256 已由项目负责人确认。除非用户明确要求，不改几何、不改运行时、不增删模型。
2. **不改业务口径**：业务规则、字段、状态、数量口径以 `docs/planning/` 中已签认内容为准；未签认事项不得擅自实现或编造。**D26 辅机待定，锁定不可选**；零采购量不可选入订单；缺项阻断。
3. **真实数据不进仓库**：不要提交真实 Excel、订单/客户资料、图纸（DWG/IAM/IPT）、数据库文件、密钥、`.env`、`var/`。导入测试只用脱敏/模拟表。
4. **网页原型仅内存演示**：不接数据库、不上传服务器、不写 localStorage 作为正式存储；刷新清空是既定行为。
5. **模型选择与选型独立**：右侧三维预览默认 `250hl`，与未确认的 `KBL-250T` 配置没有工程对应关系。
6. **改代码保持最小**：不做无关重构；改完跑 `npm run typecheck` 与 `npm run build` 验证。推送 `main` 会自动发布 GitHub Pages，改动前先在本地确认构建通过。
7. 如果用户只要求改文件、不发布，不要自动提交/推送。

## 5. 关键实现要点

- `vite.config.ts` 使用 `base: './'`，模型通过 `fetch('./models/<code>.json')` 相对路径读取，因此可以部署在 GitHub Pages 子路径 `/lctera-platform/` 下；离线单文件版则从页面内 `<script type="application/json" id="model-<code>">` 读取。
- 采购清单列匹配：`fields = [物料名称, 规格型号, 单位, 需求数量, 本次采购数量, 备注]`；`mapColumns()` 支持中英文别名与 NFKC 归一化；`metadata()` 从表头上方读取塔型/数量/配置；`materialize()` 跳过汇总行、D26 行并统计；`canOrder()` 要求校验通过且本次采购数量 > 0。
- 修改清单/导入后 `App.vue` 的 `commit()` 会重置勾选；只有用户勾选才同步选型参数；订单明细是创建时的副本。
- 交互与视觉样式集中在 `style.css`，左侧导航可收起（`compact`）。

## 6. 已知未完成事项与注意点

- 整塔配置项、辅机 D26、部分数量规则仍待项目负责人签认（见 `docs/planning/P0-003_工程样本与业务规则确认/07_待项目负责人签认问题清单.md`）。
- 尚未实测真实业务 Excel 原表，导入只验证过模拟表与示例表。
- P1 未通过前不进入 P2；环境任务 R02 处于暂停状态（见 `HANDOFF.md`）。
- 最近的交接细节（本轮完成了什么、验证结果）以 `HANDOFF.md` 为准，它会随工作推进更新。