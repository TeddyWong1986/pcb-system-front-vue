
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
