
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
