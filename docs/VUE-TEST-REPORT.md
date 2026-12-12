
## J24 全量回归（2026-12-12）：真实 API + Mock 双环境

对应 Java 侧 J24（API-20.04）。测试报告正文的 Java 矩阵在 `backend-java/api-integration/JAVA-TEST-REPORT.md` 的 J24 段，本段只记 Vue 侧观测与夹具变更。

### 1. 命令与结果

| 命令 | 环境 | 结果 |
|---|---|---|
| `npm.cmd run test` | Mock（Vitest） | ✅ 43 文件 / **457 用例**，exit 0（84.9s） |
| `npm.cmd run typecheck` | — | ✅ exit 0 |
| `npm.cmd run build`（`VITE_USE_MOCK=false`） | 生产构建 | ✅ `✓ built in 34.86s` |
| `npm.cmd run check:no-mock` | 生产产物 | ✅ 223 文件，无 mock/演示数据 |
| `npm.cmd run check:bundle` | 生产产物 | ✅ echarts 仅 line/bar/pie |
| `npm.cmd run i18n:check` | — | ✅ 0 缺失 / 0 多余 / 0 裸英文（150 模板 × 12 模块） |
| `npm.cmd run test:e2e` | Mock + 真 Chrome 159 | ⚠️→✅ 首跑 **35/38**；3 例断言过期（见 §3），修正后定向 3/3、全量 **38/38 通过**（18.5m，exit 0） |
| `npx playwright test -c playwright.real.config.ts --project=chrome` | 真实 Java API + PostgreSQL + 同源 HTTPS | ✅ **9/9 通过**（2.0m） |

### 2. 真实入口新增用例（`tests/e2e-real/j24-regression.spec.ts`）

| 用例 | 断言要点 | 结果 |
|---|---|---|
| 页面巡检 | 14 个代表页：主区可见、**每页主接口响应带 `X-Request-Id`**、无 Mock 横幅、无未预期控制台错误、无 `[Vue warn]` | ✅ 41.3s |
| 四档宽度 + axe | 1440/1024/768/390 无页面级横向滚动；6 页 axe critical+serious = 0 | ✅ |
| 失败态 | 注入 500 封套 → `Couldn't load data [500]` + `No cached or sample numbers` + Retry；解除后 Retry 取回真实行 | ✅ |
| 鉴权与深链 | 未登录 `/crm/contacts` → `/login?redirect=…` → 登录回原页 | ✅ |
| 双语 + 键盘 | `lang="zh-CN"`、出现中文且无 `menu.page.*`/`common.state.*` 裸 key；Tab 焦点有名称 | ✅ |
| 真实库对账 | 列表 `total` 与 `dashboard.totalCompanies` 均等于 psql `COUNT(*)`（`archived_at IS NULL`） | ✅ |

已知范围缺口：**已清零**。Inbox 页依赖的 `GET /api/v1/emails`、`POST /api/v1/emails/sync` 与 `email-sync-tasks` 在 Java 侧 J14 已交付（2026-12-12），`/email/inbox` 自本轮起纳入真实后端巡检（零控制台错误 + request-id + axe + 四档宽度），`KNOWN_UNWIRED` 豁免表已置空。

### 3. 本轮夹具变更

1. **状态断言跟随 SMTP 文案**：J18 起 Sent 列表把 `ACCEPTED` 展示为 `Accepted (SMTP)`，`flows.spec.ts`（F3、F7）与 `persistence.spec.ts`（sent email survives refresh）仍断言字面量 `ACCEPTED`，导致 Mock 全量自 J18 起 3/38 恒红。改为 `/Accepted \(SMTP\)/` 后定向复跑 3/3 通过（33.0s / 26.7s / 21.9s），随后全量复跑 **38/38 通过**（18.5m，exit 0）。
2. **真实入口支持自签证书**：`playwright.real.config.ts` 的 `use` 增加 `ignoreHTTPSErrors: true`（`launchOptions` 的 `--ignore-certificate-errors` 不覆盖 `APIRequestContext`）；`j20-trade.spec.ts` 的 `Origin` 改为 `process.env.REAL_ORIGIN || 'https://127.0.0.1:5199'`。
3. **真实 E2E 连接参数不再写死**：`restart-persistence.spec.ts`、`contract-sql-check.spec.ts` 的库地址改为 `E2E_DB_*` 环境变量，默认值对齐 J24 联调库（`127.0.0.1:55432/pcb_j24_e2e`），否则这套用例只能跑在旧的 `5433/pcb_e2e`。

## T20 复核测试报告（2026-12-07）：全量回归 + Chrome 自检

### 1. 执行命令

| 命令 | 结果 |
|---|---|
| `npx playwright test`（自动起 5197 端口 dev server + `VITE_USE_MOCK=true`，真 Chrome） | ✅ **35/35 全绿，14.9m，exit 0** |
| `npx playwright test tests/e2e/flows.spec.ts` ×2（稳定性复跑） | ✅ 10/10（4.6m）、10/10（4.5m）；加上全量运行内的 1 次，连续 3 次无偶发 |
| `npm run typecheck` | ✅ EXIT=0，无输出 |
| `npm run test`（vitest） | ✅ 43 文件 / 435 用例全过（113s） |
| `npm run build` | ✅ `✓ built in 45.44s` |
| `npm run check:no-mock` | ✅ 223 文件扫描，无 mock 代码或演示数据 |
| `npm run check:bundle` | ✅ echarts chunk 仅注册 series：line / bar / pie |
| `npm run i18n:check` | ✅ 0 缺失 / 0 多余 / 0 裸英文（150 个 `.vue` × 每语言 12 模块） |

### 2. 十条主流程（`flows.spec.ts`）

| # | 主流程 | 结果 | 用时 |
|---|---|---|---|
| F1 | 登录 → Dashboard 指标卡 → 带筛选跳转 | ✅ | 21.4s |
| F2 | Global Search → 任务完成 → 导入 → 去重审核 → 合并 | ✅ | 24.0s |
| F3 | 新建公司 → 加联系人 → 写信批准 → Sent ACCEPTED → 公司 CONTACTED | ✅ | 31.9s |
| F4 | Inbox 同步 → 回复匹配 → 跟进暂停 → 标记已处理 → 恢复 | ✅ | 27.0s |
| F5 | 确认退订 → 抑制名单 → 再写信被拦截 | ✅ | 28.0s |
| F6 | Campaign 向导 → 暂停 → 恢复 → 完成 | ✅ | 24.8s |
| F7 | 跟进任务发信 → SMTP 接受 → 自动完成 → 生成下一步 | ✅ | 28.8s |
| F8 | AI 评分 → 确认应用等级 → 公司历史 | ✅ | 28.0s |
| F9 | 询价邮件 → RFQ 预填 → 报价 → 发送 → 接受 → 商机赢单 | ✅ | 40.5s |
| F10 | 设置关闭 AI → AI 页提示 → 恢复 | ✅ | 21.2s |

### 3. 冒烟 / 状态 / XSS / 持久化

| 套件 | 结果 |
|---|---|
| `routes-smoke.spec.ts`（41 路由 × 1440/1024/768/390） | ✅ 4 用例全过（5.7m）：主区非空、0 页面级横向溢出、0 控制台错误与 Vue warning |
| `states.spec.ts`（空数据 / 全部失败 / Retry 恢复 / 关键页空态） | ✅ 4 用例全过 |
| `xss.spec.ts`（6 payload × 公司搜索 / 全局搜索 + 公司联系人名 + 报价备注） | ✅ 14 用例全过，0 执行 0 dialog |
| `persistence.spec.ts` | ✅ 3 用例全过：公司刷新保留、已发邮件刷新仍 ACCEPTED、Dashboard↔Companies / Inbox / Follow-up / Analytics / Opportunities 五组数字一致 |

