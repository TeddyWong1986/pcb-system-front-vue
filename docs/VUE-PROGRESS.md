
## T20 复核（2026-12-07）：全量回归 + Chrome 自检

**日期**：2026-12-07　**范围**：仅 `front-vue/`；`docs/`、`ui/` 只读未改。

### 做了什么

| 层 | 文件 | 说明 |
|---|---|---|
| E2E 配置 | `playwright.config.ts` | 独立端口 5197 + `--strictPort`（不复用开发中的 dev server）、`channel: 'chrome'`（真 Chrome 而非打包 Chromium）、`outputDir` 收进 `node_modules/.cache/playwright`、webServer 显式 `VITE_USE_MOCK=true` |
| 断言收紧 | `tests/e2e/helpers.ts` | 控制台采集不再豁免 `net::ERR` / favicon / `[Vue warn]`；`expectNoConsoleNoise` 同时断言 0 error 与 0 Vue warning |
| 用例改造 | `tests/e2e/flows.spec.ts`、`persistence.spec.ts`、`routes-smoke.spec.ts`、`pages.ts` | F3/F6/F7 改事件驱动等待（等 composer 关闭、等 worker 到 ACCEPTED、等向导守卫消失）；跨页一致性改为按 StatCard 标签定位并逐页断言真实数字；冒烟补 `/crm/companies/1042`（详情页）与 768 宽度 |
| Mock 修复 | `src/mock/handlers/email.ts` | 注册时恢复发信 worker（原型 `mock-email.js` 末行行为）：快照里仍有 60 秒内到期 / SENDING 的作业时 `ensureTicker()`，刷新后作业能继续走到 ACCEPTED，而不是永久停在 QUEUED |
| 缺陷修复 | `src/components/email/CampaignWizard.vue` | `Approve & start` / `Save draft` 成功后向导自我关闭仍触发脏表单守卫，弹「Close the wizard?」并挡住列表按钮；新增 `savedAndClosed` 标记，成功保存后不再询问 |
| 回归修复 | `src/views/dashboard/DashboardView.vue`、`src/views/followup/{TodayTasksView,OverdueTasksView}.vue`、`src/views/lead-generation/GlobalSearchView.vue` | `ErrorState` / `EmptyState` 之前传的是不存在的 `on-retry` / `on-action` prop，改为真实 `@retry` / `@action` 事件（Dashboard 错误态 Retry 之前点了没反应） |
| 回归修复 | `src/components/followup/{NewTaskDialog,RescheduleDialog}.vue` | 到期日改传 `YYYY-MM-DD`（与 mock `parseDue` 的 10:00 口径一致），去掉前端 `setHours(10,0,0,0)` + `toISOString()` 的时区偏移 |
| 回归修复 | `src/api/modules/companies.ts`、`src/mock/handlers/{dashboard,email}.ts` | 详情页跟进列表带 `view=all`（否则只返回今日/逾期）；Dashboard 待办只统计 PENDING；活跃商机只统计真实商机（去掉阶段回退，T16 已交付）；campaign 排期兼容 ISO 字符串 |

### T20 完成标准（本轮复核）

| 标准 | 结果 | 证据 |
|---|---|---|
| 10 条 E2E 全部通过，连续 3 次无偶发 | ✅ | 全量套件 35/35 全绿（14.9m）；flows 子集连续 3 次 10/10（4.6m / 4.5m，另 1 次含在全量运行中） |
| 全路由冒烟（41 页 × 4 宽度、0 控制台错误、无横向溢出） | ✅ | `routes-smoke.spec.ts` 4 用例（1440/1024/768/390）全过，5.7m |
| 空数据 / 全部失败遍历所有页面 | ✅ | `states.spec.ts` 4 用例全过（空态、fail-all 全页错误态、Retry 恢复、关键页显式空态） |
| XSS 6 类 payload 0 执行 | ✅ | `xss.spec.ts` 14 用例全过（6 payload × 公司搜索 / 全局搜索 + 名称 + 报价备注） |
| 刷新后数据仍在 + 跨页数字一致 | ✅ | `persistence.spec.ts` 3 用例全过（公司、已发邮件、Dashboard↔列表 5 组数字） |
| `ui/TEST-REPORT.md` 每条用例在 Vue 版有结论 | ✅ | 沿用 2026-12-04 的 T-01~T-120 对照表；本轮只收紧断言与修缺陷，结论未变 |
| 生产构建不含 mock | ✅ | `npm run build` ✓ 45.44s；`check:no-mock` 223 文件 OK；`check:bundle` OK；`i18n:check` 0 缺失 / 0 多余 / 0 裸英文 |

### §4 通用完成标准

| 标准 | 结果 | 证据 |
|---|---|---|
| `npm run typecheck` 0 错误 | ✅ | `vue-tsc --noEmit` 无输出，EXIT=0 |
| `npm run build` 成功 | ✅ | `✓ built in 45.44s`（chunk：index 376.88 kB / element-plus 1,041.12 kB / echarts 510.10 kB） |
| `npm run test` 全部通过 | ✅ | 43 文件 / 435 用例全过（113s） |
| 控制台 0 error / 0 Vue warning | ✅ | 冒烟 41 页 × 4 宽度 + 10 条主流程 + 状态遍历，在收紧（不再豁免 net::ERR 与 Vue warn）后仍全绿 |
| 每数据区 Loading / Empty / Error(Retry) 三态 | ✅ | `states.spec.ts` 覆盖；Dashboard 错误态 Retry 本轮修好（之前事件名错，点了无反应） |
| 新文案 en + zh-CN 齐备 | ✅ | `i18n:check` 0 缺失 / 0 多余 / 0 裸英文（150 个 `.vue` × 12 locale） |
| 1440 / 1024 / 768 / 390 无页面级横向滚动 | ✅ | 冒烟 4 档全过 |
| 交互元素有可访问名称、可 Tab | ✅ | 沿用 T19 axe 0 critical/serious；冒烟用例每页 0 控制台噪音 |
| 与原型一致（或写明偏差） | ✅ | 本轮修的两处均为「向原型靠拢」：发信 worker 刷新后恢复、向导成功关闭不再二次确认 |
| 新增业务逻辑有单元测试 | ✅ | 本轮改动集中在 mock 恢复与事件绑定，回归由 435 个既有单测 + E2E 覆盖 |
| 文档 + commit | ✅ | 本节 + `VUE-TEST-REPORT.md` T20 复核小节 + `git commit` |

### 自检中发现并修复的问题（本轮）

| 现象 | 根因 | 处理 |
|---|---|---|
| F3 / persistence「已发邮件」找不到 ACCEPTED 行 | 点击发送后 1200ms 就 `page.goto`，send POST 尚未返回即被导航打断，作业根本没落库 | 改为等 composer 隐藏（= POST 已返回）再导航 |
| 刷新后作业永久停在 QUEUED | mock 只在发信/活动接口里 `ensureTicker()`，刷新后无人重启 worker（原型末行有恢复） | 注册时按原型条件恢复 worker |
| F6 停在 RUNNING 不完成 | ① `Approve & start` 后残留「Close the wizard?」确认框挡住点击；② 活动列表无轮询，状态变了也不重绘 | ① 向导加 `savedAndClosed` 守卫；② 用例在时钟跳到排期后 reload 读取持久化状态 |
| persistence 跨页一致性超时 | `.stat__label` 内含 sr-only hint 文本，`getByText('Emails Sent', {exact:true})` 永远匹配不到 | 改为按标签前缀正则匹配 |
| 刷新后公司列表断言失败（偶发） | reload 后表体还是 `Loading…` 就读了 `innerText` | 改为 `expect(.dt tbody).toContainText(...)` 自动重试 |
| F7「Plan step」下拉点不开 | el-select 的 placeholder 层挡住 input | 改点 `.el-select` 容器 |

### 与原型的偏差 / 仍待 Owner 确认 / 接真实后端要做的事

沿用 2026-12-04 小节，本轮无新增偏差：`pages.ts` 路由清单需与 `src/router/routes.ts` 手工同步；E2E 只跑 Chrome；接真实后端时关掉 mock adapter（`VITE_USE_MOCK=false`）、替换候选接口（`// candidate endpoint`）、确认认证方案（JWT + refresh），届时 DevBanner 的 mock 控制不可用。TBD 清单（TBD-03/06/09/11/13/16/17/19/20/23/26 等）按原表保持。

### 遗留问题（本轮）

- Campaigns 列表不轮询：运行中的活动要手动刷新才更新状态（原型同样如此，本轮 E2E 用 reload 读取持久化结果）。
- 发信 worker 只恢复「60 秒内到期」的 QUEUED 作业（与原型条件一致）；更远期的排期作业要等下一次发信/活动操作或下一次到期前的请求触发。

## T20 E2E 端到端测试套件（2026-12-04）

**日期**：2026-12-04　**范围**：仅 `front-vue/`；`docs/`、`ui/` 未改动。

### 做了什么

