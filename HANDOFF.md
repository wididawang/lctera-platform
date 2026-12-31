# LCTERA 技术资料管理版交接

## 1. 当前总目标与验收标准

在采购对比版的「技术资料与工程文件」中自定义增改资料和实际附件。允许多选、编辑、取消、下载、关联、确认移除，并能在刷新后用手动导出的资料包恢复。原文件不变，网页及断网模式均不外传文件。

## 2. 已完成改动清单

- 本窗口项目为 `work/lctera/`，源码包根目录为 `LCTERA/`。基于公开仓库 e09558c 及上轮未提交的采购对比版，未提交、未推送、未上线。保留旧 HTML 和源码 ZIP。上轮采购细节在本窗口 `work/handoff-before-files.md`。
- `prototype/src/App.vue` 用 documents 保持页面切换间的资料状态，替换静态示例区和旧详情弹窗，新增入口及操作说明。`prototype/src/style.css` 适配标题操作区。
- `prototype/src/FileLibrary.vue` 的 add、edit、pick、save、detail、remove、backup、read、restore 实现多选和拖入、仅登记信息、修改类别版本配置及说明、双向关联、下载原件、搜索、移除及本地资料包管理。窄屏使用卡片布局。
- `prototype/src/library.ts` 的 initialFiles、saveFiles、identity、bundle、readBundle 管理 6 条示例、稳定 ID、同名同版本提示及 .lctera 文件的生成和读取。格式为签名、索引长度、UTF-8 JSON 索引和原始附件。校验格式、长度、ID、重复和关联，未做加密或防篡改签名。
- `prototype/tests/library.cjs` 新增自动化测试，接入 `prototype/tests/review.cjs`。`README.md` 补充操作说明。保留上轮采购、历史文档检查和 Pages 发布前测试配置。

## 3. 已运行验证与真实结果

- 在 prototype 使用本机 npm CLI 执行 npm run typecheck、npm run build、npm run offline，均退出 0。离线版内嵌 13 套模型。
- 通过 Node 启动 Vite 本机动态端口，以 Edge 执行 tests/library.cjs。首次测试在采购页报 strict mode violation，同名“技术资料”按钮有两个。测试已限定主导航。复测 LIVE 和 OFFLINE 均通过。覆盖批量添加、配置与关联、取消修改、改名、同版本重名、无附件记录、切页保留、筛选、删除确认与解除关联、刷新清空、截断包拒绝、恢复取消与确认、下载字节核对、更换附件及 320、390、768、1121、1440 五种宽度。测试仅使用模拟字节。
- git diff --check 和 python -I -B -X utf8 checks/verify_docs.py 通过。上轮完整 npm test 通过，本次修改后仅单独运行资料库浏览器用例，未重跑全套采购及三维渲染，未验证远程 CI。未测试真实工程文件或超大文件。

## 4. 未完成事项与下一步第一条指令

1. 从窗口根执行 git -C work/lctera status --short。阅读项目 AGENTS.md、README.md、本文件及上述修改文件。源码包解压后直接进入 LCTERA。
2. 优先使用 outputs 中的技术资料管理版 HTML 验收。新增两个模拟文件、互相关联，导出资料包，刷新后恢复并下载附件。继续开发前在 prototype 执行 npm test 复跑全部流程，已安装依赖的 Windows 默认使用 Edge。
3. 按负责人反馈调整。除非明确要求，不推送和部署，不启动 P2 或恢复 R02。

## 5. 关键约束与已排雷结论

资料仅保存在当前页面的浏览器内存，刷新或关闭会清空。导出包包含全部附件原件且未加密，只在受控位置保存。恢复需明确确认，会替换当前资料库，不含采购草稿与订单。移除不改磁盘原件。类别和适用配置用于人工登记，未解析 CAD 或建立正式物料绑定。无后台上传或自动保存，不将真实工程资料、客户数据、凭据、测试输出和依赖写入源码包。不得更改已确认的模型数据、渲染运行时或 D26 待定规则。