### 4. 本轮新增 / 修正的用例

| 编号 | 用例 | 结果 |
|---|---|---|
| V-T20-201 | F3：发送后等 composer 关闭再导航，Sent 行在 30s 内变 ACCEPTED（防「POST 被导航打断」） | ✅ |
| V-T20-202 | F6：时钟跳到排期后 reload，活动行显示 Completed（列表无轮询，靠持久化状态判定） | ✅ |
| V-T20-203 | F7：`Plan step` 下拉按 `.el-select` 容器点击后可选 Day 0，任务保存成功 | ✅ |
| V-T20-204 | F7：发信 → Sent ACCEPTED → 公司 Follow-up 页 Day 0 完成、Day 3 已排 | ✅ |
| V-T20-205 | persistence：StatCard 按标签前缀定位（`.stat__label` 含 sr-only hint） | ✅ |
| V-T20-206 | persistence：刷新后表格用自动重试断言（不再读 `Loading…`） | ✅ |
| V-T20-207 | routes-smoke：新增 `/crm/companies/1042` 详情页与 768 宽度档 | ✅ |
| V-T20-208 | 全站控制台：不再豁免 `net::ERR` / favicon / `[Vue warn]`，0 error 且 0 Vue warning | ✅ |

### 5. 本轮修复的缺陷

| 缺陷 | 影响 | 修复 |
|---|---|---|
| Campaign 向导保存成功后仍弹「Close the wizard?」 | 挡住列表操作，用户以为没保存成功 | `savedAndClosed` 标记，成功保存后跳过脏表单守卫 |
| 刷新后 QUEUED 作业永不推进 | 演示数据卡在 Queued，Sent Emails 永远不到 ACCEPTED | 注册时按原型条件恢复发信 worker |
| Dashboard / 待办页 `ErrorState`、`EmptyState` 传 `on-retry` / `on-action` prop | 错误态 Retry 按钮点了没反应（真实缺陷） | 改为 `@retry` / `@action` 事件 |
| 新建/改期跟进任务用 `toISOString()` 传到期日 | 时区偏移导致落到前一天或当天错位 | 改传 `YYYY-MM-DD`，由 mock `parseDue` 统一到 10:00 |
| 详情页跟进列表未带 `view=all` | 只返回今日/逾期，历史步骤缺失 | 请求带 `view=all` |

### 6. 结论

T20 完成标准本轮全部满足：10 条主流程连续 3 次全绿；全路由冒烟 41×4 档、空数据/全部失败、XSS、持久化与跨页一致性全过；生产构建不含 mock；`ui/TEST-REPORT.md` T-01~T-120 对照结论不变。遗留项见 `VUE-PROGRESS.md` 的「遗留问题（本轮）」。

## T20 E2E 测试：10 条主流程 + 全路由冒烟 + 状态 + XSS + 持久化 — 最终测试报告（2026-12-04）

### 1. 执行命令

| 命令 | 结果 |
|---|---|
| `npm run test:e2e`（= `playwright test`，自动起 dev server + mock 模式，每 worker 前重置演示数据） | ✅ 34 用例 / 3 次全量运行全绿（每次约 11 分钟）；flows 子集 3 次亦全绿。**2026-12-05 独立复跑**：全量套件 34/34 全绿（10.0m，exit 0）；flows 子集连续 3 次 10/10（3.6–3.7m，无偶发） |
| `npx vue-tsc --noEmit -p tsconfig.json` | ✅ 0 错误（2026-12-05 复跑 EXIT=0） |
| `npx vitest run` | ✅ 43 文件 / 435 用例（T20 期间修 3 处应用缺陷后全过；2026-12-05 复跑同样全过） |
| `npm run build`（生产构建） | ✅ `✓ built in 1m 20s`；2026-12-05 复跑 `✓ built in 26.60s`，`VITE_USE_MOCK=false` 复跑 `✓ built in 31.93s` |
| `npm run check:no-mock` | ✅ 生产产物无演示数据（2026-12-05：223 文件扫描 OK） |
| `npm run check:bundle` | ✅ echarts chunk 仅含注册 series（line/bar/pie），无未注册图表类型 |
| `npm run i18n:check` | ✅ 0 缺失 / 0 多余 / 0 裸英文（150 个 .vue × 每语言 12 个 locale 模块） |

### 2. 十条主流程（`tests/e2e/flows.spec.ts`，F1–F10）

| # | 主流程 | 结果 | 关键断言 |
|---|---|---|---|
| F1 | 登录 → Dashboard 指标卡点击跳转带筛选 | ✅ | Total Companies 卡 → `/crm/companies`；Germany 条形行 → `?country=Germany` |
| F2 | Global Search → 任务完成 → 导入 → 去重审核 → 合并 | ✅ | 搜索 COMPLETED → 导入摘要（created/linked/review/skip/fail）→ DR 案例 Merge → Review merge → Confirm merge → Resolved |
| F3 | 新建公司 → 加联系人 → 写信批准 → Sent ACCEPTED → 公司 CONTACTED | ✅ | 公司创建（source 必填）→ 联系人（Email/Source 必填）→ composer 批准 → ACCEPTED → 详情状态 Contacted |
| F4 | Inbox 同步 → 回复匹配 → 跟进暂停 → 标记已处理 → 恢复 | ✅ | Sync 后 matched REPLY → Mark handled（备注）→ Paused seg 暂停 → Resume |
| F5 | 确认退订 → 抑制名单 → 再写信被拦截 | ✅ | Confirm unsubscribe → suppression 含该地址 → composer 收件人 disabled + 原因可见 |
| F6 | Campaign 向导 → 暂停 → 恢复 → 完成 | ✅ | 向导 4 步（目标/账户/预览/批准）→ Save draft → Approve & start → RUNNING → pause/resume → Completed |
| F7 | 跟进任务完成 → 下一步生成 | ✅ | Done → CompleteTaskDialog（OTHER + 说明）→ toast completed → 行数减少 → History 出现 Completed 事件 |
| F8 | AI 评分 → 确认应用等级 → 公司历史 | ✅ | 评分 → Apply grade → 确认 → toast 含等级 → Activity Timeline "Grade applied from Lead Scoring" |
| F9 | 询价邮件 → RFQ 预填 → 报价 → 发送 → 接受 → 商机赢单 | ✅ | matched 邮件 → Create RFQ（预填）→ Create quotation → Send by email（预检全过）→ Mark accepted → WON/Accepted |
| F10 | 设置关闭 AI → AI 页提示 → 恢复 | ✅ | provider → NONE → Save → 确认 → `/ai/lead-scoring` 显示 "AI is not configured" + 设置链接 → 恢复 DEMO_FIXTURE |

### 3. 冒烟 / 状态 / XSS / 持久化

| 套件 | 结果 |
|---|---|
| `routes-smoke.spec.ts`（40 路由 × 1440/1024/390） | ✅ 120 页：main 非空、0 页面级横向溢出、0 控制台错误/警告 |
| `states.spec.ts`（空数据 + 全部失败） | ✅ 空数据遍历关键页全空态；fail-all 遍历 40 页错误态 + Retry；恢复后 Dashboard 重新加载成功 |
| `xss.spec.ts`（6 payload × 公司/全局搜索 + 公司/联系人名 + 报价备注） | ✅ 全部以转义文本渲染、0 执行、0 dialog、0 console 噪音 |
| `persistence.spec.ts` | ✅ 新建公司+联系人刷新保留；发信刷新后 Sent Emails 仍 ACCEPTED；Dashboard 与 Companies 页公司总数一致（运行时断言两页相等） |

### 4. 与原型 TEST-REPORT（T-01 ~ T-120）逐条对照