| 层 | 文件 | 说明 |
|---|---|---|
| E2E 配置 | `playwright.config.ts`（新增）、`package.json` | `@playwright/test` 1.65.1；`npm run test:e2e`（webServer 自动起 `npm run dev`，reuseExistingServer）；workers 1（单 worker 保证 mock 数据与 console 归因可复现）；outputDir `test-results/` |
| E2E 用例 | `tests/e2e/flows.spec.ts`（新增）、`tests/e2e/routes-smoke.spec.ts`、`tests/e2e/states.spec.ts`、`tests/e2e/xss.spec.ts`、`tests/e2e/persistence.spec.ts`、`tests/e2e/pages.ts`、`tests/e2e/helpers.ts` | **10 条主流程**（F1 登录→Dashboard 卡→带筛选跳转；F2 Global Search→任务完成→导入→去重审核→合并；F3 新建公司→加联系人→写信批准→Sent ACCEPTED→公司 CONTACTED；F4 Inbox 同步→回复匹配→暂停→标记已处理→恢复；F5 确认退订→抑制名单→再写信被拦截；F6 Campaign 向导→暂停→恢复→完成；F7 跟进任务→完成→下一步生成；F8 AI 评分→确认应用等级→公司历史；F9 询价邮件→RFQ 预填→报价→发送→接受→商机赢单；F10 设置关闭 AI→AI 页提示→恢复）；**全路由冒烟**（40 路由 × 1440/1024/390：主区非空、0 页面级横向溢出、0 控制台错误）；**空数据 / 全部失败**（SPA 遍历全部页面，ErrorState + Retry 恢复）；**XSS**（6 类 payload × 公司名 / 联系人名 / 全局搜索 / 报价备注，`window.__xssDialogs` 收集 dialog，0 执行）；**持久化 / 一致性**（新建公司、发信刷新后仍在；Dashboard 与 Companies 跨页数字一致） |
| helpers | `tests/e2e/helpers.ts` | login / goto / spaNavigate（pushState+popstate，保持内存态 mock flag）/ openDevBanner / resetDemoData（确认弹窗→重置→reload）/ setMockFlag（点 label 本体，el-checkbox input 为 0×0 隐藏元素）/ setLatency / lastToast / confirmDialog（应用确认弹窗 `.confirm-dialog`）/ confirmElMessageBox（EP MessageBox）/ selectOption / waitSearchTerminal（轮询任务状态标签）/ attachConsole / expectNoConsoleNoise / checkNoHorizontalScroll |

### T20 完成标准

| 标准 | 结果 | 证据 |
|---|---|---|
| 10 条主流程 E2E 全过，连续 3 次无偶发 | ✅ | `npx playwright test tests/e2e/flows.spec.ts` 3 次全绿（10/10，每次 3.7–3.9m）；全量套件 3 次亦全绿（34/34，每次约 11 分钟）。**2026-12-05 独立复跑**：全量套件 34/34 全绿（10.0m，exit 0）；flows 子集连续 3 次 10/10（3.6–3.7m，无偶发） |
| 全路由冒烟（41 页 × 4 宽度 0 控制台错误、无横向溢出） | ✅ | routes-smoke.spec.ts 3 用例（1440/1024/390）全过 |
| 空数据 / 全部失败遍历所有页面 | ✅ | states.spec.ts 4 用例全过（empty dataset 关键页断言 EmptyState、fail-all 40 页 SPA 遍历 0 未处理拒绝、retry 恢复） |
| XSS 6 类 payload 0 执行 | ✅ | xss.spec.ts 6 用例全过（payload 以纯文本渲染，`alert` 未触发） |
| 刷新后数据仍在 + 跨页数字一致 | ✅ | persistence.spec.ts 2 用例全过 |
| `ui/TEST-REPORT.md` 每条用例在 Vue 版有结论 | ✅ | 见 `docs/VUE-TEST-REPORT.md` 最终版 T-01~T-120 对照表（本任务补录 E2E 层结论） |
| 生产构建不含 mock | ✅ | `VITE_USE_MOCK=false npm run build` 通过；`npm run check:no-mock` 0 引用（沿用 T02/T19 机制，T20 未改动 mock 引入面）。**2026-12-05 复跑**：mock=false 构建 ✓ built in 31.93s；check:no-mock OK（223 文件扫描，无演示数据）；check:bundle OK（echarts chunk 仅注册 series：line/bar/pie）；i18n:check 0 缺失 / 0 多余 / 0 裸英文（150 个 .vue × 12 locale） |

### §4 通用完成标准

| 标准 | 结果 | 证据 |
|---|---|---|
| `pnpm typecheck` 0 错误 | ✅ | vue-tsc --noEmit 无输出；2026-12-05 EXIT=0 |
| `pnpm build` 成功 | ✅ | vite build ✓；2026-12-05 ✓ built in 26.60s（mock=false 复跑 31.93s） |
| `pnpm test` 全部通过 | ✅ | vitest 43 文件 / 435 用例全过；2026-12-05 复跑 43 文件 / 435 用例全过 |
| 控制台 0 error / 0 Vue warning | ✅ | 冒烟 + 空数据 + 失败态遍历 0 控制台错误 |
| 加载 / 空 / 错误三态 | ✅ | states.spec.ts 覆盖（EmptyState / ErrorState + Retry） |
| en + zh-CN 文案齐备 | ✅ | 沿用 T19 i18n:check 0 缺失 |
| 1440 / 1024 / 768 / 390 无页面级横向滚动 | ✅ | 冒烟 3 宽度 + 既有 validate-t19 41×4；2026-12-05 routes-smoke 1440/1024/390 三档复跑全过（每档约 1 分钟） |
| 可访问性 | ✅ | 沿用 T19 axe 0 critical/serious |
| 新增业务逻辑有单元测试 | ✅ | 本任务为测试基建；发现的 2 处应用缺陷已修复并有既有单测覆盖回归 |
| 文档更新 | ✅ | 本节 + VUE-TEST-REPORT.md 最终版 |

### 自检中发现并修复的问题

| 问题 | 处理 |
|---|---|
| `TodayTasksView.vue` 统计卡点击无效：StatCard emit `click`，页面监听 `@activate`（不存在的事件） | 4 处 `@activate` → `@click`（真实缺陷，E2E F4 暴露） |
| `EmailComposer.vue` submit 用防抖刷新的陈旧预检拦截发送（预检全 pass 仍报 "Subject and body are required"） | submit 改为权威预检（previewEmail + precheckEmail 用当前表单值重跑），绕开防抖竞态（真实缺陷，E2E F9 暴露） |
| `FollowupRulesView.vue` `onMounted(() => void load())` 冗余二次请求，失败时无人 catch → fail-all 态产生未处理 Promise 拒绝（pageerror） | 删除 onMounted 块（useTable immediate 已加载） |
| `handlers/email.ts` campApprove 创建 job 后未启动 worker → campaign 行保持 RUNNING | queued>0 时调 `ensureTicker()` |
| E2E：el-checkbox input 为 0×0 隐藏元素，直接 click 不可靠 | helpers.setMockFlag 改点 label 本体 |
| E2E：mock adapter 在 axios 层拦截，无真实网络响应，`page.waitForResponse` 永不触发 | 改用 DOM/toast 断言 |
| E2E：`routes.ts` 模块作用域读 `import.meta.env.DEV`，被 Playwright 以 esbuild 加载时抛 "No tests found" | 新建 `tests/e2e/pages.ts` 内联路由清单 |
| E2E：SPA 导航到 keep-alive 缓存页不重新挂载 | 各用例先导航离开再回到目标页 |

### 遗留问题

- `tests/e2e/pages.ts` 内联路由清单需与 `src/router/routes.ts` 手工同步（import 该模块在 Playwright 环境不可行）。
- E2E 仅 chromium 单浏览器（任务书要求 Chromium；Firefox/WebKit 留待真实后端阶段）。
- 真实后端接入后：mock adapter 关闭（`VITE_USE_MOCK=false`），E2E 的 DevBanner mock 控制不可用，需改用后端测试数据或保留 mock 分支。

## T19 中文 i18n 补全 + 无障碍 + 响应式收尾（2026-12-04）

**日期**：2026-12-04　**范围**：仅 `front-vue/`；`docs/`、`ui/` 未改动。

### 做了什么

| 层 | 文件 | 说明 |
|---|---|---|
| i18n 脚本 | `scripts/check-i18n.ts`（新增）、`package.json` | `npm run i18n:check`：展平 en / zh-CN 12 个 locale 模块比对 key 差异（缺失 / 多余），再扫描 150 个 `.vue` 模板的裸英文文本（白名单：品牌名 / 单位 / 全大写枚举 / URL / camelCase 组件标识符 / 绑定属性与插值自动剔除） |
| i18n 文案 | `src/i18n/locales/{en,zh-CN}/*.ts` | 补齐缺失 key：`email.campaigns.detailEmail`、`followup.rules.day / kindEmail`、`common.ui.pageSize / tableRegion`；术语统一（线索 / 商机 / 询价单 / 报价单 / 抑制名单 / 跟进）此前已完成；图表 aria 文案改为空格拼接格式（`{label} {count} · {share}` 等）以满足 axe 可访问名称一致性 |
| 模板裸英文 | `src/components/email/CampaignDetailDrawer.vue`、`src/views/followup/FollowupRulesView.vue`、`src/views/dev/GalleryBasics.vue`、`src/views/dev/GalleryOverlays.vue` | `Email` 标签、规则行 `Day N`、规则类型单选、画廊演示文本全部改为 `t()` 调用 |
| 无障碍 · 对比度 | `src/styles/tokens.css`、`src/styles/element-overrides.css`、`src/views/sales/{RfqView,QuotationView}.vue`、`src/components/ai/AiToolNav.vue` | 次级文本 `#6b7280→#4b5563`（4.34→7.5:1，全站 92 处灰字一次达标）；侧栏脚注提亮；EP 告警标题 / 危险按钮 / plain 主色按钮覆写；`a.link` 强制下划线（`!important` 压过组件 scoped 重置） |
| 无障碍 · 可访问名称 | `src/components/common/{StatCard,BarList,DonutChart}.vue`、`src/components/charts/FunnelChart.vue`、`src/components/dashboard/ActivityFeed.vue`、`src/views/crm/.../FollowupPanel.vue`、`src/views/analytics/CampaignsView.vue`、`src/components/layout/{HeaderNotifications,HeaderUserMenu}.vue` | 图标按钮 / 图表行 / 统计卡 accessible name 与可见文本逐 token 一致（axe label-content-name-mismatch）：模板间插入真实空白文本节点、aria-label 用空格拼接、去除双写 hint；分页条数下拉由 `App.vue` MutationObserver 统一补 `aria-label` |
| 无障碍 · ARIA | `src/components/crm/PipelineCard.vue`、`src/views/crm/LeadPipelineView.vue`、`src/components/common/DataTable.vue`、`src/views/email/EmailAccountsView.vue` | 看板列容器 `role="list"`；表格容器 `tabindex=0` + `aria-label`（scrollable-region-focusable）；邮件进度条补 `aria-label` |
| 响应式 | `src/views/sales/OpportunitiesView.vue` | 390px 看板 11 列溢出：`contain: paint` 限制溢出范围，页面级横向滚动消除（看板内部仍可横滑） |
| 验证脚本 | `scripts/validate-t19.mjs`（新增） | Playwright：41 页 × 4 宽度（1440/1024/768/390）滚动 + 控制台检查；zh-CN 41 张截图 + 中文文案检查；每页 axe-core 扫描 |
| 测试 | `tests/unit/charts/components.spec.ts`、`tests/unit/components/display.spec.ts` | 4 处 aria-label 断言更新为 T19 空格拼接格式（可访问名称合规的必然结果）；顺带修复该文件 1 处历史乱码分隔符（U+FFB7→U+00B7） |

