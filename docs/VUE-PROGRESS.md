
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