| 原型用例 | Vue 版结论 | 证据 |
|---|---|---|
| T-01 7 个脚本加载无运行时错误 | ✅ | 43 个单元测试文件 + 生产构建通过 |
| T-02 登录页校验与跳转 | ✅ | E2E 每个用例的 `login()`；`tests/unit/stores/auth.spec.ts` |
| T-03 侧栏分组与二级菜单 | ✅ | `tests/unit/layout/AppLayout.spec.ts`；冒烟渲染全部路由 |
| T-04 DataTable 分页/排序/筛选/批量 | ✅ | F3（Companies 列表 + 筛选）；`validate-t10.mjs` |
| T-05 fail-next / empty 三态 | ✅ | `states.spec.ts` |
| T-06 Add Company 必填与 409 冲突 | ✅ | F3；`xss.spec.ts`（重复域名路径） |
| T-07 EmailEditor 变量检查与批准拦截 | ✅ | F3（composer 批准流程）；`email-t12/t13.spec.ts` |
| T-08 43 路由逐一直接访问 | ✅ | `routes-smoke.spec.ts`（40 路由 × 3 宽度） |
| T-09 未知路由 404 | ✅ | `tests/unit/router/routes.spec.ts` |
| T-10 Company Detail Tab 直达与写回 URL | ✅ | F3（详情页导航）；`useQuerySync.spec.ts` |
| T-11 全局搜索回车跳转 + 语言切换 | ✅ | F2；`scripts/check-lang-switch.mjs` |
| T-12 窄屏侧栏折叠 | ✅ | 冒烟 390 宽度 |
| T-13 无 window error | ✅ | E2E `expectNoConsoleNoise`（全部用例） |
| T-14 原型修复项 | — | 原型侧修复，Vue 版无对应缺陷 |
| T-20 range 参数直达与默认补全 | ✅ | `validate-t08.mjs`；`dashboard-handlers.spec.ts` |
| T-21 重算比对全部一致 | ✅ | Mock 单一数据源（seed）；`validate-t08.mjs` 数字断言 |
| T-22 时间范围切换与 URL 同步 | ✅ | `dashboard-handlers.spec.ts`；`useQuerySync.spec.ts` |
| T-23 指标卡/图表下钻跳转 | ✅ | F1（StatCard 点击 + 条形行下钻） |
| T-24 keep-alive 保留筛选与范围 | ✅ | `useQuerySync.spec.ts`；F1 |
| T-25 单组件失败与全失败三态 | ✅ | `states.spec.ts`；`useAsync.spec.ts` |
| T-26 空数据各组件空态 | ✅ | `states.spec.ts`（empty dataset） |
| T-27 多宽度无横向溢出 | ✅ | 冒烟 1440/1024/390 |
| T-28 原型修复项 | — | 原型侧修复 |
| T-29 无运行时错误 | ✅ | E2E 全部用例 |
| T-30 搜索表单默认值与校验 | ✅ | `validate-t09.mjs`；F2 |
| T-31 Google+Website 搜索任务 | ✅ | F2（搜索 COMPLETED） |
| T-32 Already in CRM 筛选与批量导入 | ✅ | F2（导入摘要） |
| T-33 部分成功日志与 Retry | ✅ | F2；`handlers-core.spec.ts` |
| T-34 Search History 编辑重跑 | ✅ | `validate-t09.mjs`；leadgen handlers 单测 |
| T-35 Crawl Tasks 统计与轮询 | ✅ | `validate-t09.mjs`；`usePolling.spec.ts` |
| T-36 Data Sources 配置校验 | ✅ | `validate-t09.mjs` |
| T-37 幂等键语义 | ✅ | leadgen handlers 单测 |
| T-38 数据中心页多宽度 | ✅ | 冒烟 |
| T-39 原型修复项 | — | 原型侧修复 |
| T-40 无运行时错误 | ✅ | E2E |
| T-41 Raw Data 状态与清洗 | ✅ | `validate-t11.mjs`；`datacenter/normalize.spec.ts` |
| T-42 Data Cleaning 修正与 409 | ✅ | `validate-t11.mjs`；`datacenter/dedupe.spec.ts` |
| T-43 Duplicate Review 合并/保留/标不同 | ✅ | F2（Merge → Resolved） |
| T-44 Import History 统计与抽屉 | ✅ | `validate-t11.mjs` |
| T-45 文件导入（CSV） | ✅ | `datacenter/import.spec.ts`（XLSX 导入仍属 TBD，见遗留） |
| T-46 回归：422 与批量导入 | ✅ | `validate-t11.mjs` |
| T-47 数据中心多宽度 | ✅ | 冒烟 |
| T-48 原型修复项 | — | 原型侧修复 |
| T-49 无运行时错误 | ✅ | E2E |
| T-50 刷新恢复与 Reset | ✅ | `persistence.spec.ts`；`mock/db.spec.ts` |
| T-51 通知角标与流程页 | ✅ | `useAsync.spec.ts`；冒烟 |
| T-52 无运行时错误 | ✅ | E2E |
| T-53 Companies 统计 | ✅ | F3 / `xss.spec.ts`（Total 95） |
| T-54 筛选与统计卡 | ✅ | F3 |
| T-55 详情页编辑/联系人/归档 | ✅ | F3（详情 + Contacts tab） |
| T-56 Contacts 统计与校验 | ✅ | F3；`validate-t10.mjs` |
| T-57 Lead Pipeline 拖拽 | ✅ | `validate-t10.mjs`；`crm-handlers.spec.ts` |
| T-58 Trade Records 关联 | ✅ | `validate-t10.mjs` |
| T-59 Customer Timeline | ✅ | F1（国家下钻进详情） |
| T-60 合并回归与持久化 | ✅ | `validate-t10.mjs`；`persistence.spec.ts` |
| T-61 原型修复项 | — | 原型侧修复 |
| T-62 无运行时错误 | ✅ | E2E |
| T-63 邮件页面加载 | ✅ | 冒烟（email/* 路由） |
| T-64 未批准发送 422 | ✅ | `email-t12.spec.ts` |
| T-65 幂等键重复 | ✅ | `email-t12.spec.ts` |
| T-66 7 天同收件人同主题 409 | ✅ | `email-t13.spec.ts` |
| T-67 队列 → ACCEPTED → CONTACTED | ✅ | F3 |
| T-68 抑制名单拦截 | ✅ | F5 |
| T-69 模板未知变量 | ✅ | `email-t12.spec.ts` |
| T-70 AUTH 失败账号不可选 | ✅ | `validate-t12.mjs` |
| T-71 暂停活动恢复复检 | ✅ | F6 |
| T-72 未匹配回复不能标记已处理 | ✅ | `email-t13.spec.ts`（V-T13-011） |
| T-73 IMAP 同步匹配回复 | ✅ | F4 |
| T-74 AI 回复分析 | ✅ | `email-t13.spec.ts`（V-T13-014） |
| T-75 跟进页面加载 | ✅ | 冒烟（followup/* 路由） |
| T-76 跟进统计一致 | ✅ | F7 |
| T-77 改期校验 | ✅ | `followup-t14.spec.ts` |
| T-78 无 SMTP 记录不能选 EMAIL_SENT | ✅ | `followup-t14.spec.ts` |
| T-79 "其他"结果需说明 | ✅ | `followup-t14.spec.ts` |
| T-80 恢复复检 | ✅ | `followup-t14.spec.ts` |
| T-81 从任务发信自动完成 | ✅ | F7（种子数据无 canSend 任务，走 Done 完成路径；`onEmailAccepted` 钩子有单测） |
| T-82 DNC 公司不能建任务 | ✅ | `followup-t14.spec.ts` |
| T-83 规则校验 | ✅ | `followup-t14.spec.ts` |
| T-84 规则修改保留到期日 | ✅ | `followup-t14.spec.ts` |
| T-85 批量改期逐条原因 | ✅ | `followup-t14.spec.ts` |
| T-86 AI 工具页加载 | ✅ | 冒烟（ai/* 路由） |
| T-87 本次编辑不写回档案 | ✅ | `handlers-ai.spec.ts`（V-T15-003） |
| T-88 数据不足不给等级 | ✅ | `handlers-ai.spec.ts` |
| T-89 应用等级确认 | ✅ | F8 |
| T-90 首次开发信生成 | ✅ | `handlers-ai.spec.ts`（V-T15-008） |
| T-91 非法邮件类型 400 | ✅ | `handlers-ai.spec.ts` |
| T-92 退订文本识别 | ✅ | `email-t13.spec.ts` |
| T-93 AI 关闭 409 | ✅ | `handlers-ai.spec.ts`；F10 |
| T-94 缓存页跟随 company 切换 | ✅ | F8/F10；`handlers-ai.spec.ts` |
| T-95 界面运行分析 | ✅ | `handlers-ai.spec.ts`（V-T15-002） |
| T-96 设置页加载 | ✅ | 冒烟（settings/* 路由） |
| T-97 输单/赢单校验 | ✅ | `crm-handlers.spec.ts` |
| T-98 询价邮件预填 RFQ | ✅ | F9 |
| T-99 重复 RFQ 409 | ✅ | `validate-t13.mjs`（sales 单测） |
| T-100 报价总额与有效期 | ✅ | sales 单测；F9 |
| T-101 已发送报价不可编辑 | ✅ | F9 |
| T-102 报价接受 → 赢单 | ✅ | F9 |
| T-103 来源合计 = 线索总数 | ✅ | `analytics-t17.spec.ts` |
| T-104 空时间段 N/A | ✅ | `analytics-t17.spec.ts` |
| T-105 时间段颠倒 400 | ✅ | `analytics-t17.spec.ts` |
| T-106 人工审批设置 | ✅ | `settings-t18.spec.ts` |
| T-107 AI 地址与密钥 | ✅ | `settings-t18.spec.ts` |
| T-108 备份导出 | ✅ | `settings-t18.spec.ts` |
| T-109 42 路由渲染 | ✅ | `routes-smoke.spec.ts` |
| T-110 1024 无溢出 | ✅ | 冒烟 |
| T-111 768 无溢出 | ✅ | 冒烟 |
| T-112 390 无溢出 | ✅ | 冒烟 |
| T-113 空数据遍历 | ✅ | `states.spec.ts` |
| T-114 全部失败遍历 | ✅ | `states.spec.ts` |
| T-115 XSS 注入 0 执行 | ✅ | `xss.spec.ts`（6 payload × 5 输入点） |
| T-116 刷新持久化 | ✅ | `persistence.spec.ts` |
| T-117 跨页数字一致 | ✅ | `persistence.spec.ts` |
| T-118 活跃商机统计一致 | ✅ | `analytics-t17.spec.ts`；Dashboard 与商机页一致 |
| T-119 无障碍修复 | ✅ | 冒烟交互元素可访问名称；`validate-t08.mjs` a11y |
| T-120 最终回归零错误 | ✅ | E2E 全量 34 用例 × 3 次 |

**结论：T-01 ~ T-120 每条在 Vue 版均有结论（✅ 或原型侧修复项 —），无遗漏。**

### 5. T20 期间修复的应用缺陷（自检发现并修复）

| # | 文件 | 缺陷 | 修复 |
|---|---|---|---|
| 1 | `src/views/followup/TodayTasksView.vue` | StatCard emit `click`，页面监听 `@activate`（不存在的事件），Paused/Overdue 统计卡点击无效 | `@activate` → `@click`（4 处） |
| 2 | `src/components/email/EmailComposer.vue` | `submit()` 读防抖刷新的陈旧预检：内容已填但防抖未完成时提交被旧 block 拦截 | submit 时用当前表单值权威重跑 precheck |
| 3 | `src/views/followup/FollowupRulesView.vue` | `onMounted(() => { void load() })` 冗余请求，fail-all 下产生未处理 Promise 拒绝 | 删除（useTable 已加载） |
| 4 | `src/mock/handlers/email.ts` | `campApprove` 创建 job 后不启动 worker，campaign 行保持 RUNNING | queued>0 时 `ensureTicker()` |

### 6. 结论

T20 完成标准全过：10 条主流程 E2E 连续 3 次全绿；全路由冒烟（40×3 宽度）、空数据/全部失败、XSS、持久化/一致性、生产构建（无 mock）全过；`ui/TEST-REPORT.md` T-01~T-120 每条有结论。遗留项见 VUE-PROGRESS.md（T20 节）。

---

## T15 AI 工作台：企业分析 / 线索评分 / 邮件生成 / 回复分析 — 测试报告（2026-12-03）

### 1. 执行命令

| 命令 | 结果 |
|---|---|
| `npx vue-tsc --noEmit -p tsconfig.json` | ✅ 0 错误 |
| `npm run build` | ✅ `✓ built in 27.40s`；AI 4 页独立 chunk |
| `npx vitest run` | ✅ 41 文件 / 401 用例全部通过（`guards.spec.ts` 并行负载下偶发超时，单独重跑 7/7 通过，与 T15 无关） |
| `node scripts/validate-t15.mjs` | ✅ 47/47 通过（Chromium headless，1440/1024/390 × 4 页 + zh-CN 裸 key + fail-all 三态 + 页面交互；截图 `docs/screenshots/T15_*.png`） |

### 2. 单元测试（`tests/unit/ai/handlers-ai.spec.ts`，11 个）

| 编号 | 用例 | 结果 | 备注 |
|---|---|---|---|
| V-T15-001 | `GET /ai/meta` 报告 DEMO_FIXTURE 设置与 A/B/C 阈值 | ✅ | 页面横幅数据源 |
| V-T15-002 | `POST /ai/companies/{id}/analyze` 评种子企业并记录 RUN- 运行（含 sharedFields） | ✅ | **完成标准 1** |
| V-T15-003 | 每次运行的 description/products 编辑 + `includeTrades=false` 不写回企业档案（证据为空、不给等级） | ✅ | 原型"本次编辑不写回" |
| V-T15-004 | `POST /ai/companies/{id}/score` 仅评分（8 因子、knownWeight） | ✅ | |
| V-T15-005 | apply-grade 仅在 `confirmed:true` 时改等级并写企业历史 | ✅ | **完成标准 2** |
| V-T15-006 | apply-grade 对超过 30 天的分析返回 409 | ✅ | **完成标准 2** |
| V-T15-007 | `GET /ai/scoring-config` 返回 8 权重（合计 100）与 TBD-16 说明 | ✅ | |
| V-T15-008 | `POST /ai/emails/generate` 生成含问候、占位符、警告、中文说明的草稿 | ✅ | |
| V-T15-009 | 邮件生成校验：类型必选 / 联系人归属 / 背景 ≤2000 字符 | ✅ | |
| V-T15-010 | `POST /ai/emails/analyze`（AI 包装层）分类文本并记录 REPLY_ANALYSIS 运行 | ✅ | **完成标准 1** |
| V-T15-011 | provider NONE → 409；当日运行达 maxDailyRuns → 429 | ✅ | "AI 关闭 / 超限 → 明确错误 + 设置链接" |

另有 `tests/unit/mock/seed.spec.ts` 补 GEN / RUN 种子计数器断言（T02 套件内）。

### 3. 浏览器自检（`scripts/validate-t15.mjs`，47 项全过）

| 分组 | 覆盖 |
|---|---|
| 三宽度布局 | 1440 / 1024 / 390 × 4 页面：0 页面级横向滚动、0 控制台错误、0 Vue 警告、1440px 全部交互元素有可访问名称 |
| 企业分析 | 设置横幅（Provider / Runs today）、选企业 → 分析 → Result · AI-xxxxx、8 个结果字段、"仅本次运行"提示、历史区 |
| 线索评分 | 阈值行（A ≥ 75 · TBD-16）、选企业自动评分 → /100 + 明细表、应用等级确认弹窗 → 确认后成功提示 |
| 邮件生成 | GEN- 草稿卡、占位符警告、中文说明块、写信组件打开（占位符二次确认） |
| 回复分析 | 收件箱 / 粘贴双模式、粘贴退订文本 → Explicit 分类 → 确认退订按钮出现 |
| i18n | zh-CN 四页无裸 i18n key、0 控制台错误 / 警告 |
| 三态 | fail-all 后错误态 + Retry 出现（截图 T15_failall.png） |

**完成标准 3**（Company Detail → `?company=` 两次不同公司切换）由 Chrome 手工核验：1001 → 1002 → 1001，picked 行与结果每次均正确切换（`keepAlive:false`）。

### 4. 结论

T15 完成标准 3/3 ✅，§4 通用完成标准全过；4 个 AI 页面功能完整、双语齐备、三态与可访问性达标。遗留项见 VUE-PROGRESS.md（T18 设置界面、T16 RFQ 接管、TBD-16/23 演示值）。

---

## T13 Email ②：Campaigns + Sent Emails + Inbox + Suppression List + 发送 Worker — 测试报告（2026-12-03）

### 1. 执行命令

| 命令 | 结果 |
|---|---|
| `npx vue-tsc --noEmit -p tsconfig.json` | ✅ 0 错误 |
| `npm run build` | ✅ `✓ built in 31.12s`；`CampaignsView` 27.09 kB、`InboxView` 17.36 kB、`SentEmailsView` 13.83 kB、`SuppressionListView` 9.72 kB |
| `npx vitest run` | ✅ 39 文件 / 376 用例全部通过 |
| `node scripts/validate-t13.mjs` | ✅ 56/56 通过（Chromium headless，1440/1024/390 × 4 页 + zh-CN + 三态 + 交互） |

### 2. 单元测试（`tests/unit/email/email-t13.spec.ts`，15 个）

| 编号 | 用例 | 结果 | 备注 |
|---|---|---|---|
| V-T13-001 | 种子活动统计 = Draft 1 / Scheduled 1 / Running 0 / Completed 1 / Paused 1，总数 4 | ✅ | **完成标准 1** |
| V-T13-002 | 预检逐目标返回 ok / blocks / warnings，可发送 1 | ✅ | 新增 check 端点 |
| V-T13-003 | 抑制地址在预检中 `ok:false` 且原因含 suppress | ✅ | |
| V-T13-004 | 创建已批活动 → RUNNING、任务 QUEUED；暂停 → PAUSED；恢复 → 重新入队 1；取消 → CANCELLED | ✅ | 逐封复检后重排 |
| V-T13-005 | 未审批 / 无模板 / 无账户的创建请求 400 | ✅ | 接口层强制审批 |
| V-T13-006 | 发送任务统计含 UNKNOWN，且不存在 DELIVERED 伪状态 | ✅ | Delivered N/A |
| V-T13-007 | 入队后加入抑制 → Worker 复检 → BLOCKED（workerChecks 含 block） | ✅ | **完成标准 2** |
| V-T13-008 | UNKNOWN 才能核对；核对为 SENT → ACCEPTED；再次核对 409 | ✅ | 不自动重发 |
| V-T13-009 | 非永久失败重试需新批准（422）；永久 5xx 重试 409 | ✅ | |
| V-T13-010 | Inbox 统计：system / unmatched / unhandled 均 >0；SYSTEM 筛选无 REPLY；unhandled 只数 REPLY | ✅ | **完成标准 4** |
| V-T13-011 | 未匹配回复在关联前标记已处理 → 409 | ✅ | |
| V-T13-012 | 手动关联：证据 <3 字 400；成功后公司 REPLIED 且无残留 PENDING 任务 | ✅ | |
| V-T13-013 | 同步收件两拍后：新匹配回复公司均 REPLIED、跟进均非 PENDING | ✅ | **完成标准 3** |
| V-T13-014 | 规则型 AI 分析返回 model / summary，并持久化到邮件详情 | ✅ | |
| V-T13-015 | 抑制新增：BOUNCED 原因 400、退订无来源 400、重复 409；删除证据不足 400、退订无确认 422、确认后移除 | ✅ | TBD-13 |

### 3. 浏览器自检（`scripts/validate-t13.mjs`，56 项）

| 分组 | 检查 | 结果 |
|---|---|---|
| 三宽度 | 1440 / 1024 / 390 × 4 页无页面级横向滚动、0 console error、0 Vue warning（12 项） | ✅ |
| Campaigns | 统计卡 Total 4 / Draft 1 / Scheduled 1 / Paused 1 / Completed 1；列表 4 行；向导打开且显示 4 步；未选目标 Next 禁用；详情抽屉显示审批与目标 | ✅ |
| Sent Emails | 6 张统计卡；Delivered N/A；Unknown 卡过滤出 UNKNOWN；详情抽屉含 UNKNOWN + Reconcile；核对说明为空被拒 | ✅ |
| Inbox | 5 个筛选药丸；Needs association 返回 1 封未匹配；未匹配警告 + 关联按钮；AI 分析渲染 Customer intent；Reply 打开写信组件 | ✅ |
| Suppression | 4 类 + All 共 5 个药丸；种子条目可见；空值不能添加；删除无证据被拒 | ✅ |
| i18n | zh-CN 4 页 0 裸 key、0 console error、0 Vue warning | ✅ |
| 三态 | fail-all → Campaigns ErrorState（Couldn't load data + 503 + Retry）；empty dataset → Suppression EmptyState | ✅ |
| 可访问性 | 4 页所有可见交互元素均有可访问名称 | ✅ |

### 4. 端到端交互（Playwright 手工脚本，验证后已删除）

| 流程 | 实测结果 |
|---|---|
| 4 步向导创建并批准活动 | `CMP-100005 approved — 1 email(s) queued`，列表 4 → 5 行，新行 `RUNNING` |
| UNKNOWN 人工核对 | 填写「Found in the Sent folder at 10:42」→ `Result recorded`，抽屉状态变 `ACCEPTED` |
| 未匹配回复人工关联 | 选择公司 + 证据 → `Message linked to [DEMO] Atlas Boards Italia`；随后「标记已处理」可用并成功 |
| 确认退订 | `procurement@unknown-demo.example unsubscribed (100020)` |
| 抑制名单添加 / 删除 | `flow-demo.example suppressed` → 行出现 → 证据填写后 `removed from the suppression list` |
| 控制台 | 全流程 0 pageerror / 0 console error |

### 5. 截图（`docs/screenshots/`）

`T13_campaigns_{1440,1024,390}.png`、`T13_sent_{1440,1024,390}.png`、`T13_inbox_{1440,1024,390}.png`、`T13_suppression_{1440,1024,390}.png`、`T13_failall.png`、`T13_empty.png`。

### 6. 未覆盖项

| 项 | 原因 |
|---|---|
| 真实 IMAP 同步 / 真实 SMTP 送达 | Mock 环境只模拟 worker；送达本身明确标记为 N/A |
| 日限额跨日重置 | TBD-17，当前固定「次日 09:00」 |
| 解除退订的权限 / 法律证据链 | TBD-13，UI 只要求证据与显式确认 |
| 创建 RFQ | T16 才实现，当前跳转 `/sales/rfq` ComingSoon |

## T14 Follow-up — 测试报告（2026-12-03）

### 1. 执行命令

| 命令 | 结果 |
|---|---|
| `npm run typecheck` | ✅ 0 错误 |
| `npm run build` | ✅ `✓ built in 36.03s` |
| `npm run test` | ✅ 40 文件 / 390 用例全部通过（新增 14 例） |
| `node scripts/validate-t14.mjs` | ✅ 42/42 通过（Chromium headless，1440/1024/390 × 4 页 + zh-CN + 日历 + 交互） |

### 2. 单元测试（`tests/unit/followup/followup-t14.spec.ts`，14 个）

| 编号 | 用例 | 结果 | 备注 |
|---|---|---|---|
| V-T14-001 | 种子计划 FR-1..FR-5（Day 0/3/7/14/30）全部 EMAIL 且挂模板，version 1，停止条件 ≥6，模板列表非空 | ✅ | **完成标准 1** |
| V-T14-002 | 列表 stats（dueToday/overdue/next7/open）；today 视图只含 DUE/OVERDUE；overdue '4-7' 区间过滤；keyword 命中 | ✅ | **完成标准 2** |
| V-T14-003 | 月历按 YYYY-MM-DD 键返回计数，CANCELLED 跳过 | ✅ | |
| V-T14-004 | 手动任务：TASK 无备注 400、创建成功 PENDING、过期到期日 422 | ✅ | |
| V-T14-005 | 手动 EMAIL 任务被拒（400：模板在计划步骤上） | ✅ | |
| V-T14-006 | 无 SMTP 接受任务时 EMAIL_SENT → 409（Accepted ≠ delivered） | ✅ | **完成标准 4** |
| V-T14-007 | 完成 CALLED+备注 → COMPLETED，下一步 = 下一个启用的 EMAIL 步骤；重复完成 409 | ✅ | **完成标准 3** |
| V-T14-008 | 暂停：短原因 400；PAUSED 带 stopReason；恢复 → PENDING；改期过去/同日 → 422 | ✅ | 新建 FR-2 任务测试（种子任务无联系人，恢复被正确阻断） |
| V-T14-009 | 批量改期 {done:2, failed:[999999]}（逐条失败上报） | ✅ | |
| V-T14-010 | Day 0 删除 400、移动 400；delayDays 重复 409 | ✅ | **完成标准 5** |
| V-T14-011 | 新增 TASK 步骤 → version 2；删除未用步骤 → deleted:true, version 3 | ✅ | |
| V-T14-012 | 过期版本 PUT → 409 'The plan was changed (now vN)' | ✅ | |
| V-T14-013 | 历史计数 + Completed 事件过滤 | ✅ | **完成标准 6** |
| V-T14-014 | 发送管道：approved 发送 → 入队 → 接受（含 UNKNOWN→reconcile、临时失败→retry 兜底）→ 任务自动 COMPLETED（EMAIL_SENT, by System）+ 下一步已排 | ✅ | **完成标准 4** |

### 3. 浏览器自检（`scripts/validate-t14.mjs`，42 项）

| 分组 | 检查 | 结果 |
|---|---|---|
| 三宽度 | 1440 / 1024 / 390 × 4 页无页面级横向滚动、0 console error、0 Vue warning | ✅ |
| Today | 4 张统计卡；默认视图 1 条任务；抽屉打开含明细字段；Complete 对话框 4 种 outcome；日历 ≥35 格（T14_calendar_1440.png） | ✅ |
| Overdue | FilterPanel 渲染 | ✅ |
| Rules | 5 个种子步骤；Day 0 无删除按钮；新增空输入被校验 | ✅ |
| History | 8 个事件药丸；种子事件在列；导出对话框打开 | ✅ |
| zh-CN | 4 页 0 裸 key、0 console error、0 Vue warning | ✅ |
| 交互 | 打开抽屉 / 完成对话框 / 日历切换全程 0 error、0 warning | ✅ |

### 4. 结论

T14 四个页面（Today's Tasks / Overdue / Plan Rules / Activity History）全部落地，业务规则与原型一致（Accepted ≠ delivered、审批前置、恢复不解除抑制、无虚构数据、#35/#36/#37/#38 规则），42/42 浏览器检查 + 390 单测 + typecheck + build 全部通过。无遗留阻塞问题。

## T16 Sales：商机看板 + RFQ + Quotation — 测试报告（2026-12-03）

### 1. 执行命令

| 命令 | 结果 |
|---|---|
| `npm run typecheck` | ✅ 0 错误 |
| `npm run build` | ✅ ✓ built in 45.45s；sales 3 页独立 chunk |
| `npm run test` | ✅ 41 文件 / 401 用例全部通过 |
| 浏览器自检（Tabbit Chrome + dev server） | ✅ 全链路交互验证（见 §3） |

### 2. 单元测试（新增 T16 用例）

| 用例 | 结果 | 备注 |
|---|---|---|
| RFQ 从邮件预填解析（quantity 2000 / 6 层 / ENIG） | ✅ | tests/unit/sales/ 预填规则 |
| 销售汇总函数（pipeline / won per-currency） | ✅ | OpportunitiesView 口径 |
| 种子 seq 计数（QT:16 / RFQ:25 / OPP:41） | ✅ | tests/unit/mock/seed.spec.ts 已更新 |
| RFQ / Quotation 状态机（409 非法流转、原因必填） | ✅ | sales.ts handlers |

### 3. 浏览器自检（Chrome，dev server localhost:5173）

| 链路 | 检查 | 结果 |
|---|---|---|
| 报价生命周期 | QT-2026-0019 DRAFT（Send by email / Mark as sent / Cancel / Edit）→ Mark as sent 填原因 → SENT（按钮变 Accepted / Rejected）→ Mark accepted → ACCEPTED | ✅ |
| RFQ 列表 | 状态 tab 计数 All 27 / REVIEWING 10 / QUOTED 12 / WON 2 / LOST 3；行点击开抽屉 | ✅ |
| RFQ 关单 | Close as lost… → 对话框填原因 → Confirm → REVIEWING→LOST，原因 <3 字符被校验拦截 | ✅ |
| 商机看板 | 11 列 43 卡片；拖拽 OPP-0002 Qualified→确认框→toast "OPP-0002 → Qualified" | ✅ |
| 商机联动 | 抽屉 New RFQ / open-rfq / open-quotation 路由深链；Email 打开 composer | ✅ |
| Dashboard | Open opportunities = 34（新口径：商机表非 WON/LOST 计数） | ✅ |
| 邮件→RFQ | 未关联邮件 Create RFQ 禁用；关联邮件 #112 → 预填对话框（公司锁定）→ 填 2000 → 创建 → toast "RFQ-2026-0028 created · OPP-0044 · email #112 marked handled"（自动建商机 + 标记已处理） | ✅ |
| Quotation 表单 | 实时合计 quantity×unitPrice；validUntil 默认 +30 天、过去日期禁选 | ✅ |
| 状态机 | DRAFT 无 Mark accepted 按钮（仅 SENT/EXPIRED 可 accepted/rejected）——与原型 mock-sales.js allowed 表一致 | ✅ |

### 4. 结论

T16 三大模块（商机看板 / RFQ / Quotation）全部落地：数据层 + API + i18n + 路由 + 8 个组件 + 邮件/仪表盘联动；业务规则（状态机、WON 需估价、关单原因必填、从邮件一键建 RFQ 自动建商机）与原型逐条一致。typecheck 0 错误、build 成功、401 单测全过、浏览器全链路验证通过。无遗留阻塞问题。

## T17 Analytics：Source Performance / Email Performance / Conversion — 测试报告（2026-12-04）

### 1. 执行命令

| 命令 | 结果 |
|---|---|
| `npm run typecheck` | ✅ 0 错误（EXIT=0） |
| `npm run build` | ✅ ✓ built in 43.79s；analytics 三页独立 chunk |
| `npm run test` | ✅ 42 文件 / 417 用例全部通过（96.58s） |
| `node scripts/validate-t17.mjs http://127.0.0.1:5199` | ✅ 53 项通过 / 0 失败 |

### 2. 单元测试（tests/unit/analytics/analytics-t17.spec.ts）

| 用例 | 检查内容 | 结果 |
|---|---|---|
| V-T17-001 | 来源各行 leads 之和 = 队列总数（每家公司只计一次，主来源） | ✅ |
| V-T17-002 | 无线索的来源 conversionRate 为 null（前端显示 "—"），不是 0% | ✅ |
| V-T17-003 | 空时间段返回 0 条线索、无任何比率 | ✅ |
| V-T17-004 | country / source / grade 过滤口径一致（UNKNOWN = 未评级） | ✅ |
| V-T17-005 | capability 取自数据源记录；用户导入来源为 null | ✅ |
| V-T17-006 | 与独立重算结果逐字段一致（同种子） | ✅ |
| V-T17-007 | 自定义区间起止倒序 → 400 "Start date must be before end date" | ✅ |
| V-T17-008 | days 超出 1–3650 → 400 "days must be 1–3650" | ✅ |
| V-T17-009 | 区间内无 accepted 邮件时 replyRate 为 null | ✅ |
| V-T17-010 | delivered / opened / clicked 恒为 null，tracking.note 说明原因 | ✅ |
| V-T17-011 | sent / accepted / unknown 与趋势桶、按模板行内部自洽 | ✅ |
| V-T17-012 | 按账号过滤只返回该账号数据，不凭空造数 | ✅ |
| V-T17-013 | 漏斗各阶段单调不增，首层 = 队列总数 | ✅ |
| V-T17-014 | 上一阶段为 0 时 step 比率为 null（显示 "—"） | ✅ |
| V-T17-015 | 离开漏斗三个状态 + 等级桶覆盖每家公司恰好一次 | ✅ |
| V-T17-016 | stage reached 取 lead status / 真实邮件事件 / 商机阶段的最大值 | ✅ |

### 3. 浏览器自检（Chromium headless，dev server 127.0.0.1:5199）

| 类别 | 检查 | 结果 |
|---|---|---|
| 布局 | 1440 / 1024 / 390 三档 × 三页无页面级横向滚动 | ✅ |
| 控制台 | 三档 + zh-CN + 交互流程 0 console error / 0 Vue warning | ✅ |
| 可访问性 | 三页所有 button / a / [role] / input / select 均有可访问名称 | ✅ |
| i18n | zh-CN 三页中文正常、无 `analytics.*` 裸 key | ✅ |
| Source 完成标准① | 表格各行 Leads 之和 = 合计行（65 = 65） | ✅ |
| Source | 0 线索来源转化率显示 "—" 而非 0% | ✅ |
| Source | 数据源状态列（CONNECTED / NOT CONFIGURED / BLOCKED / CONFIGURED / user import） | ✅ |
| Source | 归因脚注、4 系列分组柱图 | ✅ |
| Source | 国家筛选生效（65 → 11）且同步 URL `?country=DE` | ✅ |
| Source | 周期预设 7 / 30 / 90 / 12 months / All time / Custom | ✅ |
| Source | 自定义区间倒序 → 内联报错、不发请求 | ✅ |
| Email | 6 张卡片、Delivered / Open / Click N/A 条 + tracking note | ✅ |
| Email | 趋势标题带分桶（per week）、按模板表、按账号表 | ✅ |
| Email 完成标准② | 空周期（2000-01-01 ~ 2000-01-31）显示空态，Reply Rate 为 "—" 不是 0% | ✅ |
| Conversion | 漏斗 8 阶段渲染、点击首行跳 /crm/pipeline | ✅ |
| Conversion | Left the funnel 三格、By lead grade 胜率表、比率脚注 | ✅ |
| Conversion | 等级筛选同步 URL `?grade=A` | ✅ |
| 三态 | 开发横幅 "Fail all requests" → ErrorState + Retry | ✅ |
| 三态 | 开发横幅 "Empty dataset" → EmptyState | ✅ |

### 4. 完成标准逐条对照

| 任务书完成标准 | 结果 | 证据 |
|---|---|---|
| 来源合计 = 线索总数（每家公司只计一次） | ✅ | V-T17-001 + 浏览器 65 = 65 |
| 空时间段回复率为 "—" 不是 0% | ✅ | V-T17-009 + 浏览器空周期卡片 "—" |
| 数字与原型同种子一致（记录） | ✅ | V-T17-006 独立重算一致；Source 表 65 / 14 / 39 / 24 / 21 / 1，Email 122 sent / 106 accepted / 44 replies / 41.5%，Conversion 65 / 40 / 24 / 14 / 11 / 6 / 6 / 1，与原型同种子逐项一致 |

### 5. 结论

T17 三页全部落地：mock 三端点 + API 模块 + i18n + 路由 + 共用筛选条 + 三页视图 + 16 条单测 + 53 项浏览器自检。完成标准三条全部满足，typecheck / build / test 全绿，无遗留阻塞问题。

## T18 Settings：SMTP / IMAP · AI Configuration · API Keys · Follow-up Settings · Backup — 测试报告（2026-12-04）

### 1. 执行命令

| 命令 | 结果 |
|---|---|
| `pnpm typecheck`（`vue-tsc --noEmit`） | EXIT=0 |
| `pnpm test`（`vitest run`） | 43 文件 / 435 用例全部通过 |
| `pnpm build`（typecheck + `vite build`） | ✓ built in 28.18s |
| `node scripts/validate-t18.mjs http://127.0.0.1:5173` | 85 passed, 0 failed |

### 2. 单元测试（tests/unit/settings/settings-t18.spec.ts，18 例）

| 用例 | 覆盖点 | 结果 |
|---|---|---|
| V-T18-001 | `GET /settings` 视图形状：version=1、默认间隔 3、两个审批开关为 true、`approvalLocked` 含 `PRD §11`、provider=DEMO_FIXTURE、`apiKeyHint` 为 null；`GET /backups` 9 条演示备份、恰有 1 条 FAILED、`lastSuccessful` 为数字 | ✅ |
| V-T18-002 | `PUT /settings/followup` 传 `requireApprovalTemplates:false` → 422 | ✅ |
| V-T18-003 | `PUT /settings/followup` 传 `requireApprovalAI:false` → 422 | ✅ |
| V-T18-004 | 间隔 0 / 91、日上限 2001、工作时间 `9:00`、结束早于开始、工作日为空、时区 `Mars/Base` → 400 | ✅ |
| V-T18-005 | 保存成功后 version 2、`changed` 含 default interval 与 auto-create next tasks、history[0].area=Follow-up | ✅ |
| V-T18-006 | 陈旧 version → 409 | ✅ |
| V-T18-007 | 产品名称为空 / 超 80 字符 → 400 | ✅ |
| V-T18-008 | AI Base URL：http、`https://127.0.0.1`、`https://api.internal`、非 URL → 400（SSRF / https） | ✅ |
| V-T18-009 | AI provider / key / model / Temperature / Max tokens / Daily run limit 校验 → 400 | ✅ |
| V-T18-010 | 明文密钥不落库：保存 `sk-test-…` 后 `GET /settings` 与 `data.settings.ai` 的 JSON 均不含该密钥，hint 为 `••••cdef` | ✅ |
| V-T18-011 | provider=NONE 清空 baseUrl，测试返回 NOT_CONFIGURED | ✅ |
| V-T18-012 | AZURE_OPENAI + 尾部斜杠 URL → baseUrl 归一化，测试返回 CONFIGURED 且含 "not verified" | ✅ |
| V-T18-013 | `POST /backups` 运行中再发一次 → 409 | ✅ |
| V-T18-014 | 2.4s 后记录变 COMPLETED、checksum 以 `sha256:` 开头、sizeMb > 0 | ✅ |
| V-T18-015 | 6 个导出数据集均含 "never exported" 说明，且不含 password / apikey / api_key / credential / secret / token | ✅ |
| V-T18-016 | 未知数据集（`/exports/passwords`）无路由 | ✅ |
| V-T18-017 | autoCreateTasks 开启时，任务发送并被 SMTP 接受后生成 `Next step scheduled` 下一步 | ✅ |
| V-T18-018 | 关闭 autoCreateTasks 时同一链路不生成下一步，`tasks.length` 不变（任务书完成标准第 3 条） | ✅ |

（V-T18-017/018 走完整 `POST /emails/send` → worker 接受链路，UNKNOWN 时通过 `POST /email-send-jobs/{id}/reconcile` 收敛。）

### 3. 浏览器自检（Chromium headless，dev server 127.0.0.1:5173）

`scripts/validate-t18.mjs`，85 项断言全部通过：

| 分组 | 断言 |
|---|---|
| 三档宽度 × 5 页 | 1440 / 1024 / 390 均无页面级横向滚动；截图 15 张 |
| 可访问性 | 5 页所有 button / a[href] / input / select / [role=checkbox] 均有可访问名称 |
| 设置导航 | 5 个分区链接、当前项唯一 `aria-current="page"` |
| SMTP / IMAP | 有未保存改动时点 Test 被拒并提示先保存；保存后连接字段变更提示重测 |
| AI | 私网 `https://127.0.0.1/v1` 被拒；密钥只显示 `••••` 掩码；切换 NONE 弹确认；页面 DOM 与所有 `/api/` 响应体均不含测试密钥 |
| API Keys | 4 个分组卡片；合规警示；未配置行 Test 禁用并提示先配置；许可依据必填；配置对话框保存后为 CONFIGURED 且密钥不泄露 |
| Follow-up | 两个审批复选框 `disabled` 且带 title，点击不改变状态；auto-create 关/开往返保存；最近变更时间线更新 |
| Backup | Simulated 标签、目标、6 条恢复步骤、9 行历史、失败行显示原因；"Back up now" → 运行中按钮禁用 + Running 行 → 轮询翻为 Completed；CSV 下载 `pcb-companies-YYYY-MM-DD.csv` |
| i18n | zh-CN 5 页无裸 key、中文文案正常渲染 |
| 三态 | 开发横幅 "Fail all requests" → ErrorState + Retry；"Empty dataset" → EmptyState |

### 4. 完成标准逐条对照

| 任务书完成标准 | 结果 | 证据 |
|---|---|---|
| 任何响应或导出中 grep 不到测试输入的明文密钥 | ✅ | V-T18-010 + V-T18-015 + 浏览器端响应体/DOM 扫描 |
| API 尝试关闭人工审批返回 422，UI 开关不可点并有解释 | ✅ | V-T18-002/003 + 浏览器 disabled/title/说明文案 |
| 关闭"自动创建下一步"后，发送并被接受不再生成下一步 | ✅ | V-T18-018 |

### 5. 结论

T18 五个设置页全部落地：mock 七组端点 + API 模块 + 类型 + i18n（en / zh-CN）+ 共用设置导航 + 5 个视图 + 18 条单测 + 85 项浏览器自检。任务书三条完成标准全部满足，typecheck / build / test 全绿，无遗留阻塞问题。

## T19 中文 i18n 补全 + 无障碍 + 响应式收尾 — 测试报告（2026-12-04）

### 1. 执行命令

| 命令 | 结果 |
|---|---|
| `npm run i18n:check` | ✅ `i18n check: 0 missing keys, 0 extra keys, 0 bare English text items. Scanned 150 .vue templates and 12 locale modules per language.` |
| `npx vue-tsc --noEmit -p tsconfig.json` | ✅ 0 错误 |
| `npm run build` | ✅ `✓ built in 34.06s` |
| `npm test` | ✅ 43 文件 / 435 用例全部通过（T19 更新 4 处图表 aria-label 断言后全绿） |
| `node scripts/probe-axe.mjs` | ✅ 41 页 axe 扫描 0 违规节点（修复前 269 节点） |
| `node scripts/validate-t19.mjs` | ✅ 251 项通过 / 0 失败 |
| `npm run check:no-mock` / `npm run check:bundle` | ✅ 223 文件无 mock；echarts chunk 仅注册 series |

### 2. 浏览器自检（`scripts/validate-t19.mjs`，Chromium headless，dev server 127.0.0.1:5199）

| 分组 | 断言 | 结果 |
|---|---|---|
| 响应式 | 41 页 × 4 宽度（1440 / 1024 / 768 / 390）页面级横向滚动检查 | ✅ 全部通过（修复前 opportunities 390px scrollWidth 2637） |
| 控制台 | zh-CN 41 页 console error | ✅ 0 error |
| 中文截图 | 41 页 `docs/screenshots/zh/<page>.png` + 每页含中文文案检查 | ✅ 41/41 |
| 可访问性 | 每页 axe-core 扫描 critical / serious | ✅ 41 页全部 `axe 0 critical/serious`（仅余 minor/none 级提示） |

### 3. 修复过程关键数据

| 阶段 | axe 违规节点 | 主要规则 |
|---|---|---|
| 首轮 | 269 | color-contrast 118、label-content-name-mismatch 106、label 20、ARIA 6、link-in-text-block 5 |
| token / EP 覆写后 | 69 | mismatch 47（空白文本节点 + 文案格式）、color-contrast 13 |
| 文案格式 + 空白节点后 | 28 | StatCard hint 双写、BarList / Funnel / ActivityFeed 分隔符 |
| 分隔符乱码（U+FFB7→U+00B7）+ CampaignsView 去重后 | 12 | danger small 按钮、plain primary、link、kanban ARIA |
| 最终 | **0** | — |

### 4. 完成标准逐条对照

| 任务书完成标准 | 结果 | 证据 |
|---|---|---|
| `npm run i18n:check` 输出 0 缺失 / 0 多余 / 0 裸文本 | ✅ | 见上表 |
| zh-CN 术语统一（Lead→线索、Opportunity→商机、RFQ→询价单、Quotation→报价单、Suppression List→抑制名单、Follow-up→跟进） | ✅ | 全站无英文术语残留；41 页中文截图 |
| Element Plus 中文 locale 联动、日期格式按语言 | ✅ | `App.vue` el-config-provider 联动；`fmtLongDate` locale 化 |
| 图标按钮 / 表单控件关联名称、焦点可见、对话框焦点管理 | ✅ | axe 0 critical/serious；`:focus-visible` 既有；el-dialog 原生焦点管理 |
| 颜色对比 ≥4.5:1（标签文字） | ✅ | axe color-contrast 41 页 0 违规 |
| 41 页 1440/1024/768/390 无页面级横向滚动 | ✅ | validate-t19.mjs 41×4 全过 |
| 中文模式 41 张截图 | ✅ | `docs/screenshots/zh/` 41 张 |
| axe-core 每页 0 critical / 0 serious | ✅ | probe + validate 双脚本 0 节点 |

### 5. 结论

T19 收尾完成：i18n 检查脚本（`npm run i18n:check`）落地并全绿；zh-CN 补齐缺失 key、模板裸英文清零；Element Plus locale 与日期格式按语言联动；无障碍从 269 个 axe 违规修复到 0（对比度 token 化、accessible name 与可见文本逐 token 一致、ARIA 角色修正、表格容器可聚焦）；41 页 × 4 宽度无页面级横向滚动；41 张中文截图存档。typecheck / build / test（435 用例）全绿，无遗留阻塞问题。