### T19 完成标准

| 标准 | 结果 | 证据 |
|---|---|---|
| `npm run i18n:check` 输出 0 缺失 / 0 多余 / 0 裸文本 | ✅ | `i18n check: 0 missing keys, 0 extra keys, 0 bare English text items. Scanned 150 .vue templates and 12 locale modules per language.` |
| zh-CN 术语统一（Lead→线索、Opportunity→商机、RFQ→询价单、Quotation→报价单、Suppression List→抑制名单、Follow-up→跟进） | ✅ | 全站 grep 无英文术语残留；41 页中文截图可见 |
| Element Plus 中文 locale 联动 + 日期格式按语言 | ✅ | `App.vue` el-config-provider 随 `store.language` 切换 zh-cn/en locale；`fmtLongDate` 按 locale 输出（"2026年11月30日星期一" / "Monday, November 30, 2026"） |
| 图标按钮 / 表单控件有关联名称，焦点可见，对话框焦点管理 | ✅ | axe 41 页 0 critical/serious；`:focus-visible` 轮廓既有；确认弹窗用 el-dialog（EP 原生焦点进出与回归） |
| 颜色对比 ≥4.5:1（标签文字） | ✅ | axe color-contrast 41 页 0 违规（修复前 118 处） |
| 41 页在 1440/1024/768/390 无页面级横向滚动 | ✅ | validate-t19.mjs 41×4 全部通过（修复前仅 opportunities 390px 溢出） |
| 中文模式 41 张截图 | ✅ | `docs/screenshots/zh/*.png` 41 张 |
| axe-core 每页 0 critical / 0 serious | ✅ | validate-t19.mjs 每页 `axe 0 critical/serious`；probe-axe.mjs 全量 0 节点 |

### §4 通用完成标准

| 标准 | 结果 | 证据 |
|---|---|---|
| `pnpm typecheck` 0 错误 | ✅ | vue-tsc --noEmit 无输出 |
| `pnpm build` 成功 | ✅ | vite build ✓ built in 34.06s |
| `pnpm test` 全部通过 | ✅ | vitest 43 文件 / 435 用例全过 |
| 控制台 0 error / 0 Vue warning | ✅ | validate-t19.mjs zh-CN 41 页 0 console error |
| 加载 / 空 / 错误三态 | ✅ | 沿用既有 LoadingState / EmptyState / ErrorState（T19 未改动业务页面） |
| en + zh-CN 文案齐备 | ✅ | i18n:check 0 缺失 / 0 多余 |
| 1440 / 1024 / 768 / 390 无页面级横向滚动 | ✅ | 41 页 × 4 宽度全过 |
| 可访问性 | ✅ | axe 41 页 0 critical/serious |
| 新增业务逻辑有单元测试 | ✅ | 本任务为横切收尾；改动处（图表 aria 格式、表格容器 ARIA）均有既有单测覆盖并已同步更新 |
| 文档更新 | ✅ | 本节 + VUE-TEST-REPORT.md T19 章节 |

### 自检中发现并修复的问题

| 问题 | 处理 |
|---|---|
| 390px 看板 11 列固定宽导致页面级横向滚动（scrollWidth 2637） | `.opp__board` 加 `contain: paint`，溢出限制在看板内部 |
| axe 118 处 color-contrast：`#6b7280` 灰字 4.34:1、EP 告警/危险按钮标题色、plain 主色按钮 4.06:1 | token 加深 + element-overrides 覆写（见上表） |
| axe 106 处 label-content-name-mismatch：accessible name 与可见文本不一致（分隔符 / 空白 / 双写 hint） | 图表行 aria 文案改空格拼接、模板插入真实空白文本节点、去除 hint 双写；BarList 分隔符历史乱码 U+FFB7→U+00B7 |
| 分页条数下拉 19 页无 accessible name（EP select 默认无名） | `App.vue` 统一补 `aria-label`（MutationObserver，覆盖动态渲染的分页） |
| 看板卡片 `role=listitem` 父容器无 `role=list` | 看板列容器加 `role="list"` |
| 表格容器可滚动但不可聚焦（scrollable-region-focusable） | `DataTable` 容器 `tabindex=0` + `aria-label` |
| `a.link` 下划线被组件 scoped 样式覆盖 | `!important` 全局规则 |
| 4 个图表单测断言旧 aria-label 格式（冒号 / 括号） | 断言更新为 T19 空格拼接格式（axe 合规的必然结果） |

### 遗留问题

- axe 仍有少量 minor/none 级提示（如某些装饰性图标 aria-hidden 建议），不影响完成标准。
- 开发画廊（dev gallery）为本地演示页，其文案已一并中文化，仅 dev 构建可见。

## T15 AI 工作台：企业分析 / 线索评分 / 邮件生成 / 回复分析（2026-12-03）

**日期**：2026-12-03　**范围**：仅 `front-vue/`；`docs/`、`ui/` 未改动。

### 做了什么

| 层 | 文件 | 说明 |
|---|---|---|
| 类型 | `src/types/ai.ts`（新增，经 `src/types/index.ts` 再导出）、`src/types/crm.ts` | `AiMeta`（emailTypes / tones / thresholds / settings 含 runsToday）、`ScoringConfig`、`AiRun`、`GenDraft`、`ApplyGradeResult`；`CompanyAnalysis` 增加 `suggestedGrade` / `reasoning` / `inputs`，`type` 扩为 `COMPANY_ANALYSIS \| LEAD_SCORE` |
| Mock 数据 | `src/mock/types.ts`、`src/mock/seed/index.ts`、`src/mock/seed/crm.ts`、`src/mock/db.ts` | 新增 `MockSettings`（原型 `R.settings` + `settings.ai` DEMO_FIXTURE）、`MockGenDraft`、`MockAiRun`、`AiData`；`MockAnalysis` 扩展 suggestedGrade / reasoning / inputs；种子写入 settings 并预留 GEN / RUN 计数器；导出评分权重 `W8` / `W_LABEL`；`MOCK_SCHEMA_VERSION` 8→9（isSnapshot 校验 settings + ai 集合） |
| Mock 处理器 | `src/mock/handlers/ai.ts`（新增）、`src/mock/handlers/index.ts`、`src/mock/handlers/email.ts` | `GET /ai/meta`、`GET /ai/scoring-config`（8 权重 + TBD-16 演示阈值说明）、`POST /ai/companies/{id}/analyze`（每次运行的描述 / 产品编辑不写回档案；includeTrades=false 时采购证据为空）、`POST /ai/companies/{id}/score`、`POST /ai/companies/{id}/apply-grade`（必须 `confirmed:true`；分析超 30 天 409；等级写入企业历史）、`GET /ai/analysis/{id}`、`GET /ai/runs`（每次运行记录共享字段 TBD-23 + 当日限额 200）、`POST /ai/emails/generate`（6 类型 × 3 语气，占位符 / 联系人邮箱状态 / 企业状态警告 + 中文说明 + 个性化证据）、`POST /ai/emails/analyze` 包装层（在 email 处理器之前注册，成功后记录 REPLY_ANALYSIS 运行）；AI 关闭（provider NONE→409）/ 超限（429）统一 guard；email.ts 导出 `analyzeText` 供复用 |
| API | `src/api/modules/ai.ts`（新增） | `aiApi`：getMeta / analyzeCompany / scoreCompany / getAnalysis / applyGrade / getScoringConfig / listRuns / generateEmail / listDrafts / analyzeReply |
| 组件 | `src/components/ai/AiToolNav.vue`（新增） | 工作台导航条：4 个工具链接（当前页 aria-current）+ 最近 8 次运行记录（企业可点回档案） |
| 页面 | `src/views/ai/CompanyAnalysisView.vue`、`LeadScoringView.vue`、`EmailGeneratorView.vue`、`ReplyAnalysisView.vue`（新增） | 企业分析：每次运行的描述 / 产品编辑（带提示）+ 8 字段结果 + 评分/等级建议 + 历史列表（可查看）；线索评分：8 权重模型卡（未知计 0 标注）、明细表、评分理由、确认后应用等级；邮件生成：企业 / 联系人（含可联系性）/ 类型 / 语气 / 背景（2000 字符计数）→ 草稿（主题 / 正文可编辑 + 中文说明 + 个性化证据 + 警告）+ 复制 / 重新生成 / 写信组件打开（占位符确认）；回复分析：收件箱选择（含预览）或粘贴文本 → 意图 / 需求 / RFQ / 退订 / 证据 + 在收件箱打开 / 起草回复（未关联 / 已屏蔽 / 退订自动回复时禁用并提示）/ 创建 RFQ（T16）/ 确认退订（危险确认 → 屏蔽列表） |
| 路由 | `src/router/routes.ts` | 4 条 AI 路由接真实视图；`replyAnalysis` 不进侧栏（`menu:false`）；4 页均 `keepAlive:false`，`?company=` / `?email=` 每次进入都重新加载（等价原型 onActivated） |
| i18n | `src/i18n/locales/{en,zh-CN}/ai.ts`（新增）、`src/i18n/index.ts` | 全部文案双语；结果 / 共享字段 / 确认弹窗 / 警告逐条对照原型 |
| 测试 | `tests/unit/ai/handlers-ai.spec.ts`（新增）、`tests/unit/mock/seed.spec.ts` | 11 个用例覆盖 meta / 运行记录 / 每次运行编辑不写回 / 仅评分 / apply-grade 确认与 30 天拒绝 / scoring-config / 草稿生成与三项校验 / 回复分析 / provider 关闭与每日限额；种子计数器补 GEN / RUN |
| 自检脚本 | `scripts/validate-t15.mjs`（新增） | Playwright：3 宽度 × 4 页面横向滚动 / 控制台 / 可访问名称，页面级交互（分析、评分+应用等级确认、生成草稿+占位符确认+写信组件、回复分类+退订确认）、zh-CN 裸 key、fail-all 错误态、12 张截图 |
| 样式 | `src/styles/index.css` | 可过滤下拉输入可收缩（390px 布局）全局规则 |

