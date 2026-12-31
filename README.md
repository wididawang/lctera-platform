# LCTERA 冷却塔技术平台

LCTERA（原 KELDE）冷却塔技术平台的项目仓库：包含**可在线访问的网页原型源码**、产品规划与技术设计文档，以及业务规则确认记录。面向项目负责人、开发者与 AI 协作者。

- **在线网页原型**：https://wididawang.github.io/lctera-platform/
- **源码仓库**：https://github.com/wididawang/lctera-platform
- **历史索引**：[P0-002 规划索引](P0-002_规划索引.md)（保留原始版本和相对链接）

## 当前内容

| 模块 | 位置 | 说明 |
|---|---|---|
| 网页原型（Vue 3 + Vite + TypeScript） | [`prototype/`](prototype/) | 四个页面：业务工作台（含 13 套冷却塔三维装配预览）、采购清单（在线编辑 + `.xlsx` 导入识别）、技术资料（本机附件、编辑、关联和资料包）、客户订单（模拟下单）。全部为浏览器内存演示，刷新清空，不连接数据库。 |
| 产品与技术规划（16 份） | [`docs/planning/`](docs/planning/) | 需求、总体架构、数据库设计、核心流程、页面结构、资料库、采购规则、订单、部署、阶段计划、风险、验收标准、离线同步、文件管理、冲突一致性、存储安全与恢复。 |
| P0-003 工程样本与业务规则确认 | [`docs/planning/P0-003_工程样本与业务规则确认/`](docs/planning/P0-003_工程样本与业务规则确认/) | 工程资料盘点、样本说明、匹配规则、采购清单生成规则、CAD/Inventor 关系、订单字段、待签认问题清单与执行报告。 |
| P1 样本与环境确认 | [`docs/planning/P1/`](docs/planning/P1/) | 工程样本确认、基准变化与拒绝样本、A01–A07 业务规则签认表、B 类技术条件、环境隔离方案与执行报告。 |
| 可复跑检查脚本 | [`checks/`](checks/) | 仅用 Python 标准库的文档结构/不变量检查：`verify_p0_002.py`、`verify_p0_003.py`、`verify_p1_001.py`。 |
| 进度与交接 | [`总进度索引.md`](总进度索引.md)、[`HANDOFF.md`](HANDOFF.md) | 阶段状态入口与最近一版工作交接（采购清单编辑 + Excel 导入）。 |
| 后端 / Web 环境骨架 | [`backend/`](backend/)、[`web/`](web/) | 仅依赖清单与最小工程骨架，正式业务功能尚未开发。 |

## 网页原型：本地运行

要求 Node.js 20.19+（或 22.12+）与 npm。

```bash
cd prototype
npm ci              # 按 package-lock.json 安装依赖
npm run dev         # 本地开发服务器（127.0.0.1，strictPort，默认 5173）
npm run typecheck   # vue-tsc --noEmit
npm run build       # 生产构建，输出到 ../var/r02/ui-dist
npm run preview     # 预览已构建产物（127.0.0.1，strictPort）
npm run offline -- <输出文件.html>   # 打包成单文件离线 HTML（内嵌 13 套模型）
```

模型文件约 16 MB，位于 `prototype/public/models/*.json`，`catalog.json` 中记录了对应的 SHA-256，请勿改动已确认的模型数据。

### 管理技术资料

进入「技术资料」，点击「新增文件」即可多选或拖入本机文件，也可只填写名称登记资料。可以修改类别、版本、配置、说明和双向关联。点文件名查看详情，下载保留附件的原名。移除只影响本页，电脑上的原文件不变。

刷新前请「导出资料包」。下载的 `.lctera` 文件包含全部资料和附件原件，未经加密，请妥善保管。下次通过「恢复资料包」选择可信备份，确认后会替换当前资料库。资料不上传、不自动保存，未做 CAD 解析或工程绑定。

### 试用采购导入

保留默认选型，进入采购清单，点击「导入 Excel」和「下载对比示例」。选择下载的工作簿后，试用以下两张模拟表。

- 「清单变更」默认追加时提示 6 组疑似重复。切换到「替换原清单」，展开「导入对比」，可见风机采购量从 3 台调到 2 台，控制柜移除，模拟接头新增，另有 5 组不变。确认替换后可撤销并恢复原勾选。
- 「疑似重复」保留两行分批采购的接头，显示来源及各自数量，另有一行未定辅机会被隔离。重复判断仅用名称、规格、单位，不能证明物料工程身份。系统不会自动合并、求和或删除重复行。配置冲突时另建草稿，保留原配置。

### 自动回归

在 `prototype/` 完成 `npm ci` 后运行 `npm test`。Windows 默认使用本机 Edge，其他系统用 Playwright Chromium，首次运行前可用 `npx playwright install chromium` 安装。可用环境变量 `LCTERA_BROWSER` 选择 `chromium`、`msedge` 或 `chrome`，也可用 `LCTERA_BROWSER_PATH` 指定浏览器可执行文件。

测试会执行类型检查、生产构建、模拟表生成、离线打包、网页和断网采购与模型回归。预览服务在 127.0.0.1 自动分配空闲端口，结束后关闭。可用 `LCTERA_TEST_PORT` 固定端口，单独运行采购或模型脚本时用 `LCTERA_PREVIEW_URL` 指向已有本机预览。报告、截图和模拟表都写到被忽略的 `var/regression/`。只生成三份测试工作簿时运行 `npm run fixtures`。

### 文档检查

在项目根目录运行 `python -I -B -X utf8 checks/verify_docs.py`。它先检查当前 README 的入口和链接，再执行 P0-002、P0-003、P1-001 的文档检查。各阶段的原命令也可单独运行。

历史校验采用 `checks/history/` 下的原始脚本，在临时目录中把 P0-002 索引还原为当时的 README。历史指纹、规划文件和工作区原件保持不变。文档通过只表示记录和结构符合预期，P1 仍待签认。

### 自动部署（GitHub Pages）

推送到 `main` 或手动触发后，`.github/workflows/deploy-pages.yml` 会安装锁定依赖、检查当前及历史文档，并执行类型检查和生产构建；通过的 `var/r02/ui-dist/` 网页产物会上传到 GitHub Pages。测试工作簿、截图和离线 HTML 均不随网站发布。

端到端自动回归（`npm test`，含网页与断网版采购、资料库和 13 套模型）由独立的 `.github/workflows/e2e-regression.yml` 在推送到 `main` 或手动触发时运行，不阻塞部署。GitHub 云端运行器性能有限，结果仅供参考，最终以本地回归为准。

## 数据与边界

- 网页原型**只做界面与交互演示**：不连接数据库、不计算真实工程用量、不保存到服务器；刷新或关闭页面后模拟订单与清单修改全部清空。
- 仓库内**不包含**真实订单/客户文件、真实 Excel 工作簿、图纸（DWG/IAM/IPT）或任何密钥；`.gitignore` 已排除 `*.xlsx`、`*.dwg`、`*.iam`、`*.ipt`、`*.zip`、`/var/`、`node_modules/`、`.venv/` 等。
- 业务规则以 `docs/planning/` 中经项目负责人签认的版本为准，未经签认的内容不得当成正式规则实现。**D26 辅机待定，锁定不可选**。
- 三维模型（`prototype/src/lab/` 与 `prototype/public/models/`）已由负责人确认，除非明确要求，不要改动几何或模型数据。

## 给 AI 协作者

请先读 [`AGENTS.md`](AGENTS.md)，其中写明了目录结构、代码入口、常用命令、修改边界与交接要点。