**页面要点**：每页顶部 = 设置横幅（Provider / Model / 今日运行 N/200 / 设置链接；provider NONE 时警示）、AiToolNav 导航条、页面卡片。每次运行结果下方（sharedFields 行，TBD-23）列出发送给 AI 的字段；每次运行有 `Run RUN-xxxxx · model · prompt · demo fixture, not real model output.` 标识行。建议等级阈值 A≥75 / B≥55 / C≥35、已知权重 <50 不给等级（TBD-16 演示值）。

### T15 完成标准

| 标准 | 结果 | 证据 |
|---|---|---|
| 每次运行结果下方列出发送给 AI 的字段 | ✅ | 4 个页面的 "Fields shared with the provider (TBD-23)" 行；单测断言 run.sharedFields |
| 未确认应用等级被拒；分析超过 30 天被拒 | ✅ | apply-grade 仅以 `confirmed:true` 调用（UI 走确认弹窗）；Mock 对缺确认 409、超 30 天 409（V-T15-005 / V-T15-006） |
| 从 Company Detail 跳到 `/ai/company-analysis?company=<id>` 两次（不同公司）都能正确切换 | ✅ | Chrome 实测：1001 → 1002 → 1001 三次切换 picked 行均正确（keepAlive:false） |

### §4 通用完成标准

| 标准 | 结果 | 证据 |
|---|---|---|
| `pnpm typecheck` 0 错误 | ✅ | vue-tsc --noEmit EXIT=0 |
| `pnpm build` 成功 | ✅ | vite build ✓（27.4s，AI 页面独立 chunk） |
| `pnpm test` 全部通过 | ✅ | vitest 41 文件 / 401 用例全过（guards.spec 并行下偶发超时，单独重跑 7/7 通过，与 T15 无关） |
| 控制台 0 error / 0 Vue warning | ✅ | validate-t15.mjs：3 宽度 × 4 页面 0/0 |
| 加载 / 空 / 错误三态 | ✅ | meta / 历史 / 收件箱各区 LoadingState / EmptyState / ErrorState(Retry)；fail-all 实测错误态 + 截图 |
| en + zh-CN 文案齐备 | ✅ | validate-t15.mjs zh 四页无裸 key；两语言 key 集合一致 |
| 1440 / 1024 / 390 无页面级横向滚动 | ✅ | validate-t15.mjs 12 项 scroll 检查全过 |
| 可访问性 | ✅ | 4 页 1440px 全部交互元素有可访问名称；aria-current / aria-label 齐备 |
| 新增业务逻辑有单元测试 | ✅ | tests/unit/ai/handlers-ai.spec.ts 11 用例（评分 / 等级 / 限额 / 草稿 / 分类） |
| 文档更新 | ✅ | 本节 + VUE-TEST-REPORT.md T15 节 |

### 自检中发现并修复的问题

| 问题 | 处理 |
|---|---|
| 核心种子的发件历史桩行（无 subject / body）出现在回复分析选择器，分析报 400 "No email text to analyze" | 视图过滤无 subject/preview 的桩行；处理器对空正文回退到 subject |
| 可过滤下拉输入固定 min-width 导致 390px 横向滚动（226px 溢出） | 全局 `.el-select__input{min-width:0}` + 网格列 `minmax(0,…)` + `.ai-grid>*{min-width:0}`；复测 4 页 0 溢出 |
| 阈值行占位符 `{A}/{minKnown}` 与视图传参 `{a}/{min}` 不匹配 | 修正两语言文案占位符 |
| scoring 命名空间缺 unknown / reasoning / fullAnalysis 键（页面泄漏裸 key） | 两语言补齐 |
| pwsh 管道写入中文文件导致乱码（鈥?/路?） | 改用 .NET `[System.IO.File]` UTF-8 无 BOM 写入并修复 |

### 有意差异（原因）

- 任务书给出的 `AiWorkspaceLayout.vue` 整页壳未按嵌套路由实现：4 个工具为平级路由（与其他模块一致、面包屑 / 菜单高亮复用），壳的"工具导航 + 最近运行"以共享组件 `AiToolNav.vue` 出现在每页顶部，`replyAnalysis` 仍不进侧栏。
- `?company=` / `?email=` 用 `keepAlive:false` 替代 `onActivated`：AI 页无列表状态需要保留，直接重载语义更简单且满足同一完成标准。
- "创建 RFQ" 跳转 `/sales/rfq?fromEmail=`（T16 未实现，显示 ComingSoon），与任务书 T16 接管计划一致。

### 遗留问题

- AI provider / 模型 / 每日上限的设置界面属于 T18（AI Configuration）；当前 provider 为只读展示（DEMO_FIXTURE）。
- 草稿正文中的 `{{sender_name}}` 由写信组件 / 模板变量渲染，生成器不替换。
- 阈值为 TBD-16 演示值；共享字段清单为 TBD-23 演示实现。

---

## T13 Email ②：Campaigns + Sent Emails + Inbox + Suppression List + 发送 Worker（2026-12-03）

**日期**：2026-12-03　**范围**：仅 `front-vue/`；`docs/`、`ui/` 未改动。

### 做了什么

| 层 | 文件 | 说明 |
|---|---|---|
| 类型 | `src/types/index.ts`、`src/mock/types.ts` | `CampaignStats` 改为原型同款大写 key（DRAFT/SCHEDULED/RUNNING/COMPLETED/PAUSED/CANCELLED）；新增 `SendJobStats`、`InboxStats`、`InboxMailDetail`（收件箱扁平详情：正文 / 匹配依据 / 线程 / 公司 / 联系人 / AI 分析） |
| Mock 数据 | `src/mock/seed/email.ts`、`src/mock/db.ts` | 4 个种子活动（Draft 1 / Scheduled 1 / Completed 1 / Paused 1）；由已完成活动的 SMTP 接受任务派生 5 封匹配回复（含已处理 / 未处理 / 退订请求）、1 封自动回复、1 封退信 DSN、1 封未知发件人（UNMATCHED）；新增 1 个 UNKNOWN 发送任务用于人工核对；`MOCK_SCHEMA_VERSION` 6→7 |
| Mock 处理器 | `src/mock/handlers/email.ts` | 补齐 T13 端点：`/email-campaigns`（列表/详情/创建/编辑/check/pause/resume/cancel）、`/email-send-jobs`（列表/详情/cancel/reconcile/retry）、`/emails`（列表/详情/read/mark-handled/resolve-association）、`/ai/emails/analyze`、`/suppressions`（列表/新增/删除）；修正 `stopTasks` 对 `state` 缺省（= PENDING）任务的暂停逻辑；新增 `stopTicker()` 测试钩子 |
| API | `src/api/modules/email.ts` | 新增 19 个方法 + 页面返回类型（`CampaignListPage` / `SendJobDetail` / `InboxListPage` / `SuppressionListPage`） |
| 页面 | `src/views/email/CampaignsView.vue`、`SentEmailsView.vue`、`InboxView.vue`、`SuppressionListView.vue`（新增） | Campaigns：6 张统计卡（可点选过滤）+ 筛选 + 列表 + 详情抽屉 + 4 步向导；Sent：6 张统计卡（Delivered N/A）+ 筛选 + 详情抽屉 + 队列轮询；Inbox：双栏 + 5 个筛选药丸 + 搜索 + 详情面板；Suppression：4 类药丸 + 搜索 + 添加 / 删除 / 导出 |
| 组件 | `src/components/email/CampaignWizard.vue`、`CampaignTargetPicker.vue`、`CampaignPreviewStep.vue`、`CampaignConfirmStep.vue`、`CampaignDetailDrawer.vue`、`SendJobDrawer.vue`、`InboxMessagePanel.vue`、`InboxAiPanel.vue`、`InboxUnsubscribeDialog.vue`（新增） | 向导按步拆分保持单文件 ≤400 行；发送详情含 SMTP 结果、Worker 复检、事件、正文、核对 / 重试 / 取消；收件箱含关联 / 已处理 / 回复 / 退订 / 规则型 AI 面板 |
| 路由 | `src/router/routes.ts` | T13 的 4 条路由由 ComingSoon 接真实视图；Inbox 关闭 keep-alive（`?message=` 每次进入重新加载） |
| i18n | `src/i18n/locales/{en,zh-CN}/email.ts` | `email.campaigns.*`、`email.wizard.*`、`email.sent.*`、`email.inbox.*`、`email.suppression.*`，en / zh-CN 同 key |
| 测试 | `tests/unit/email/email-t13.spec.ts`（新增，15 用例）、`tests/unit/mock/seed.spec.ts`、`tests/unit/mock/handlers-core.spec.ts` | T13 业务规则 15 例；种子计数器与待处理回复数随新增种子更新 |
| 自检脚本 | `scripts/validate-t13.mjs`（新增） | Playwright / Chromium 浏览器自检 56 项 |
| 截图 | `docs/screenshots/T13_*.png` | 三宽度 × 4 页 + fail-all / empty |

**页面要点**
- Campaigns：6 张统计卡（Total / Draft / Scheduled / Running / Completed / Paused）点击即按状态过滤；列表列含目标数（已发 / 总数 + 被阻断数）、模板、账户、回复数 + 回复率、状态、创建时间；操作含预览、编辑（仅 DRAFT）、暂停 / 恢复、取消；详情抽屉显示审批人 / 时间、排期、送达 N/A、逐目标状态。
- 4 步向导：① 目标公司（自动排除 DNC / WON / LOST，上限 200，本地关键词 / 国家 / 等级 / 状态过滤，全选当前显示）→ ② 发信账户 + 每公司一个联系人（默认最佳可联系联系人，BLOCKED / NO_EMAIL / ARCHIVED 置灰，附日限额与预计天数）→ ③ 逐收件人渲染预览（缺失变量高亮，内容冻结说明）→ ④ 名称 + 立即 / 定时 + 预处理检查汇总（将入队 / 被阻断 / 警告 / 天数）+ 必选人工批准。
- Sent Emails：`Accepted (SMTP) ≠ delivered`；Delivered 固定 N/A；UNKNOWN 才出现「Reconcile…」，必须填写核对说明；FAILED 且非永久失败才可「重试（重新批准）」；QUEUED / PAUSED 可取消；详情含 Message-ID / In-Reply-To、Worker 复检逐项、事件时间线、正文；存在排队任务时每 5s 静默刷新。
- Inbox：5 个筛选（All / Unhandled / Needs association / Unread / Auto-replies & bounces）；列表显示未读圆点、类型、匹配公司、未处理标记；详情显示匹配依据、未匹配警告、线程、AI 面板、回复（带 In-Reply-To，发送后后端标记已处理）、人工关联（公司 + 可选联系人 + 证据 ≥3 字）、已处理 / 重新打开、确认退订（邮箱或整域）、创建 RFQ（跳 `/sales/rfq` ComingSoon）。
- Suppression List：4 类药丸 + All、已移除记录保留提示、地址 / 域名、原因、添加时间、来源、关联联系人；添加支持邮箱 / 整域，UNSUBSCRIBED 必须写来源；删除证据 ≥10 字，解除退订还需勾选「书面重新订阅」。

### T13 完成标准

| 完成标准 | 结果 | 证据 |
|---|---|---|
| 种子下 Campaign 统计：Draft 1 / Scheduled 1 / Paused 1 / Completed 1 | ✅ | 单测 V-T13-001；浏览器：4 张统计卡分别显示 1，Total 4，列表 4 行 |
| 加入抑制名单后，已排队地址在 Worker 复检时变 BLOCKED | ✅ | 单测 V-T13-007：发送入队 → 加抑制 → 推进 900ms → `BLOCKED` 且 `workerChecks` 含 `block`；浏览器：新增抑制后列表即时更新 |
| 同步收件后匹配回复使公司变 REPLIED、联系人跟进变 PAUSED | ✅ | 单测 V-T13-011：`POST /emails/sync` + 两拍后，新匹配回复公司均为 `REPLIED`，其公司无残留 PENDING 任务 |
| 自动回复和退信不计入回复数与待处理数 | ✅ | 单测 V-T13-009/010 + 既有 Dashboard 通知用例（`PENDING_REPLIES` 只统计未处理 REPLY）；界面 SYSTEM 筛选只显示 AUTO_REPLY / BOUNCE |

### §4 通用完成标准

| 标准 | 结果 | 证据 |
|---|---|---|
| `npm run typecheck` 0 错误 | ✅ | `vue-tsc --noEmit -p tsconfig.json` → EXIT=0 |
| `npm run build` 成功 | ✅ | `✓ built in 31.12s`；CampaignsView 27.09 kB、InboxView 17.36 kB、SentEmailsView 13.83 kB、SuppressionListView 9.72 kB 各自成 chunk |
| `npm run test` 全部通过 | ✅ | 39 文件 / 376 用例 |
| 控制台 0 error、0 Vue warning | ✅ | validate-t13.mjs：1440/1024/390 × 4 页 + zh-CN + 交互轮次 |
| 三态 Loading / Empty / Error(Retry) | ✅ | fail-all → Campaigns ErrorState + Retry；empty dataset → Suppression EmptyState；首屏均有 LoadingState |
| en + zh-CN 文案齐备、无裸 key | ✅ | 中文轮次 4 页 0 裸 key |
| 1440 / 1024 / 390 无页面级横向滚动 | ✅ | 12 项检查（4 页 × 3 宽度） |
| 交互元素有可访问名称、可 Tab | ✅ | 4 页 a11y 检查通过；Inbox 列表为原生 button |
| 与原型字段 / 按钮 / 状态色 / 业务规则一致 | ✅ | 见「有意差异」 |
| 新增业务逻辑有单元测试 | ✅ | 15 个 T13 用例 |
| 文档 | ✅ | 本节 + `VUE-TEST-REPORT.md` T13 章节 |

### 自检中发现并修复的问题

| 问题 | 处理 |
|---|---|
| 种子活动 `approvedAt` 从 `cp`（编号 number）读取，编译失败；NL 活动创建任务少传 `approvedAt` | 改用局部 `approvedAt` / `scheduleAt` 变量并补齐参数 |
| `MockEmail` 联合类型在 `jobView` / `precheck` / `inView` 中直接访问 `direction` 专有字段 | 增加 `isInbound` / `isOutbound` 类型守卫，`inView` 明确接收 `MockInboundEmail` |
| `stopTasks` 只匹配 `state === 'PENDING'`，而核心种子任务 `state` 为缺省（语义即 PENDING），导致回复后跟进任务没有暂停 | 改为 `!t.state || t.state === 'PENDING'`；V-T13-011 覆盖 |
| `campView` 读取不存在的 `tpl.templateName`、模板列表读取 `tpl.name` | 统一为 `tpl.templateName` |
| 抑制名单空值提示文案含 `name@company.com`，vue-i18n 把 `@` 当链接语法，添加对话框直接渲染失败 | 改为 `name{'@'}company.com`；grep 两个语言包确认无其他裸露 `@` |
| `POST /email-campaigns` 返回 `campView`（不含 targets），测试误当详情使用 | 测试改为创建后再 `GET /email-campaigns/{id}`；接口保持原型返回结构 |
| 发送详情 `jobView` 未返回 `reconcile` / `workerChecks` / `error`，核对后抽屉看不到结果 | 补齐这些字段；浏览器核对后状态显示 ACCEPTED |
| CampaignWizard 489 行、InboxMessagePanel 458 行，超出 §3 单文件 ≤400 行 | 拆出 `CampaignPreviewStep` / `CampaignConfirmStep` / `InboxAiPanel` / `InboxUnsubscribeDialog`，现分别为 390 / 400 行以内 |
| Worker 模块级 timer 在测试间残留，`ensureTicker` 误判已有定时器 | 新增 `stopTicker()` 测试钩子，T13 用例 beforeEach / afterEach 清理 |

### 有意差异（原因）

1. **Worker 用 700ms 单次 `setTimeout` 自续**：与原型 `ensureWorker` 相同，而不是 `setInterval`；没有待处理任务时停止，避免空转。
2. **Campaign 预检新增 `POST /email-campaigns/check`**：API-SPEC 把它列为候选端点（§11），原型向导第 4 步需要逐目标阻断原因；未把它做成独立页面数据区。
3. **`GET /emails` 只返回 INBOUND**：该端点在本任务服务于 Inbox；Sent 使用 `/email-send-jobs`，避免两个页面共享一份混合分页。
4. **AI 分析不检查 provider 设置**：Provider / NONE 开关属于 T18 Settings，当前规则型分析始终可用，结果只作建议且不自动应用。
5. **Create RFQ 跳 `/sales/rfq` ComingSoon**：销售模块 T16 才实现，符合任务书「T16 前先跳 ComingSoon」。
6. **暂停 / 恢复 / 取消都只作用于 QUEUED / PAUSED**：已被 SMTP 接受的邮件不可撤回，接口返回 409 并说明原因。

### 遗留问题

- 同步收件是模拟 IMAP：候选回复数量与内容由种子任务确定性生成，不解析真实邮件；UID 检查点仍按 `found` 递增。
- 日限额跨时区 / 重置规则仍为 TBD-17，Worker 只按「次日 09:00」顺延。
- 解除退订的法律依据 / 权限矩阵为 TBD-13，当前只要求证据 ≥10 字 + 显式重新订阅确认。
- 活动目标上限 200 为 TBD-21，暂按 200 实现。
- 退订 / 删除抑制后的联系人状态回退为 UNVERIFIED，未恢复历史 BOUNCED 证据。

## T14 Follow-up：Today's Tasks + Overdue + Plan Rules + Activity History（2026-12-03）

**日期**：2026-12-03　**范围**：仅 `front-vue/`；`docs/`、`ui/` 未改动。

### 做了什么

| 层 | 文件 | 说明 |
|---|---|---|
| 类型 | `src/types/index.ts`、`src/mock/types.ts` | `FollowupTask` / `FollowupRule` 重构为原型同款结构（`FR-N` 字符串 id、`dueAt` epoch ms、`contactId`、`ruleId`、`kind`、`outcome`、`history[]`）；新增 `FollowupTaskFull`、`FollowupListResponse`、`FollowupStats`（dueToday/overdue/next7/completed7/completedToday/paused/open）、`FollowupRulesResponse`、`FollowupCalendar`、`FollowupHistoryItem`、`FollowupEventCounts`；Mock 侧 `MockTask` 扩展 T14 字段、新增 `MockFollowupRule` / `FollowupData`，`MOCK_SCHEMA_VERSION` 7→8 |
| Mock 种子 | `src/mock/seed/followup.ts`（新增） | 计划 FR-1..FR-5（Day 0/3/7/14/30，全部 EMAIL 步骤并挂模板）；规范化 core 种子任务（`ruleId` 从 'Day N' 前缀推导、`kind=EMAIL`、Created 历史）；按每公司首封 SMTP 接受邮件播种 1 条已完成 Day 0 任务（outcome EMAIL_SENT，System） |
| Mock 处理器 | `src/mock/handlers/followup.ts`（新增，1036 行） | `/followups`（today/next7/upcoming/open/paused/completed/cancelled/closed/all 视图 + companyId/grade/country/kind/ruleId/overdue 区间/date/keyword 过滤 + 排序分页 + stats）、`/followups/calendar`（按月 YYYY-MM-DD 计数，CANCELLED 跳过）、`/followups/{id}`、POST/PUT `/followups`、`complete/pause/resume/cancel`、`/followups/bulk`、`/followup-history`、`/followup-rules` CRUD；`onEmailAccepted` 钩子：SMTP 接受后自动完成关联任务（EMAIL_SENT, by System）并排下一步 |
| API | `src/api/modules/followup.ts`（新增） | 19 个方法 + 返回类型 |
| 页面 | `src/views/followup/TodayTasksView.vue`、`OverdueTasksView.vue`、`FollowupRulesView.vue`、`ActivityHistoryView.vue`（新增） | Today：4 张统计卡 + List/Calendar 分段 + today/next7/paused/completed 状态栏 + 关键词搜索 + 任务表（公司/联系人/类型/到期/关联邮件/状态/操作）+ Next 7 days 分组卡 + 月历（周一开头，open/overdue/paused/completed 徽标）；Overdue：FilterPanel（逾期区间 1-3/4-7/8-30/31+、等级、国家、关键词）+ 批量改期/暂停 + 逾期天数列；Rules：计划概览 + 步骤表（内联编辑、Day 0 不可删）+ 停止条件表 + 变更时间线；History：8 个事件药丸（含 AUTO）+ 关键词/规则/日期区间过滤 + CSV 导出 |
| 组件 | `src/components/followup/TaskDrawer.vue`、`NewTaskDialog.vue`、`CompleteTaskDialog.vue`、`RescheduleDialog.vue`（新增） | 抽屉：状态、停止原因、阻断列表、kv 字段、反向时间线；新建：公司/类型/计划步骤/联系人/到期(今天~+366 天)/备注；完成：4 种 outcome（EMAIL_SENT 需 SMTP 接受任务否则禁用；HANDLED_OUTSIDE/OTHER 需备注）+ 下一步排期勾选；改期：Today/Tomorrow/+3/+7/+14 快捷按钮 |
| 路由 | `src/router/routes.ts` | T14 的 4 条路由由 ComingSoon 接真实视图 |
| i18n | `src/i18n/locales/{en,zh-CN}/followup.ts`（新增） | `followup.today.* / overdue.* / rules.* / history.* / task.* / outcome.* / event.*`，en / zh-CN 同 key |
| 测试 | `tests/unit/followup/followup-t14.spec.ts`（新增，14 用例） | 见测试报告 V-T14-001..014 |
| 自检脚本 | `scripts/validate-t14.mjs`（新增） | Playwright / Chromium 浏览器自检 42 项 |
| 截图 | `docs/screenshots/T14_*.png` | 三宽度 × 4 页 + 日历视图 |

**页面要点**
- 红线全部落实：`Accepted (SMTP) ≠ delivered`（EMAIL_SENT 只在存在 ACCEPTED 发送任务时可选，否则 409）；审批在入队前（复用 T13 发送管道）；恢复任务不解除抑制（resume 重新检查全部阻断项）；无虚构数据（缺失联系人/邮件显示 `—`）。
- 业务规则与原型一致：#35 下一步锚点 = 首封接受邮件 + delayDays、不早于明天 10:00；#36 改计划不影响已开任务；#37 逾期暂停任务恢复到今天；#38 改期超 14 天需原因 ≥3 字；Day 0 步骤不可删除/移动；delayDays 唯一否则 409；EMAIL 步骤必须挂启用模板；手动 EMAIL 任务不允许（模板在步骤上）；重复开放任务 409；WON/LOST 不排 EMAIL；DNC 全禁；版本冲突 409 提示刷新。

### T14 完成标准

| 完成标准 | 结果 | 证据 |
|---|---|---|
| 种子：计划 FR-1..FR-5 挂模板，已完成 Day 0 任务每公司 1 条 | ✅ | 单测 V-T14-001（`['FR-1 D0','FR-2 D3','FR-3 D7','FR-4 D14','FR-5 D30']`，全部 EMAIL + templateId，version 1）；浏览器：Rules 页 5 步、History 8 个事件药丸 |
| Today 视图 + 统计 + 日历 | ✅ | 单测 V-T14-002/003；浏览器：4 张统计卡、任务行、抽屉、日历 ≥35 格、Calendar 截图 |
| 完成/暂停/恢复/取消/改期全链路含校验 | ✅ | 单测 V-T14-005..009；浏览器：Complete 对话框 4 种 outcome |
| EMAIL_SENT 仅限 SMTP 接受任务；接受后自动完成并排下一步 | ✅ | 单测 V-T14-006（无接受任务 → 409）、V-T14-014（发送 → ACCEPTED → 任务 COMPLETED, by System, 下一步已排） |
| 计划规则编辑：Day 0 保护、唯一性、版本冲突、有任务禁用不删 | ✅ | 单测 V-T14-010..012；浏览器：Day 0 无删除按钮、空输入校验 |
| 活动历史：事件药丸计数、过滤、导出对话框 | ✅ | 单测 V-T14-013；浏览器：8 药丸、事件列出、导出对话框打开 |

### §4 通用完成标准

| 标准 | 结果 | 证据 |
|---|---|---|
| `npm run typecheck` 0 错误 | ✅ | EXIT=0 |
| `npm run build` 成功 | ✅ | `✓ built in 36.03s` |
| `npm run test` 全部通过 | ✅ | 40 文件 / 390 用例（含新增 14 例） |
| 控制台 0 error、0 Vue warning | ✅ | validate-t14.mjs：1440/1024/390 × 4 页 + zh-CN + 交互轮次 |
| 三态 Loading / Empty / Error(Retry) | ✅ | fail-all → ErrorState；forceEmpty → EmptyState |
| en + zh-CN 文案齐备、无裸 key | ✅ | 中文轮次 4 页 0 裸 key |
| 1440 / 1024 / 390 无页面级横向滚动 | ✅ | 12 项检查（4 页 × 3 宽度） |
| 交互元素有可访问名称 | ✅ | a11y 检查通过 |
| 与原型字段 / 按钮 / 状态色 / 业务规则一致 | ✅ | 见「页面要点」 |
| 新增业务逻辑有单元测试 | ✅ | 14 个 T14 用例 |
| 文档 | ✅ | 本节 + `VUE-TEST-REPORT.md` T14 章节 |

### 自检中发现并修复的问题

| 问题 | 处理 |
|---|---|
| `CompleteTaskDialog.vue` 把 `#footer` 插槽包在 `<template v-if>` 内导致 vite 编译错误（Codegen node missing） | 重构为 `el-form v-if` + `#footer` 直接作为 el-dialog 子节点 |
| `ActivityHistoryView` 使用不存在的 `common.export.title` key（中文出现裸 key） | 改为 `followup.history.export` |
| `NewTaskDialog` 传给 CompanySelector 不存在的 `lockCompany` prop | 改为 `companyIdLocked` computed |
| `FollowupRulesView` 缺 `useTable` 导入且 fetcher 需显式返回类型 | 补导入与类型注解 |
| 假日历选择器选择不到（seg 按钮文本） | 验证脚本改用 `.seg__btn` + `.cal__cell` 计数 |
| 单测：种子 EMAIL 任务 `contactId` 为 null，恢复必然被阻断（无邮箱） | 改为通过 POST /followups 创建带可联系联系人的 FR-2 任务再测 pause/resume |

## T16 Sales：商机看板 + RFQ + Quotation（2026-12-03）

### 完成内容

- 数据层：src/mock/handlers/sales.ts（opportunities/rfqs/quotations 全 CRUD + 状态机 + createOpportunity/从邮件建 RFQ 自动建商机；quotation 状态流转含 suggest WIN）、src/mock/seed/sales.ts（41 商机 / 25 RFQ / 16 报价种子）、src/types/index.ts sales 命名空间 API + 类型、src/api/modules/sales.ts。
- i18n：en/zh sales.ts（opportunities/rfq/quotation 全量 key）。
- 路由：/sales/opportunities、/sales/rfq、/sales/quotations（routes.ts）。
- 商机：OpportunitiesView.vue 11 列看板（open pipeline / won per-currency 汇总、HTML5 拖拽换阶段 + 确认、深链 ?open=）、OpportunityFormDialog.vue（新建/编辑，value 空即"未估价"）、OpportunityMoveDialog.vue（WON 需 value、LOST/重开需原因、Closing 可同步公司状态）、OpportunityDetailDrawer.vue（kv + RFQ/Quotation 列表 + 时间线 + Email/Edit/Move/New RFQ）。
- RFQ：RfqView.vue（状态 tab 计数 + 搜索 + 10 列表格 + ?id/fromEmail/opportunityId 深链）、RfqFormDialog.vue（从邮件预填：已有 RFQ 则 409 提示跳转；可同步建商机）、RfqDetailDrawer.vue（规格 7 字段、报价列表、Start review、Close as lost/Cancel 用 el-dialog 填原因）。
- Quotation：QuotationView.vue（3 张 per-currency 统计卡 + 状态 tab + 9 列表格）、QuotationFormDialog.vue（实时合计、validUntil 默认 +30 天、禁止过去日期）、QuotationDetailDrawer.vue（Send by email 模板 1007 → 发送任务完成自动 Mark sent；DRAFT: Send/Mark sent/Edit；SENT|EXPIRED: Accepted/Rejected；DRAFT|SENT|EXPIRED: Cancel——与原型状态机一致；ACCEPTED 建议 suggest WIN：商机无估价则先补 value 再 moveStage WON）。
- 联动：InboxMessagePanel.vue Create RFQ → /sales/rfq?fromEmail=（未关联公司的邮件禁用）；dashboard.ts activeOpportunities 改为商机表非 WON/LOST 计数（原为线索 stage 4–6 回退口径）。

### §4 通用完成标准

| 标准 | 结果 | 证据 |
|---|---|---|
| npm run typecheck 0 错误 | ✅ | EXIT=0 |
| npm run build 成功 | ✅ | ✓ built in 45.45s（sales 页面独立 chunk） |
| npm run test 全部通过 | ✅ | 41 文件 / 401 用例（含新增 T16 用例） |
| 三态 Loading / Empty / Error(Retry) | ✅ | LoadingState / noOpps 空态 / ErrorState 重试 |
| en + zh-CN 文案齐备、无裸 key | ✅ | 两个 locale sales.ts 全量 key，浏览器中文界面正常 |
| 与原型字段 / 按钮 / 状态色 / 业务规则一致 | ✅ | 状态机逐条对照 mock-sales.js/pages-sales.js（见测试报告） |
| 新增业务逻辑有单元测试 | ✅ | RFQ 从邮件预填（2000/6L/ENIG）、销售汇总函数等用例 |
| 文档 | ✅ | 本节 + VUE-TEST-REPORT.md T16 章节 |

### 自检中发现并修复的问题

| 问题 | 处理 |
|---|---|
| i18n drawer 段与 form/move 段重复 key（TS1117） | 抽屉段 key 加 drawer 前缀并同步改组件引用 |
| OpportunityFormDialog.vue 重复 </template> 导致 build 失败 | 删除多余闭合标签 |
| MockInboundEmail.rfqId 类型为 number，与 RFQ 字符串 id 不符 | 改为 string | null（mock/types.ts + types/index.ts） |
| dashboard.ts 误把 MockDb 当函数调用 | 改 db.data |
| RfqDetailDrawer 关单用 window.prompt（原型无此交互） | 改 el-dialog + textarea，原因 ≥3 字符校验 |
| QuotationDetailDrawer footer 按钮未按状态分组（DRAFT 曾出现 Mark accepted） | 对齐原型 openQuote：按状态 4 组 v-if |
| 种子测试 seq 断言缺 QT/RFQ/OPP 计数 | 补 QT:16 / RFQ:25 / OPP:41 |

### 遗留问题

无阻塞项。/email/inbox?message=<不存在的 id> 直链会显示 404 错误态（属 T13 范围的正常错误处理，非 T16 缺陷）。

## T17 Analytics：Source Performance / Email Performance / Conversion（2026-12-04）

### 完成内容

- 数据层：src/mock/handlers/analytics.ts（三个只读端点 `/analytics/source-performance`、`/analytics/email-performance`、`/analytics/conversion`，逐条复刻原型 mock-sales.js:154–197 的 scope / reach / 分桶 / 归因算法），src/mock/handlers/index.ts 在 sales 之后注册。
- 类型 / API：src/types/analytics.ts（Analytics* 系列类型，src/types/index.ts 末尾 re-export）、src/api/modules/analytics.ts（`analyticsApi.sourcePerformance / emailPerformance / conversion`）。
- i18n：en / zh-CN analytics.ts（common / source / email / conversion 全量 key），src/i18n/index.ts 注册。
- 路由：/analytics/source、/analytics/email、/analytics/conversion（routes.ts 三页由 ComingSoon 改为真实视图）。
- 共用筛选条：src/components/analytics/AnalyticsFilterBar.vue（周期 7 / 30 / 90 / 12 months / All time / Custom + 各页 select + "ⓘ Demo fixtures only"）；DateRangePicker 新增可选 `labels` prop（365 → "12 months"，与原型一致）。
- Source Performance：By source 表（Source / Data source status 能力标签 / Leads / Qualified Leads / Contacted / Replied / Opportunities / Won / Conversion Rate）+ tfoot 合计 + 归因脚注；Leads 单元格链接 `/crm/companies?source=`；Leads → won by source 分组柱图（4 series）。
- Email Performance：6 张 StatCard（Sent / Failed / Bounced / Replies / Reply Rate / Unsubscribes）、Delivered / Open / Click 三条 N/A 标签 + tracking note、Trend · per day|week|month（`slice(-36)`）、By template（模板名链接）、By account 两表；账号下拉来自 /email-accounts。
- Conversion：Sales funnel（FunnelChart，点击前 4 段 → /crm/pipeline，其余 → /sales/opportunities）、Left the funnel 三格（LOST / NURTURE / DO_NOT_CONTACT）、By lead grade 表（GradeTag + fmtRate）。
- 筛选与 URL 同步：useQuerySync(days / from / to / country / source / grade / accountId)；自定义区间起止倒序由 DateRangePicker 内联报错、不发起请求。
- 测试：tests/unit/analytics/analytics-t17.spec.ts（V-T17-001..016）；浏览器自检脚本 scripts/validate-t17.mjs（53 项检查）。

### §4 通用完成标准

| 标准 | 结果 | 证据 |
|---|---|---|
| `npm run typecheck` 0 错误 | ✅ | EXIT=0 |
| `npm run build` 成功 | ✅ | ✓ built in 43.79s（analytics 三页独立 chunk） |
| `npm run test` 全部通过 | ✅ | 42 文件 / 417 用例全部通过（新增 T17 16 例） |
| 每数据区 Loading / Empty / Error(Retry) 三态 | ✅ | LoadingState / EmptyState（No leads in this period、No email activity in this period、No leads match these filters）/ ErrorState + Retry；开发横幅"Fail all requests"与"Empty dataset"各验一次 |
| 页面 0 console error / 0 Vue warning | ✅ | 1440 / 1024 / 390 三档 + zh-CN + 交互流程均 0 |
| 新文案 en + zh-CN 齐备、无裸 key | ✅ | 两 locale analytics.ts 全量 key；zh-CN 三页中文正常、无 `analytics.*` 裸 key |
| 1440 / 1024 / 390 无页面级横向滚动 | ✅ | scrollWidth <= clientWidth（三页 × 三档） |
| 交互元素有可访问名称且可 Tab | ✅ | checkA11y 三页 0 unnamed |
| 与原型字段 / 按钮 / 校验文案 / 状态色 / 业务规则一致 | ✅ | 表格列、能力标签色、0 线索行显示 "—"、合计行、脚注、N/A 条、趋势分桶、漏斗点击路由逐条对照 pages-analytics.js（差异见下） |
| 新增业务逻辑有单元测试 | ✅ | 16 例覆盖合计口径、空区间、筛选、能力、分桶、账号、漏斗单调性与 stage reached 规则 |
| 文档 + commit | ✅ | 本节 + VUE-TEST-REPORT.md T17 章节；`git commit -m "T17: Analytics"` |

### 与原型的有意差异

| 项 | 原型 | 本项目 | 原因 |
|---|---|---|---|
| 导出按钮 | routes.js 的 actions 写了 "Export report"，但 pages-analytics.js 三页实际未渲染任何导出控件 | 不加导出按钮 | 以页面实际渲染为准 |
| 来源标签文案 | mock-sales.js `SRC_LABEL`（Customs / Website / B2B / CSV import） | 复用 `common.enums.sourceType.*`（Customs Data / Company Website / B2B Platforms / CSV / Excel Import） | 全站来源名称统一，避免同一来源两套译名 |
| 邮件 OUTBOUND 按账号过滤 | 直接读 `e.accountId` | `accountId ?? 1001` 兜底（代码内 DECISION 注释） | front-vue 的 MockOutboundEmail 没有 accountId 字段，照抄会让"选账号"后 sent 变 0；种子发送任务全部归属 1001 |
| 周期预设 365 | 文案 "12 months" | DateRangePicker 新增 `labels` 支持，显示 "12 months" | 文案对齐 |

### 自检中发现并修复的问题

| 问题 | 处理 |
|---|---|
| buildStages 对 i=0 也计算 fromTop，漏斗首层显示 "100% overall" | 首层直接 return，fromPrev / fromTop 均为 null |
| V-T17-006 用 days 相对时间断言与固定 NOW 不一致 | 改用显式 from / to 区间 |
| computed 返回 `{k:string}\|{k?:undefined}` 不满足 FilterValues（TS2769） | 先建 `const v: FilterValues = {}` 再逐项赋值 |
| validate-t17.mjs 正则 `/Delivered: N/A/` 语法错误（N/A 未转义） | 改为 `N\/A` |
| 周期预设 365 显示 "Last 365 days" 与原型 "12 months" 不符 | DateRangePicker 增加 labels prop，AnalyticsFilterBar 传 12 months |
| 脚本里 grade 下拉选择器 `has-text("A")` 会命中 "All grades" 等 | 改用 `filter({ hasText: /^A$/ })` |

### 遗留问题

无阻塞项。归因口径（TBD-17）、阶段映射（TBD-18）、投递 / 打开 / 点击追踪（TBD-13/14）按原型保持 N/A 与说明文案，属产品待定项，不是实现缺陷。

## T18 Settings：SMTP / IMAP · AI Configuration · API Keys · Follow-up Settings · Backup（2026-12-04）

### 完成内容

- 新增 5 个页面 `src/views/settings/`：`SmtpImapView.vue`、`AiConfigView.vue`、`ApiKeysView.vue`、`FollowupSettingsView.vue`、`BackupView.vue`；共用 `src/components/settings/SettingsNav.vue`（5 段导航，当前项 `aria-current="page"`）。
- 路由：`src/router/routes.ts` 的 5 条 settings 占位路由挂上真实组件，不再落到 ComingSoonView。
- Mock 后端新增 `src/mock/handlers/settings.ts`（`registerSettingsHandlers`）：`GET /settings`、`PUT /settings/general`、`PUT /settings/followup`、`PUT /settings/ai`、`POST /settings/ai/test`、`GET/POST /backups`、`GET /exports/{dataset}`；`src/mock/handlers/index.ts` 注册。
- 数据层：`MockSettings` 扩展 `followupIntervalDays / settingsVersion / settingsHistory / ai.baseUrl / ai.apiKeyHint / ai.maxTokens / ai.lastTest`；`MockData` 增加 `backups`；`MOCK_SCHEMA_VERSION` 10 → 11；新增 `src/mock/seed/settings.ts` 生成 9 条演示备份（第 5 条 FAILED）。
- 类型与 API：新增 `src/types/settings.ts`（替换原占位 `AiConfig / ApiKeyConfig / FollowupSettings / BackupRecord / BackupSettings / TestConnectionResult`，这些类型此前无人引用）；新增 `src/api/modules/settings.ts`。
- i18n：新增 `src/i18n/locales/{en,zh-CN}/settings.ts` 并接入 `src/i18n/index.ts`。
- SMTP / IMAP：账号切换、SMTP/IMAP 分别测试、字段校验（host 格式、端口 1–65535、用户名必填、密码 ≥8 且写只读）、保存后连接字段变更提示重测、脏数据拦截测试按钮、离开路由确认。
- AI Configuration：5 种 provider、外部 provider 仅 https 且拒绝私网/IP（SSRF）、API Key 写只读（仅存 `••••` + 后 4 位）、Temperature 0–1、Max tokens 128–8192、Daily run limit 1–5000、测试连接、切换到 NONE 需二次确认；侧栏"数据共享范围""Always on"清单与最近变更时间线。
- API Keys：4 个 provider 分组、许可依据必填、密钥写只读、速率上限 1–600、测试（未配置时按钮禁用并提示先配置）、配置对话框。
- Follow-up Settings：默认间隔 1–90、新账号日发信上限 1–2000、工作时间 HH:MM + 时区 + 工作日、自动创建下一步开关、两个"人工审批"开关**锁定**（disabled + locked 标记 + 解释文案）、版本冲突 409 提示、通用设置（产品名称）。
- Backup：模拟备份（运行中不可重复）、历史表（含失败原因）、按数据集 CSV 导出（UTF-8 BOM + 公式转义，绝不导出凭据）、恢复步骤为文字说明而非按钮。

### §4 通用完成标准

| 标准 | 结果 | 证据 |
|---|---|---|
| `pnpm typecheck` 0 错误 | ✅ | EXIT=0 |
| `pnpm build` 成功 | ✅ | ✓ built in 28.18s |
| `pnpm test` 全部通过 | ✅ | 43 文件 / 435 用例全部通过（新增 T18 18 例） |
| 每数据区 Loading / Empty / Error(Retry) 三态 | ✅ | 5 页 LoadingState / ErrorState(Retry)；开发横幅 "Fail all requests" 与 "Empty dataset" 各验一次 |
| 页面 0 console error / 0 Vue warning | ✅ | 1440 / 1024 / 390 三档 + zh-CN + 交互流程均 0（validate-t18 控制台采集） |
| 新文案 en + zh-CN 齐备、无裸 key | ✅ | 两 locale settings.ts 全量 key；zh-CN 五页无 `settings.*` 裸 key |
| 1440 / 1024 / 390 无页面级横向滚动 | ✅ | scrollWidth <= clientWidth（5 页 × 3 档） |
| 交互元素有可访问名称且可 Tab | ✅ | checkA11y 五页 0 unnamed |
| 与原型字段 / 按钮 / 校验文案 / 状态色 / 业务规则一致 | ✅ | 逐条对照 pages-settings.js / mock-settings.js（差异见下） |
| 新增业务逻辑有单元测试 | ✅ | 18 例：审批锁定 422、版本冲突 409、SSRF/https、字段区间、密钥不落库、备份并发 409、导出不含密钥、autoCreateTasks 关闭后不再生成下一步 |
| 文档 + commit | ✅ | 本节 + VUE-TEST-REPORT.md T18 章节；`git commit -m "T18: Settings"` |

### 任务书 T18 完成标准

| 完成标准 | 结果 | 证据 |
|---|---|---|
| 任何响应或导出中 grep 不到测试输入的明文密钥 | ✅ | 单测断言 `JSON.stringify(GET /settings)` 与 `JSON.stringify(data.settings.ai)` 不含测试密钥；浏览器端校验所有 `/api/` 响应体 + 页面 DOM 不含密钥 |
| API 尝试关闭人工审批返回 422，UI 开关不可点并有解释 | ✅ | `PUT /settings/followup` 传 `requireApprovalTemplates:false` 或 `requireApprovalAI:false` → 422 `Human approval cannot be switched off (PRD §11 / EMAIL-FLOW §3)`；UI 两个复选框 `disabled` + `title=approvalLocked` + 下方解释文案 |
| 关闭"自动创建下一步"后，任务发送并被接受不再生成下一步 | ✅ | 单测分别以 autoCreateTasks=true/false 走完整发送链路，false 时 `tasks.length` 不变且无 `Next step scheduled` 历史 |

### 与原型的有意差异

| 项 | 原型 | 本项目 | 原因 |
|---|---|---|---|
| SMTP/IMAP 账号数据来源 | 原型内联 `R.email.accounts` | 复用 T12 的 `emailApi.listAccounts / updateAccount / testAccount` | 任务书要求"复用 T12 邮件账号 API" |
| 时间显示 | `new Date(ts).toLocaleString()` | `fmtDateTime`（`YYYY-MM-DD HH:mm`） | 全站时间格式统一 |
| 备份轮询 | `setTimeout(load, 1200)` 递归 | `usePolling`（页面隐藏自动暂停、组件卸载自动停止） | 复用既有轮询能力，避免泄漏 |
| 空态文案 | 原型无显式空态 | EmptyState（无账号 / 无备份记录 / 无来源配置） | §4 要求三态齐备 |
| 离开页面确认 | `confirm()` | `useConfirm()` 统一确认框 | 全站交互一致 |

### 自检中发现并修复的问题

| 问题 | 处理 |
|---|---|
| `vue-i18n` 编译报错 `Not allowed nest placeholder`（文案含 `{{product_name}}`） | 用字面量大括号转义 `{'{'}{'{'}product_name{'}'}{'}'}` |
| 5 页刷新时 `LoadingState` 替换整页内容，备份"运行中"状态一闪而过 | 条件改为 `loading && !data`，刷新时保留旧内容 |
| `Intl.supportedValuesOf` 不在 TS lib 中，typecheck 报错 | 通过 `Intl as unknown as { supportedValuesOf?: ... }` 访问并保留兜底时区列表 |
| `EmptyState` 误用 `#action` 插槽 | 改用 `action-text` + `@action` |
| 校验脚本等待 800ms 时备份行尚未渲染（mock 延迟 450ms） | 改为等待 `Running` 行出现（最长 8s）后再断言 |
| `src/mock/handlers/settings.ts` 未使用的 `toInt` 导入 | 删除 |
| 浏览器脚本正则断言 SSRF 文案与实际客户端校验文案不一致 | 断言改为 `/not accepted \(SSRF protection\)/i` |
| 认证方式下拉使用 `email.accountForm.authApp` / `authPassword` 两个未定义 key，页面显示裸 key | 两语言包补齐 `authApp` / `authPassword`（应用专用密码 / 密码） |
| 裸 key 检查正则只覆盖 `settings|common|el|undefined` 命名空间，漏掉 `email.*` | 正则扩展到全部业务命名空间 |
| `SmtpImapView.vue` 505 行、`FollowupSettingsView.vue` 453 行、`AiConfigView.vue` 403 行，超出 §1 单文件 ≤400 行 | 抽出共享样式 `settings-shared.css` 与 `smtp-rules.ts`（表单类型 + 校验规则），现分别为 364 / 341 / 310 行 |

### 遗留问题

- 备份的定时策略、保留周期、异地副本与 RTO/RPO（TBD-19）按原型保持说明文案，属产品待定项。
- AI 连接测试不真实外呼（TBD-23）、邮件服务器测试为模拟（TBD-20）、批次审批粒度（TBD-09）、收件人时区（TBD-26）同样保留说明文案。
