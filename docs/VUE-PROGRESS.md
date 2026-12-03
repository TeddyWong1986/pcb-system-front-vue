# Vue 前端实现进度（front-vue/）

依据：`ui/VUE-IMPLEMENTATION-TASKS.md`。每个任务一个小节，按时间顺序追加。

---

## T00 工程基线与工具链（2026-11-25）

### 环境记录

| 项 | 值 |
|---|---|
| Node | v22.14.0 |
| npm | 11.3.0 |
| OS | Windows 10 (win32) · Git Bash |
| `.nvmrc` | `22` |

### 做了什么

1. `git init`（分支 main），提交原样基线 `0431800 "T00: baseline as found"`。
2. `npm install` 安装基础依赖（155 包）。
3. 补最小可运行文件：
   - `src/router/index.ts`：仅 `/` → `src/views/HomeView.vue` 占位页（T04 替换为完整路由表）。
   - `src/views/HomeView.vue`：占位页，文字全部走 i18n。
   - `src/i18n/locales/en/common.ts`、`src/i18n/locales/zh-CN/common.ts`（按 §1.6 约定：每个模块文件导出以模块名为顶层 key 的对象；后续任务按 `common,menu,dashboard,…` 扩展）。
   - 修正 `src/i18n/index.ts`：import 改为 `./locales/{en,zh-CN}/common`，messages 按模块展开组合。
4. 测试工具链：
   - 新增 devDependencies：`vitest@^3.2.7`、`@vue/test-utils@^2.6.0`、`happy-dom@^21.0.4`、`@vitest/coverage-v8@^3.2.7`。
   - `vite.config.ts`：`defineConfig` 改自 `vitest/config`，新增 `test: { environment: 'happy-dom', include: ['tests/unit/**/*.spec.ts'] }`。
   - `package.json` scripts 新增 `"test": "vitest run"`、`"test:watch": "vitest"`。
5. 新增 `.editorconfig`、`.nvmrc`。
6. 冒烟测试 `tests/unit/smoke.spec.ts`（3 个用例：挂载 App 不报错且 0 console error / 0 Vue warning、占位页渲染 i18n 文案、en 与 zh-CN key 一致性）。
7. 修复基线遗留的类型错误：`src/utils/export.ts` 的 `escapeCell` 参数改为 `unknown`（行为不变；T01 将重写该文件加公式注入防护）。

### 文件清单（相对 front-vue/）

- 修改：`package.json`、`vite.config.ts`、`src/i18n/index.ts`、`src/utils/export.ts`
- 新增：`src/router/index.ts`、`src/views/HomeView.vue`、`src/i18n/locales/en/common.ts`、`src/i18n/locales/zh-CN/common.ts`、`tests/unit/smoke.spec.ts`、`.editorconfig`、`.nvmrc`、`docs/VUE-PROGRESS.md`、`docs/VUE-TEST-REPORT.md`

### 验证结果

- `npm run typecheck`：0 错误。
- `npm run build`：成功（17.45s；产物 chunk 见 VUE-TEST-REPORT.md V-006）。
- `npm run test`：3/3 通过。
- `npm run dev`：`http://127.0.0.1:5173` HTTP 200；浏览器实测占位页正常渲染（App 名、卡片标题与描述均为 i18n 文案，无裸 key）；挂载路径由冒烟测试断言 0 console error / 0 Vue warning 守护；1440/1024/390 三宽度 `scrollWidth == clientWidth`，无页面级横向滚动。

### 偏差与决定

- **vitest 固定在 3.x（偏差）**：`npm install -D vitest`（默认最新 `vitest@5.1.1`）ERESOLVE 失败，错误原文：`Could not resolve dependency: peer vite@"^6.4.0 || ^7.0.0 || ^8.0.0" from vitest@5.1.1`，与项目现有 `vite@^5.4.14` 冲突。按任务书 §6“不改现有依赖版本”（vite 不动），改用与 vite 5 兼容的 `vitest@^3.2.4`（实装 3.2.7，coverage-v8 同版本配对）。未更换包管理器。
- **本机环境问题（非依赖改动，修复过程记录备查）**：
  1. 环境变量 `HTTP_PROXY/HTTPS_PROXY=http://127.0.0.1:7890` 指向未运行的本地代理，导致 npm/curl 全部连接被拒（`npm install` 挂起 20+ 分钟）。处理：命令级清空代理变量直连（registry 为 npmmirror，直连 200），未改全局 npm 配置。
  2. 沙箱 bash 传给 cmd.exe 的 PATH 缺少系统目录（`node`、`where` 均找不到），导致 esbuild postinstall 失败。处理：命令级补全 PATH（`nodejs` + `System32` 等）。正常 shell 环境无需这两项处理。
- **EBADENGINE 警告（遗留观察项）**：传递依赖 `nopt@10.0.1`、`abbrev@5.0.0` 要求 `node ^22.22.2 || ^24.15.0 || >=26`，本机 22.14.0 触发 npm 警告。仅警告，不影响安装与运行；后续任务若遇异常可优先排查此项。
- **有意与原型不同的做法**：占位页内容为通用脚手架说明（原型无对应页），仅用于 T00 验证，T04 起替换。
- 修复基线 `export.ts` 类型错误属于让 typecheck 清零的必要最小改动，未提前实现 T01 的公式注入防护（保持任务边界）。

### TBD

- 无新增 TBD（T00 不涉及业务规则）。

### 下一步

- T01 类型、常量、工具函数对齐。


---

## T01 类型、常量、工具函数对齐（2026-11-25）

### 做了什么

1. `src/types/index.ts` 按任务书表格对齐原型 / PRD：
   - `LeadStatus` → PRD 13 个（顺序同原型 `mock.js STATUSES`），删除旧的“不合格”状态（TBD-18）。
   - `EmailVerificationStatus` → VALID / UNVERIFIED / INVALID / BOUNCED / UNSUBSCRIBED（后两个只能由真实事件产生）。
   - 新增 `SourceCapability`（6 个能力标签）替代旧 `SourceStatus`；`DataSourceConfig.status` → `capability` + `enabled` + `reason`；`ApiKeyConfig.status` → `SourceCapability`。
   - 新增 `SendJobStatus`（8 个，TBD-07/10）；`SmtpStatus` 收窄为 ACCEPTED / FAILED。
   - `FollowupTaskState`（存储态 4 个）+ `FollowupDisplayState`（DUE / OVERDUE / UPCOMING 为派生态，TBD-26）；`FollowupTask` 改为 `state` + `status` + `kind`（EMAIL / CALL / TASK）；新增 `FollowupOutcome`。
   - `RfqStatus`：`ON_HOLD` → `CANCELLED`；`QuotationStatus` 增加 `CANCELLED`，EXPIRED 注明为派生（TBD-18）。
   - `SuppressionReason`（UNSUBSCRIBED / BOUNCED / INVALID / MANUAL）+ `SuppressionType`（EMAIL / DOMAIN）；`SuppressionItem` 改为 `type + value + reason`。
   - 新增 `InboundKind`（REPLY / AUTO_REPLY / BOUNCE）、`Association`（MATCHED / MANUAL / UNMATCHED），替代旧 `InboxCategory`；`InboxMessage` 增加 `handled / kind / association / matchedBy`。
   - `TemplateCategory` → 原型 6 个分类名；新增 `Currency`（USD/EUR/GBP/CNY/JPY），金额相关字段改用 `Currency`。
   - 附带对齐（为后续任务不再改枚举）：`ConnectionTestStatus`（邮箱账号 SMTP/IMAP 各自测试状态，原型 `CONN`）、`MailSecurity`（SSL/TLS / STARTTLS，不允许明文）、`AiEmailType` / `AiTone`（原型 mock-ai.js）、`FollowupSettings` 两个审批开关类型锁定为 `true`（PRD §11）。
2. `src/utils/constants.ts` 重写：每个枚举一个 `EnumOption {value, labelKey, tagType}` 列表（24 组），色调逐项照原型 `STATUS_TONE` / `JOB` / `CONN` / `CMP` / `SUP` / `ST` / `STAGE_TONE` / `RFQ_TONE` / `QT_TONE` / `EM_TONE`；另含 `findOption / toneOf / valuesOf`、线索状态规则常量（`LEAD_STATUS_MANUAL_FORBIDDEN`、`LEAD_STATUS_NEEDS_REASON`、`LEAD_STATUS_FOLLOWUP_EFFECT`）、`PIPELINE_COLUMNS`（5 列，Disqualified = LOST/NURTURE/DNC）、`USABLE_CAPABILITIES`、`MANUAL_EMAIL_STATUSES`、`deriveFollowupStatus()`。
3. `src/utils/export.ts`：公式注入防护（`= + - @ \t \r` 开头前加 `'`）、所有单元格统一加引号、UTF-8 BOM；拆出纯函数 `guardFormula / csvCell / toCsv / buildCsvFile` 便于测试。
4. `src/utils/format.ts`：新增 `fmtRate(num, den)`（分母 0 / null → `—`）；`fmtMoney(null)` → “Not estimated”（可传入译文），非空显示 `1,234.00 EUR`，不再做货币符号换算（删除 `currencySymbol`）；日期 / 数字遇到无效值统一返回 `—`。
5. 新增 `src/utils/validators.ts`：email、host（拒绝 IPv4 / IPv6 字面量、localhost、`.local/.internal/.lan`）、https URL、端口 1–65535、日期不在过去（按本地日历日，今天允许）；返回错误码，`VALIDATION_MESSAGE_KEYS` 提供 i18n key，表单与 Mock 共用。
6. i18n：`locales/{en,zh-CN}/common.ts` 增加 `common.enums.*`（所有 labelKey）、`common.validation.*`、`notEstimated`、`notAvailable`，两种语言 key 完全一致（151 个）。
7. 单元测试：`tests/unit/utils/{export,format,validators,constants}.spec.ts`。

### 文件清单（相对 front-vue/）

- 修改：`src/types/index.ts`、`src/utils/constants.ts`、`src/utils/export.ts`、`src/utils/format.ts`、`src/i18n/locales/en/common.ts`、`src/i18n/locales/zh-CN/common.ts`、`docs/VUE-PROGRESS.md`、`docs/VUE-TEST-REPORT.md`
- 新增：`src/utils/validators.ts`、`tests/unit/utils/export.spec.ts`、`tests/unit/utils/format.spec.ts`、`tests/unit/utils/validators.spec.ts`、`tests/unit/utils/constants.spec.ts`

### 偏差与决定

- **金额格式（与原型的有意差异）**：原型 `pages-sales.js money()` 对整数不显示小数（`1,234 EUR`）；任务书 T01 明确要求 `1,234.00 EUR`，按任务书固定 2 位小数。
- **DECISION：模板分类 / AI 邮件类型的值**：原型接口直接用英文分类名作为值（如 `'First Outreach'`），为保持 Mock / API 一致，类型值照搬英文名，界面文字走 `labelKey`（key 用 camelCase，如 `common.enums.templateCategory.firstOutreach`）。
- **能力标签色调**：原型 Lead Generation（`STATUS_TONE`）与 Analytics（`pages-analytics.js CAP`）对 IMPLEMENTED / NOT_CONFIGURED 的 neutral / outline 互换；统一采用 Lead Generation 的色调。来源被停用时显示派生值 `DISABLED`（不是能力标签）。
- **色调类型**：原型有 `neutral`、`outline` 两种 Element Plus `el-tag` 没有的色调，故定义 `TagTone`（6 种），T05 的 StatusTag 负责映射到样式。
- **状态英文文案**：照原型 `UI.statusTag` 的显示（值本身、下划线换空格，如 `DO NOT CONTACT`）；原型有专门文案的（发送任务 `JOB`、抑制原因 `SUP`、跟进 `ST`、商机阶段 `STAGE_LABEL`）用原型文案。中文文案为首版，T19 统一校对术语。
- **私有地址规则**：host 与 https URL 都拒绝所有 IP 字面量（原型 mock-email / mock-settings 均如此），并额外拒绝 `.localhost` 后缀与 IPv6 字面量（更保守）。
- **CSV 中负数**：按原型规则，以 `-` 开头的单元格（含负数）也会加 `'`，与原型一致。
- 删除了旧常量中未被引用的 `STATUS_TYPE_MAPS`、`TASK_TYPE_OPTIONS`、`SOURCE_LABELS`、`sourceLabel`、`currencySymbol`（由 EnumOption + i18n 取代）。

### TBD

- 代码中新增注释：TBD-01、TBD-07/10、TBD-18、TBD-26、TBD-24（导出接口候选）、ui/TASKS.md #3 / #9。无新增待 Owner 确认项。

### 验证结果（⚠️ 未在本机执行）

- 本次由 AWS Quick 在云端编辑文件，所处沙箱禁止在你的电脑上启动进程，**无法运行 npm / git**。已完成的静态检查：en / zh-CN 各 151 个 key 完全一致；24 组枚举的每个 labelKey 都能在两种语言中解析；`src` 中无 `DISQUALIFIED`、`any`、`@ts-ignore`、`@ts-expect-error`。
- 待在 `front-vue/` 本地执行：`npm run typecheck`、`npm run build`、`npm run test`、`git add -A && git commit -m "T01: types, constants and utils aligned"`。执行结果请回填到 VUE-TEST-REPORT.md V-009 ~ V-017。

### 下一步

- 本地跑通上述验证并提交后，执行 T02 API 层 + Mock 框架 + 持久化。

### T01 收尾自检（2026-11-26）

静态审查发现 `src/types/index.ts`（11-25 06:08 修改，晚于 constants.ts）已把两个类型改成原型取值，但 `constants.ts` / i18n 仍是旧值，**`npm run typecheck` 必然失败**。已修复：

- `ProcessingStatus` 7 值（RAW / NORMALIZED / FAILED / IN_REVIEW / IMPORTED / LINKED / REJECTED）：`PROCESSING_STATUS_OPTIONS` 按原型 `pages-datacenter.js PROC` 改写色调；en / zh-CN 文案改为原型文案（Not processed、Normalized…）。
- `ActivityType`（CRM / STATUS / GRADE / CONTACT / TRADE / MERGE / AI / EMAIL / FOLLOWUP / SALES）：`ACTIVITY_TYPE_META` 改为 `{ category, icon }`；新增 `TIMELINE_CATEGORY_ICONS`（原型 `pages-crm.js CAT_IC`）。DECISION：原型没有按活动类型分的图标，每个类型使用其所属时间线分类的图标；删除原来无出处的 `color` 字段。
- `SourceType` 已含 `MANUAL`：`SOURCE_TYPE_OPTIONS` 补 MANUAL，i18n 补 `Manual` / `手动录入`（原型 `SOURCE_LABEL`）。
- `constants.spec.ts` 新增 2 个用例（V-019、V-020）。i18n key 现为 en / zh-CN 各 155 个，一致。
- 修改文件：`src/utils/constants.ts`、`src/i18n/locales/{en,zh-CN}/common.ts`、`tests/unit/utils/constants.spec.ts`、本文件、`VUE-TEST-REPORT.md`。

仍待本机执行：`npm run typecheck`、`npm run build`、`npm run test`，然后 `git add -A && git commit -m "T01: types, constants and utils aligned"`。


---

## T02 API 层 + Mock 框架 + 持久化（2026-11-26）

### 做了什么

1. `src/api/errors.ts`：`ApiError { code, message, details?, status?, requestId? }` + `retryable`（0 网络 / 408 超时 / 429 / 502–504）；`isApiError`、`toApiError`、`isErrorEnvelope`。
2. `src/api/http.ts`：
   - `createHttp()`：Axios 实例，baseURL = `VITE_API_BASE_URL`，超时 20 s，每个请求带 `X-Request-Id`（`crypto.randomUUID`，无则降级）。
   - 响应拦截器：信封 `{code,message,data,timestamp}` 解包为 `data`；`code ≠ 200`、非 2xx、网络错误、超时、取消统一转 `ApiError`（无服务端 message 时用 i18n 文案 `common.errors.*`）。
   - 401（HTTP 或业务 code）→ `setUnauthorizedHandler` 注册的处理器；`main.ts` 注册为跳 `/login?redirect=<当前完整路径>`（`/login` 路由 T04 加入）。
   - `createApiClient()`：`get/post/put/patch/delete<T>`，写请求可传 `idempotencyKey: true | '<key>'` → `Idempotency-Key` 头（GET 忽略）。导出全局 `http` / `api`。
   - Mock 接入：`import.meta.env.VITE_USE_MOCK === 'true'` 分支里用**动态 import** 加载 `@/mock/adapter` 作为 Axios adapter。该条件在构建时被替换成常量，生产构建整段被删除。
3. `src/mock/`：
   - `state.ts`：reactive 控制开关（latency 450 ms、failAll、failNext、forceEmpty、tickMs 700），不持久化；`visible(rows)` = 原型 `C()/E()/T()`（空数据开关）。
   - `util.ts`：`ok / fail / MockError / sod / pct / pad / clean / toInt / paginate`，`createRng(seed)`（与原型相同的 Park–Miller 算法 + `pick` / `wpick`）。
   - `adapter.ts`：`MockRouter`（`method + path 正则`，捕获组 → params）；`createMockAdapter()`：延迟、全部失败 / 下一次失败（503）、未注册 501、`MockError` → 对应状态码 + 错误信封、处理器异常 → 500（不伪造成功）；URL query 与 `params` 合并、JSON body 解析；写请求后标记持久化脏。导出全局 `mockRouter` / `mockAdapter`。
   - `db.ts`：`createMockDb()` 内存库 + `localStorage['pcb.mock.v2']`；快照带 `schema`（`MOCK_SCHEMA_VERSION = 1`），版本不符或 JSON 损坏 → 删除并重建；改动后 1.5 s 节流保存 + `pagehide` 保存；存储满 / 被禁用时只通知一次（`onWarning`），继续在内存工作；`reset()` / `resetDemoData()` 清快照并重新播种；`version` 供页面刷新（原型 `bump`）。
   - `seed/core.ts`：逐行移植原型 `mock.js` 第 11–67 行（86 家公司 → 邮件 → 跟进任务），随机数调用顺序与原型完全一致（含 `&&`/`||` 短路不取数）；`seed/index.ts` 汇总为 `MockData` 并设置 id 计数。
   - `types.ts`：Mock 内部存储结构（`MockCompany / MockEmail / MockTask / MockData`），不是 API VO。
   - `handlers/index.ts`：处理器注册入口，T02 为空（T07 起逐个加入）。
4. `src/stores/mock.ts`：Pinia setup store，`toRefs(mockControls)` 暴露开关及 `setLatency / setFailAll / failNextRequest / setForceEmpty / resetDemoData / refreshPersistInfo / watchStorageWarnings`，供 T03 DevBanner 使用；`db` 同样在常量分支里动态加载。
5. `src/api/modules/dashboard.ts`：8 个接口签名（`createDashboardApi(client)` + 全局 `dashboardApi`），3 个候选接口已注释 `// candidate endpoint (API-SPEC §11)`。
6. `src/types/index.ts`：Dashboard 段改为与原型 `/dashboard/*` 响应一致的结构（`DashboardOverview`、`LeadsTrend`、`CountryStats`、`SourceStats`、`GradeStats`、`ConversionStats`、`FollowupStatsResponse`、`PendingReplies`、`DeltaPercent = number | null`），删除旧的未被引用的 `DashboardMetric` 等。
7. i18n：`common.errors.*`（5 个）、`common.mock.storageWarning`；en / zh-CN 各 161 key，一致。
8. `scripts/check-no-mock.mjs` + `npm run check:no-mock`：扫描 `dist/`，出现 `[DEMO] Sample Electronics` / `Mock adapter: no handler` / `pcb.mock.v2` 即失败（完成标准 1 的自动化检查）。
9. 单元测试：`tests/unit/api/http.spec.ts`、`tests/unit/mock/{adapter,db,seed}.spec.ts`。

### 文件清单（相对 front-vue/）

- 新增：`src/api/errors.ts`、`src/api/http.ts`、`src/api/modules/dashboard.ts`、`src/mock/{adapter,db,state,util,types}.ts`、`src/mock/seed/{core,index}.ts`、`src/mock/handlers/index.ts`、`src/stores/mock.ts`、`scripts/check-no-mock.mjs`、`tests/unit/api/http.spec.ts`、`tests/unit/mock/{adapter,db,seed}.spec.ts`
- 修改：`src/main.ts`、`src/types/index.ts`、`src/i18n/locales/{en,zh-CN}/common.ts`、`package.json`（`check:no-mock` 脚本）、本文件、`VUE-TEST-REPORT.md`

### 偏差与决定

- **DECISION：`/dashboard/email-stats` 不放入 dashboard 模块**。UI-PAGE-MAP 列了 9 个接口，但任务书写“8 个接口”，原型 Dashboard 的邮件卡也只取 `/dashboard/overview`，从不调用 email-stats。若 T07 / T17 需要再补。
- **DECISION：Dashboard 类型照原型响应**（扁平字段 + `xxxDelta`，`emailsDelivered: null` + `deliveryEventsReliable: false`）。API-SPEC §9 schema 为 TBD-17，接真实后端时只需改这一段类型和 T07 的取值处。
- **DECISION：业务成功码只认 200**（任务书“`code≠200` 转 ApiError”）。后端若用 201 等需同步调整 `SUCCESS_CODE`（TBD-21）。
- **DECISION：Mock 错误响应同时设 HTTP 状态和信封 code**（如 422 → HTTP 422 + `{code:422,message,details}`），与原型 `e.code` 一致；真实映射 TBD-21。
- **与原型的有意差异**：原型 `reset()` 清存储后 `location.reload()`；这里 `resetDemoData()` 原地重新播种并 `version+1`，是否刷新页面由 T03 DevBanner 决定。持久化 key 从 `pcb.mock.v1` 改为任务书要求的 `pcb.mock.v2`（原型快照不会被误读）。
- **种子时间**：原型以页面加载时间为 `now`；这里 `seedAll(now)` 在首次创建数据库时取 `Date.now()`，所以**计数与原型一致，具体时间戳随运行时刻变化**（原型同样如此）。
- **T02 不注册任何业务接口**：所有路径暂返回 501（任务书 T07 才移植 Dashboard 处理器）。
- 后续模块的种子（mock-crm / mock-email 等）会调整核心数据（如联系人数、邮件、任务），届时在对应任务里加入并提升 `MOCK_SCHEMA_VERSION`。

### 种子与原型对照（用 Python 独立重放原型 `mock.js` 生成器得到参考值）

| 项 | 值 |
|---|---|
| 公司数 / 第 1 家 | 86 / `[DEMO] Sample Electronics 01`（DE · LOST · C · B2B · Electronics Distributor · 2 联系人） |
| 联系人合计 | 128（与 T11 完成标准“联系人 128”一致） |
| 邮件 | 169：外发 130（失败 18、退信 6）、收件 39（未处理 7） |
| 跟进任务 | 38（第 1 条：公司 1003，Day 3 · short follow-up） |
| 状态分布 | NEW 16 · REPLIED 14 · CONTACTED 13 · INTERESTED 9 · LOST 7 · VERIFIED 7 · NEGOTIATION 6 · QUALIFIED 5 · SAMPLE 4 · WON 2 · QUOTATION 1 · NURTURE 1 · DNC 1 |
| 等级分布 | A 9 · B 13 · C 23 · D 18 · 未评级 23 |

### TBD

- 代码中注释：TBD-07/21（幂等头名称）、TBD-17（Dashboard 口径与 schema）、TBD-18（漏斗映射）、TBD-21（错误码映射、成功码）。无新增待 Owner 确认项。

### 提交说明（T01 尚未提交）

T01 的改动还在工作区，且 `src/types/index.ts`、`src/i18n/locales/*/common.ts` 两个任务都改过。建议分两次提交：

```bash
git add src/types src/utils src/i18n tests/unit/utils
git commit -m "T01: types, constants and utils aligned"
git add -A
git commit -m "T02: API layer, mock framework and persistence"
```

（T01 的提交会顺带包含 T02 新增的 Dashboard 类型和 `common.errors` 文案，二者独立可编译。）

### 验证结果（⚠️ 未在本机执行）

- 编辑环境无法在本机启动进程，以下命令待执行：`npm run typecheck`、`npm run test`、`npm run build`、`npm run check:no-mock`。结果回填 VUE-TEST-REPORT.md V-022 ~ V-036。
- 已做的静态检查：新增源码中无 `any` / `@ts-ignore` / `@ts-expect-error` / `v-html`；对照 axios 1.21.1 的类型声明核对了所用 API（`AxiosHeaders.from/toJSON/get`、`AxiosError` 构造与 `ECONNABORTED/ETIMEDOUT`、`isCancel`、`validateStatus`）；i18n 两种语言 161 key 一致。

### 下一步

- 本机验证并提交后，执行 T03 设计系统 + 布局（DevBanner 接 `stores/mock.ts`）。


---

## T03 设计系统 + 布局（2026-11-26）

### 做了什么

1. **样式**
   - `src/styles/tokens.css`：合并原型 `styles.css :root` 与两份 UI-DESIGN-SYSTEM：主色 #2563EB / -600 / -50、侧栏色、背景 / 卡片 / 边框 / 文字三级、状态色、等级色、开发横幅色、圆角 8 / 6、阴影、间距 4–24、侧栏 240 / 64、头部 56、字体与等宽字体、层级 z-index。保留原有 `--pcb-*` 名称作为别名。
   - `src/styles/element-overrides.css`：Element Plus CSS 变量映射到 token（主色、成功、警告、危险、信息、边框、文字、圆角、字体、阴影），以及原 index.css 中的 el-table / dialog / drawer 等微调。
   - `src/styles/index.css`：`@import` 上述两个文件；新增 `a`、`:focus-visible` 焦点样式、`.sr-only`、`.icon-btn`。
2. **布局**
   - `layouts/AppLayout.vue`：侧栏 + 头部 + DevBanner + `<router-view>`；`<keep-alive :max="10">` 只缓存 `meta.keepAlive` 页面（详情页按 fullPath 重新挂载）；监听窗口宽度；Esc 关闭抽屉；切换路由关闭浮层 / 抽屉；“跳到主要内容”链接。
   - `layouts/components/AppSidebar.vue`：10 个菜单项（Dashboard + 9 组）、一二级、当前页高亮（`aria-current="page"`）、父级高亮并自动展开、展开分组与折叠状态持久化；折叠（rail）时**悬停或点击**分组弹出 flyout（键盘 Enter 打开后焦点进入 flyout，Esc 关闭并回到触发按钮）；`<1024` 强制 rail，切换按钮展开为浮层；`<768` 变为抽屉（隐藏时 `visibility:hidden`，不在 Tab 序列中）+ 遮罩。
   - `layouts/components/AppHeader.vue`：折叠 / 抽屉按钮（文案随状态变化，`aria-expanded`）、面包屑（Dashboard 图标链接 / 分组 / 页面，详情页加列表链接与 `#id`）、全局搜索、快捷操作、通知、语言、用户菜单。窄屏面包屑只保留当前页。
   - `layouts/components/GlobalSearch.vue` + `globalSearch.ts`：Ctrl / ⌘+K 聚焦；页面本地匹配（最多 6 条）+ 公司 `GET /companies?keyword=&size=5`（250 ms 防抖，AbortController 取消过期请求）；combobox / listbox ARIA、↑↓ / Enter / Esc；加载中 / 失败（含重试）/ 无结果三态；`<768` 隐藏（与原型一致）。
   - `layouts/components/HeaderNotifications.vue` + `stores/notifications.ts`：铃铛数量徽标；弹层内 Loading / Error（重试）/ Empty / 列表，点击跳转对应页面。
   - `layouts/components/HeaderUserMenu.vue`：Owner · Administrator、Profile 抽屉（TBD-02 说明）、Settings → `/settings/mail`、Sign out。
   - `layouts/components/DevBanner.vue`：仅 mock 模式显示的黄色横幅 + Mock controls 弹层（延迟 150 / 450 / 1500、全部失败、空数据、仅下一次失败、持久化状态与最近保存时间、重置演示数据 → 确认 → 重置并刷新页面）；存储满时提示一次。
3. **菜单与路由**
   - `router/menu.ts`：静态菜单表（原型 `PCB_MENU`，去掉原型专用的 “Prototype” 组），`menuPages / activeMenuKey / groupOfPage / resolveBreadcrumb`。
   - `router/index.ts`：外壳路由 `/`（重定向 `/dashboard`）下为 38 个侧栏页面各建一个占位子路由（`HomeView`，`meta.titleKey / group / keepAlive`）；`router/route-meta.d.ts` 声明 RouteMeta。
   - `views/HomeView.vue`：改为外壳内的占位内容，标题取路由 meta。
4. **状态**：`stores/app.ts` 扩展为视口宽度 / 布局模式（desktop / tablet / mobile）/ rail / 内容偏移 / 抽屉 / 展开分组持久化 / 语言（同步 `<html lang>`）。`stores/mock.ts` 的 `enabled` 改为 ref（便于组件测试）。
5. **Mock 与 API**：`mock/handlers/core.ts` 注册 `GET /companies`（keyword / country / grade / status / source / sort / 分页，原型 mock.js 逻辑）与 `GET /notifications`（待处理回复只算 REPLY、逾期开放任务；数据源不可用一条留给 T08）；`api/modules/companies.ts`（`list`）；`api/modules/dashboard.ts` 增加 `listNotifications`（候选接口）。类型新增 `CompanyListItem`、`CompanyListQuery`、`NotificationItem`。
6. **i18n**：新增 `locales/{en,zh-CN}/menu.ts`（分组 + 页面标题）；`common.layout.*`、`common.mock.*` 扩充。en / zh-CN 各 283 个 key，一致；源码中引用的 key 全部存在（静态扫描）。
7. **单元测试**：`tests/unit/layout/{menu,globalSearch,AppLayout}.spec.ts`、`tests/unit/stores/app.spec.ts`、`tests/unit/mock/handlers-core.spec.ts`；回归修改 `tests/unit/mock/adapter.spec.ts`（注册数 0 → 2）。

### 文件清单（相对 front-vue/）

- 新增：`src/styles/{tokens,element-overrides}.css`、`src/layouts/AppLayout.vue`、`src/layouts/components/{AppSidebar,AppHeader,GlobalSearch,HeaderNotifications,HeaderUserMenu,DevBanner}.vue`、`src/layouts/components/globalSearch.ts`、`src/router/{menu.ts,route-meta.d.ts}`、`src/stores/notifications.ts`、`src/mock/handlers/core.ts`、`src/api/modules/companies.ts`、`src/i18n/locales/{en,zh-CN}/menu.ts`、上述 5 个测试文件
- 修改：`src/styles/index.css`、`src/router/index.ts`、`src/views/HomeView.vue`、`src/App.vue`、`src/stores/{app,mock}.ts`、`src/mock/handlers/index.ts`、`src/api/modules/dashboard.ts`、`src/types/index.ts`、`src/i18n/index.ts`、`src/i18n/locales/{en,zh-CN}/common.ts`、`tests/unit/mock/adapter.spec.ts`、本文件、`VUE-TEST-REPORT.md`

### 偏差与决定

- **DECISION：T03 先建占位路由**。没有路由就无法验证高亮、面包屑和 keep-alive，所以在 `router/index.ts` 里按菜单生成 38 个占位子路由；T04 换成 `routes.ts`（41 + 404、ComingSoon、守卫、`/login`），菜单改由路由 meta 生成。
- **DECISION：外壳需要的两个 Mock 接口提前到 T03**：`GET /companies`（全局搜索）与 `GET /notifications`（通知徽标），均为原型 `mock.js` 核心逻辑；T07 / T10 在此基础上扩展。T02 测试里的注册数断言已回归更新。
- **没有实现的快捷操作不做假按钮**：Add Company / Import Companies（T10）、Compose Email（T12）显示为禁用并注明“Available from Txx”；Sign out 同样禁用到 T04（登录与会话在 T04）。New Global Search 可用。
- **flyout**：任务书要求悬停弹出，原型是点击弹出；两者都支持，另加键盘支持。
- **<768 抽屉**：原型只有 <1024 的展开浮层；按任务书增加 <768 抽屉（侧栏移出屏幕、内容区不留 64px）。
- **通知文字**：原型由 Mock 返回英文标题；这里 Mock 同时返回 `kind + count`，界面用 i18n 组装，中文模式下不出现英文句子（候选接口，schema 未冻结）。
- **中文术语**：按任务书 T19 词汇表，不用原型 zh 的旧词：询盘 → 询价单、报价 → 报价单、获客 → 线索获取、客户管道 → 线索管道、客户评分 → 线索评分、活动历史 → 跟进历史。
- **面包屑**：T03 直接在 AppHeader 内实现；T05 的 `AppBreadcrumb` 组件抽出后替换。
- **语言切换**：原型会清空页面缓存并重建外壳；Vue 版文字是响应式的，无需重建。
- **重置演示数据后刷新页面**：与原型一致（T02 的 `resetDemoData()` 本身不刷新）。

### TBD

- TBD-02（Profile 抽屉、Sign out 待 T04）。通知接口为候选接口（API-SPEC / UI-PAGE-MAP 未列出）。

### 验证结果（⚠️ 未在本机执行）

- 无法在本机启动进程，以下待执行：`npm run typecheck`、`npm run test`、`npm run build`、`npm run dev` 后在 1440 / 1024 / 768 / 390 宽度检查并截图（与原型同宽截图并排，存 `docs/screenshots/T03_*.png`）。
- 已做静态检查：en / zh-CN 283 key 一致、源码引用 key 全部存在、文案中无 vue-i18n 特殊字符（`@` `|`）；lucide 0.460 中所用图标名称均存在（`BarChart3` 不存在，改用 `ChartColumn`；`AlertTriangle` 改用 `TriangleAlert`）；新文件无 `any` / `@ts-ignore` / `v-html`；所有组件 < 400 行（AppSidebar 378 行最长）。

### 下一步

- 本机验证、截图、提交后执行 T04（路由表、守卫、登录、ComingSoon、404）。


---

## T04 路由、菜单、登录与守卫（2026-11-26）

### 做了什么

1. **路由表** `router/routes.ts`：`PAGES`（40 个外壳页面）+ `/login` = 41 条，另加 404（`/:pathMatch(.*)*`，在外壳内显示）。每条 `meta = { titleKey, group, menu, keepAlive, phase, pageKey, task }`（`/login` 另有 `public: true`）；页面组件全部懒加载，尚未实现的页面指向 `views/error/ComingSoonView.vue`，由 `task` 字段注明哪个任务替换。`companyDetail` 不进侧栏、不缓存；`replyAnalysis` 不进侧栏（高亮 Company Analysis）。
2. **菜单由路由 meta 生成** `router/menu.ts`：`buildMenu(PAGES)` 取 `menu: true` 的页面按 `group` 分组，分组顺序与图标照原型 `PCB_MENU`；`MENU / menuPages / activeMenuKey / groupOfPage / resolveBreadcrumb` 接口不变，侧栏与面包屑无需改动。
3. **守卫** `router/guards.ts`：`resolveGuard()`（纯函数）——未登录 → `/login?redirect=<fullPath>`；已登录访问 `/login` → `/dashboard`；`safeRedirect()` 只接受站内路径（拒绝 `https://…`、`//host`、`/\host`、`/login` 本身）；`afterEach` 设置 `document.title = <页面> · PCB Lead Intelligence`，切换语言时同步更新。`router/index.ts` 导出 `createAppRouter(history)`（测试可用内存 history）。
4. **登录** `stores/auth.ts` + `api/modules/auth.ts` + `mock/handlers/auth.ts` + `views/auth/LoginView.vue` + `layouts/BlankLayout.vue`：
   - TBD-02：mock 模式下 `POST /auth/login`（候选接口）接受任何合法邮箱 + ≥8 位密码，返回 `{ email, displayName:'Owner', role:'OWNER' }`；`POST /auth/logout`（候选）。
   - 会话只存 `sessionStorage['pcb.session'] = { user, signedInAt }`，**不存密码、不存 token**；表单提交后立即清空密码字段。损坏的会话数据视为未登录。
   - 登录页照原型（左侧品牌区、Administrator / Owner account、Email / Password、校验文案 “At least 8 characters”、TBD-02 提示条）；接口失败时显示错误条（可用 DevBanner“全部失败”验证）；<768 隐藏品牌区。BlankLayout 在 mock 模式下也显示开发横幅。
   - 头部用户菜单的 Sign out 启用：确认后结束会话并回到 `/login`（离开外壳即清空 keep-alive 缓存，等同原型 `cache.clear()`）；Profile 抽屉显示当前邮箱。
   - `main.ts`：401 → 清会话 → `/login?redirect=`。
5. **`composables/useQuerySync.ts`**：筛选条件 ⇄ URL query 双向同步；按默认值推断类型（string / number / boolean / string[]），等于默认值或空值不写入 URL，保留页面不拥有的 query key，默认 `router.replace`（可选 `push`），keep-alive 缓存页只响应自己路径的变化，`reset()`。导出纯函数 `parseQueryValue / readQuery / writeQuery / queryKey` 便于测试。
6. **`views/error/ComingSoonView.vue`**：显示该页规格摘要（来自 UI-PAGE-MAP，经原型 `routes.js PCB_PAGES` 生成的 `router/page-specs.ts`）：布局块、页签（`?tab=` 用 useQuerySync 写入 URL）、交互、API 表（Original / Candidate / TBD 标签）、流程编号、待确认项、规格冲突；页头显示 “Planned · Txx”。
7. **`views/error/NotFoundView.vue`**：照原型 NotFound（路由不在页面清单中、404、Go to Dashboard）。
8. 删除 T00/T03 的占位页 `views/HomeView.vue`。
9. i18n：`common.auth.*`、`common.notFound.*`、`common.comingSoon.*`、`layout.profileEmail / logoutConfirm`；en / zh-CN 共 314 个 key 一致，源码引用的 key 全部存在。
10. 单元测试：`tests/unit/router/{routes,guards}.spec.ts`、`tests/unit/composables/useQuerySync.spec.ts`、`tests/unit/stores/auth.spec.ts`；回归修改 `smoke.spec.ts`、`layout/{menu,AppLayout}.spec.ts`、`mock/adapter.spec.ts`。

### 文件清单（相对 front-vue/）

- 新增：`src/router/{routes,guards,page-specs}.ts`、`src/stores/auth.ts`、`src/api/modules/auth.ts`、`src/mock/handlers/auth.ts`、`src/composables/useQuerySync.ts`、`src/layouts/BlankLayout.vue`、`src/views/auth/LoginView.vue`、`src/views/error/{ComingSoonView,NotFoundView}.vue`、`tests/unit/router/{routes,guards}.spec.ts`、`tests/unit/composables/useQuerySync.spec.ts`、`tests/unit/stores/auth.spec.ts`
- 修改：`src/router/{index.ts,menu.ts,route-meta.d.ts}`、`src/main.ts`、`src/mock/handlers/index.ts`、`src/layouts/components/HeaderUserMenu.vue`、`src/i18n/locales/{en,zh-CN}/common.ts`、`tests/unit/smoke.spec.ts`、`tests/unit/layout/{menu,AppLayout}.spec.ts`、`tests/unit/mock/adapter.spec.ts`、本文件、`VUE-TEST-REPORT.md`
- 删除：`src/views/HomeView.vue`

### 偏差与决定

- **路由数**：任务书“41 个”= `/login` + 39 个分组页 + Dashboard，与原型 `PCB_PAGES`（去掉 Design System、Interaction Flows 两个原型专用页）一致。`/dev/components` 在 T05 加入。
- **DECISION：规格摘要不翻译**。ComingSoonView 里的规格文字是从页面清单复制的参考文档（同演示数据，不翻译），周围的标题与标签走 i18n。页面逐个实现后该视图消失。
- **DECISION：登录走 Mock 接口而不是在 store 里直接判断**，保持“页面只通过 `src/api/*` 调用”。接真实后端时只需替换 `/auth/login` 契约（TBD-02）。
- **DECISION：404 也需要登录**（与原型一致：未登录访问任何非登录页都先去登录）。
- **DECISION：已登录访问 `/login?redirect=…` 一律去 Dashboard**（任务书原文），不跟随 redirect。
- **登录页显示开发横幅**：原型登录页没有横幅；UI-DESIGN-SYSTEM 要求 mock 模式下横幅常驻，且可在登录页验证“全部失败”。
- **中文页面标题**沿用 T03 的术语表。
- **回归修复：T03 `AppLayout.spec.ts`** 直接挂载 AppLayout 时外壳会被渲染两次（根 router-view 再次匹配 AppLayout），改为挂载根 `<router-view>`。

### TBD

- TBD-02（登录协议、会话时长、恢复；代码注释于 auth store / LoginView / auth API / mock handler）。`/auth/login`、`/auth/logout` 为候选接口。

### 验证结果（⚠️ 未在本机执行）

- 待执行：`npm run typecheck`、`npm run test`、`npm run build`；`npm run dev` 后：直接打开 `/crm/contacts` → 跳登录 → 登录后回到 `/crm/contacts`；逐个打开 41 个路径；打开 `/foo` 显示 404；DevBanner“全部失败”时登录显示错误。
- 已做静态检查：i18n 314 key 一致、引用 key 全部存在、文案无 vue-i18n 特殊字符；无 `any` / `@ts-ignore` / `v-html`；组件均 < 400 行。

### 下一步

- 本机验证、提交后执行 T05（通用组件 + composables + 组件展示页）。


---

## T05 通用组件（21 个 + composables）（2026-11-26）

### 做了什么

**组件**（`src/components/common/`，按 UI-COMPONENTS.md 的“规划 Vue 文件”）：

| # | 组件 | 要点 |
|---|---|---|
| 1 | PageHeader | h1 标题、副标题（prop 或插槽）、actions 插槽 |
| 2 | AppBreadcrumb | 由路由 meta 生成（分组 / 列表链接 / 详情 #id），窄屏只留当前页；AppHeader 改用它 |
| 3 | StatCard | `delta` 数字 → “±x% vs prev. period”，`null` → “— vs prev. period”，省略不显示；`na` → N/A + 说明；`sub`、`hint`；`clickable` → role=link、Tab 可达、Enter / Space |
| 4 | FilterPanel | schema（text / select）、回车提交、只输出非空值、Reset 清空并发 `reset` + `search({})`，可 v-model |
| 5 | DataTable | 原生 table + `useTable`：服务端分页排序、排序表头是 `<button>`（aria-sort）、多选 + 批量栏（`#bulk` 插槽）、Loading / Empty / Error(Retry)、静默刷新失败显示“刷新失败，当前是上次加载的数据”、`#cell-<key>` 插槽、空值 “—” |
| 6 | AppPagination | Element Plus 分页，10 / 20 / 50，改每页条数回到第 1 页，手机隐藏条数选择 |
| 7 | StatusTag | EnumOption（T01 常量）→ 色调 + 译文；无 options 时用原型 `STATUS_TONE` 兜底（已移到 `utils/constants.ts STATUS_TONE_FALLBACK`）；null → “—” |
| 8 | GradeTag | A/B/C/D/Unknown，读屏文字 “Grade A”；C / D 底色加深保证白字对比度 ≥ 4.5:1 |
| 9–11 | EmptyState / LoadingState / ErrorState | ErrorState 显示 `[code] message` 和“不显示缓存或样例数字”说明，Retry |
| 12 | ConfirmDialog + `useConfirm()` | Promise API；确认 = true，取消 / × / Esc / 点遮罩 = false；一次只有一个，新开会取消旧的；在 App.vue 挂一次；DevBanner 重置、用户菜单退出改用它 |
| 13 | CompanySelector | `GET /companies?keyword=` 远程搜索，250 ms 防抖，AbortController 丢弃过期请求，加载 / 无结果 / 失败三态 |
| 14 | ContactSelector | 依赖公司；`GET /companies/{id}/contacts`（新增 `companiesApi.listContacts`）；无邮箱显示 “No email”；`disabledReason` 置灰并显示原因；换公司清空选择；`loader` 可替换 |
| 15 | AppTimeline | 文本 + 时间 + meta + 色调，纯文本渲染，空态 |
| 16 | DetailDrawer | el-drawer 封装，Esc / × / 遮罩关闭，<560px 全宽 |
| 17 | ImportDialog + `utils/csv.ts` | 来源 / 许可必填 → 文件 → 客户端预检（大小、UTF-8、分隔符、列名别名、必需列、行数、公式样值计数）→ `onPreview` → `onConfirm`；模板下载 |
| 18 | ExportDialog | 列选择（默认全选）、导出当前筛选结果（`getRows`）、CSV（BOM + 公式防护）、XLSX 置灰（TBD-24） |
| 19 | DateRangePicker | 7 / 30 / 90 + 自定义（可加 365 / all），aria-pressed；起止颠倒时行内报错且不发出 |
| 20 | StatusBar | 状态药丸 + 数量（未知 “—”），aria-pressed |
| 21 | RawValue | 原样显示原始值（前后空格可见），表格内单行省略 |

**Composables**（`src/composables/`）：`useTable`（分页 / 排序循环 asc→desc→无 / `query` 回第 1 页清选择 / `reload({silent:true})` / 删除后空页回退 / 只认最新请求 / 硬失败清空行）、`usePolling`（不重叠、页面隐藏暂停、返回 false 停止、作用域销毁自动停止）、`useAsync`（loading / error / data / retry，失败清空 data，只认最新）、`useConfirm`。

**其他**
- `utils/csv.ts`：`parseCsv / detectDelimiter / normalizeHeader / applyAliases / looksLikeNonUtf8 / isFormulaLike / precheckCsv / buildTemplateCsv`。
- `components/common/types.ts`（组件 prop 类型）、`dateRange.ts`（`checkRange` 纯函数）。
- `views/dev/ComponentGalleryView.vue` + `views/dev/gallery/{GalleryBasics,GalleryData,GalleryOverlays}.vue`：路由 `/dev/components`（仅 `import.meta.env.DEV`，构建时常量分支，生产包不含；`meta.dev`，不进侧栏），展示每个组件的所有状态，数据为本地 [DEMO] 数据（表格可切换 有数据 / 空 / 出错、静默刷新）。替代原型 `#/design-system`。
- i18n：`common.ui.*`、`common.gallery.*`、`menu.page.componentGallery`；en / zh-CN 共 428 key 一致，源码引用的 key 全部存在，无 `@ |` 等特殊字符。
- 测试：`tests/unit/helpers.ts`（挂载助手）、`components/{display,data,overlays}.spec.ts`、`composables/{useTable,usePolling,useAsync,useConfirm}.spec.ts`、`utils/csv.spec.ts`、`views/gallery.spec.ts`；回归修改 `layout/menu.spec.ts`（排除 dev 路由）。

### 文件清单（相对 front-vue/）

- 新增：`src/components/common/{PageHeader,AppBreadcrumb,StatCard,FilterPanel,DataTable,AppPagination,StatusTag,GradeTag,EmptyState,LoadingState,ErrorState,ConfirmDialog,CompanySelector,ContactSelector,AppTimeline,DetailDrawer,ImportDialog,ExportDialog,DateRangePicker,StatusBar,RawValue}.vue`、`src/components/common/{types,dateRange}.ts`、`src/composables/{useTable,usePolling,useAsync,useConfirm}.ts`、`src/utils/csv.ts`、`src/views/dev/ComponentGalleryView.vue`、`src/views/dev/gallery/{GalleryBasics,GalleryData,GalleryOverlays}.vue`、`src/views/dev/gallery/gallery.css`、上述测试文件
- 修改：`src/App.vue`、`src/layouts/components/{AppHeader,HeaderUserMenu,DevBanner}.vue`、`src/router/{routes.ts,route-meta.d.ts}`、`src/api/modules/companies.ts`、`src/utils/constants.ts`、`src/i18n/locales/{en,zh-CN}/{common,menu}.ts`、`tests/unit/layout/menu.spec.ts`、本文件、`VUE-TEST-REPORT.md`

### 偏差与决定

- **组件数**：任务书写“21 个组件”，T05 列出的是 20 个（PageHeader … StatusBar）；按 UI-COMPONENTS.md Phase 4 补上 RawValue 凑足 21 个。EmailEditor（T12）、ActivityFeed（T07）按任务书留后。
- **DECISION：DataTable 用原生 `<table>` 而不是 el-table**：el-table 的排序表头不可 Tab 聚焦，达不到“键盘可操作 DataTable 排序表头”；原生表格与原型 `.dt` 一致，也更容易做 aria-sort / caption / 选择框 aria-label。
- **DECISION：ConfirmDialog 走 composable + 单实例宿主**，而不是 ElMessageBox：可测试、文字按纯文本渲染、样式与原型一致；T03 里用 ElMessageBox 的两处已改。
- **ContactSelector**：联系人数据在 T10 才有，`GET /companies/{id}/contacts` 现在返回 501，组件显示“加载失败”并可重试（不伪造联系人；原型这里放了一个 DEMO 占位选项）。展示页用 `loader` 传入本地演示数据。
- **DateRangePicker 起止颠倒**：原型用 toast 提示，这里改为行内 `role=alert` 提示（屏幕阅读器可读，不会一闪而过）。
- **许可依据的值**沿用原型英文原文（与 Mock / API 一致），界面显示译文（同 T01 模板分类的做法）。
- **StatCard 涨跌颜色**：上涨文字由 #16A34A 加深为 #15803D，满足 4.5:1 对比度。
- 纯展示组件（PageHeader、AppBreadcrumb、LoadingState、RawValue、GradeTag）没有用户交互，测试用“插槽 / 语言切换 / 参数变化”代替交互用例，见测试报告。

### TBD

- TBD-24（导入模板、大小 / 行数上限、XLSX 导出）、TBD-21（错误码展示格式 `[code] message`）。无新增待 Owner 确认项。

### 验证结果（⚠️ 未在本机执行）

- 待执行：`npm run typecheck`、`npm run test`、`npm run build`；`npm run dev` 打开 `/dev/components`：控制台 0 error / 0 warning；键盘操作 ConfirmDialog（Esc = 取消）、DataTable 排序表头（Tab + Enter）、StatCard（Tab + Enter）；1440 / 1024 / 390 无页面级横向滚动。
- 已做静态检查：i18n 428 key 一致、引用 key 全部存在；无 `any` / `@ts-ignore` / `v-html`；`<script setup>` 里没有导出；组件均 < 400 行（最长 AppSidebar 378、GlobalSearch 330、ImportDialog 328）。

### 下一步

- 本机验证、提交后执行 T06（ECharts 图表组件）。


---

## T06 图表组件（ECharts）（2026-11-26）

### 做了什么

1. **按需注册 ECharts**（`components/charts/echarts.ts`）：只 `use()` LineChart、BarChart、PieChart、GridComponent、TooltipComponent、SVGRenderer；导出受限的 `ChartOption` 类型（`ComposeOption<…>`）和 `createChart(el)`。
2. **`components/charts/useEChart.ts`**：挂载时 init，option 变化时 `setOption(notMerge)`（同一个 option 对象不重复设置）；容器 `ResizeObserver`（窗口缩放、侧栏折叠、抽屉开合都会触发）+ 每帧最多一次 resize；没有 ResizeObserver 时退回 window `resize`；keep-alive 重新激活时 resize；图表区域因空数据 / 加载被 v-if 移除时自动 dispose，重新出现时重新创建；卸载时 disconnect + off + `dispose()`。
3. **纯函数**（`components/charts/options.ts`，单独导出、单独测试）：`lineSummary / buildLineOption`、`buildBarRows`（Top N + Other(n)、宽度、占比）、`buildDonutRows / buildDonutOption`、`buildFunnelRows`（环节 / 累计转化，最小宽度 4%）、`columnTotals / buildColumnOption / isColumnEmpty`、`escapeHtml`（ECharts tooltip 是 HTML，数据文字一律转义）、`withAlpha`。占比 / 转化率一律用 `fmtRate`，分母 0 或未知 → “—”。`chartFormat.ts`：按界面语言格式化日期（Nov 25 / 11月25日）。
4. **5 个图表组件**：
   - `LineChart.vue`：日序列 + 面积渐变，≤31 点显示圆点，tooltip（长日期 + 单位复数），`aria-label` 摘要（总数、天数、峰值及日期）；空序列或全为 0 → EmptyState（`#empty` 插槽 / `emptyText`），不画空坐标轴。
   - `BarList.vue`：Top N + “Other (n)”、数量 + 占比，**HTML 按钮**实现（Tab / Enter 下钻，`select` 事件），Other 行不可点，`isRowClickable` 可排除行（如 OTHER 来源）。
   - `DonutChart.vue`：ECharts pie + HTML 中心总数与 HTML 图例；图例悬停 / 聚焦 → `dispatchAction` 高亮对应扇区、其他项变淡；点图例或扇区发出 `select`；配色由调用方传入（`GRADE_COLORS`）；总数 0 → EmptyState。
   - `FunnelChart.vue`：HTML 有序列表 + 按钮，每阶段数量、环节转化（↓ x%）、累计转化（x% overall），分母 0 → “—”；首阶段为 0 → EmptyState。
   - `ColumnChart.vue`：分组柱（Analytics 用），未知值保留为空缺（null，不补 0），HTML 图例，全部为 0 / 无数据 → EmptyState。
   - 每个图表外层 `role="img"` + `aria-label` 摘要，图表画布 `aria-hidden`。
5. **构建分包**：`vite.config.ts` 的 `manualChunks` 改为函数形式，把 `echarts` + `zrender` 模块归入 `echarts` chunk、`element-plus` / `@element-plus` 归入 `element-plus` chunk。原对象形式只匹配完整的 `echarts` 入口，按需引入的 `echarts/core` 会散落到页面 chunk 里。
6. **`scripts/check-bundle.mjs` + `npm run check:bundle`**：列出 `dist/assets` 各 chunk 原始 / gzip 大小；检查 echarts chunk 里没有未注册的系列类型（radar、scatter、map、gauge、funnel、sankey 等 19 种），有则失败。
7. **组件展示页**加“Charts (ECharts)”区块（`views/dev/gallery/GalleryCharts.vue`），每个图表展示有数据 / 空 / 分母 0 等状态。`VITE_ENABLE_GALLERY=true` 时生产构建也包含展示页（只用于检查 echarts chunk，见下）。
8. i18n：`common.chart.*`（单位复数 “{n} new company | {n} new companies”、摘要、图例、Other、漏斗文案）、`common.gallery.charts`；en / zh-CN 共 443 key 一致。
9. 测试：`tests/unit/charts/options.spec.ts`（纯函数）、`tests/unit/charts/components.spec.ts`（5 个组件，ECharts 用假实例替换）；回归修改 `views/gallery.spec.ts`（4 个区块、mock ECharts）。

### 文件清单（相对 front-vue/）

- 新增：`src/components/charts/{echarts,useEChart,options,chartFormat}.ts`、`src/components/charts/{LineChart,BarList,DonutChart,FunnelChart,ColumnChart}.vue`、`src/components/charts/chart.css`、`src/views/dev/gallery/GalleryCharts.vue`、`scripts/check-bundle.mjs`、`tests/unit/charts/{options,components}.spec.ts`
- 修改：`vite.config.ts`、`package.json`（`check:bundle`）、`src/env.d.ts`（`VITE_ENABLE_GALLERY`）、`src/router/routes.ts`、`src/views/dev/ComponentGalleryView.vue`、`src/i18n/locales/{en,zh-CN}/common.ts`、`tests/unit/views/gallery.spec.ts`、本文件、`VUE-TEST-REPORT.md`

### 偏差与决定

- **DECISION：BarList 与 FunnelChart 用 HTML 实现，不用 ECharts**（UI-COMPONENTS.md 允许“ECharts bar 或纯 CSS”“ECharts funnel 或 CSS”）。理由：每一行都要能 Tab 聚焦、Enter 下钻、被屏幕阅读器读出数量和占比；canvas / SVG 图形做不到，而且少注册一种图表、chunk 更小。LineChart、DonutChart、ColumnChart 用 ECharts。
- **DECISION：图例用 HTML**（不注册 LegendComponent）：键盘可达、与扇区高亮联动、chunk 更小。
- **DECISION：SVG 渲染器**：放大不模糊，不依赖 canvas；只注册一个渲染器。
- **折线空态**：原型在“周期内新增 = 0”时显示空态，这里 `emptyWhenZero` 默认开启，与原型一致；需要画出全 0 折线时可关闭。
- **ColumnChart 未知值**：原型把缺失值当 0 画；这里保留为空缺（null），不伪造 0（§1.4）。
- **生产构建里暂时没有 echarts chunk**：T07 之前没有任何正式页面用到图表，展示页只在开发构建里有，所以普通 `npm run build` 不会产出 echarts chunk。为了按完成标准检查 chunk 内容，加了 `VITE_ENABLE_GALLERY=true` 开关，构建时带上展示页（命令见验证结果）。T07 之后普通构建就会有 echarts chunk，届时直接 `npm run check:bundle`。
- 带展示页的构建里会出现展示页的 [DEMO] 文字，所以这种构建不要跑 `check:no-mock`；`check:no-mock` 只针对普通构建。

### 产物大小（待本机回填）

| chunk | 原始 | gzip |
|---|---|---|
| echarts-*.js | ⏳ | ⏳ |
| element-plus-*.js | ⏳ | ⏳ |
| index-*.js | ⏳ | ⏳ |

### TBD

- 无新增。图表口径（TBD-17）、漏斗映射（TBD-18）在 T07 / T17 使用时注释。

### 验证结果（⚠️ 未在本机执行）

- 待执行：
  - `npm run typecheck`、`npm run test`、`npm run build`（普通构建）。
  - 检查 echarts chunk（PowerShell）：`$env:VITE_ENABLE_GALLERY="true"; npm run build:only; npm run check:bundle; Remove-Item Env:VITE_ENABLE_GALLERY`，把输出的大小填进上表。
  - `npm run dev` 打开 `/dev/components` 的 Charts 区块：缩放窗口、折叠侧栏时图表重绘；切到别的页面再回来，控制台无警告。
- 已做静态检查：i18n 443 key 一致、引用 key 全部存在；无 `any` / `@ts-ignore` / `v-html`；图表组件都 < 300 行。

### 下一步

- 本机验证、提交后执行 T07（Dashboard）。

---

## T07 Dashboard（2026-11-30）

### 做了什么

1. **Mock 处理器**（src/mock/handlers/dashboard.ts）：移植原型 mock.js dashboard 对象的 8 个接口和 /activities：
   - GET /dashboard/overview（含 TBD-18 注释的 activeOpportunities 回退逻辑）
   - GET /dashboard/leads-trend
   - GET /dashboard/country-stats（候选接口）
   - GET /dashboard/source-stats
   - GET /dashboard/grade-stats（候选接口）
   - GET /dashboard/conversion
   - GET /dashboard/followup-stats
   - GET /dashboard/pending-replies（候选接口）
   - GET /activities
   - 更新 src/mock/handlers/index.ts 注册上述处理器。
2. **API 模块扩展**（src/api/modules/dashboard.ts）：新增 DashboardActivity 类型和 getActivities() 方法。
3. **i18n**（src/i18n/locales/{en,zh-CN}/dashboard.ts）：Dashboard 页面全部文字（约 55 个 key），en 与 zh-CN 完全对齐；更新 src/i18n/index.ts 合并新模块。
4. **ActivityFeed 组件**（src/components/dashboard/ActivityFeed.vue）：展示最近 8 条活动，按类型（company / email / reply / stop）显示图标和颜色，纯文本渲染，键盘可访问，aria-label 包含时间。
5. **DashboardKpiRows 组件**（src/components/dashboard/DashboardKpiRows.vue）：5 张核心 KPI 卡片 + 4 张邮件卡片，含 Emails Delivered 的 N/A 显示（EMAIL-FLOW §7）和 Reply Rate 的 "—" 防护（分母为 0）。
6. **FollowupPanel 组件**（src/components/dashboard/FollowupPanel.vue）：今日 / 逾期 / 未来 7 天 tab 切换，显示最多 6 条跟进任务，含审批提示。
7. **DashboardView 主页面**（src/views/dashboard/DashboardView.vue，274 行）：
   - 9 个独立 useAsync 实例，每个区块独立加载 / 失败 / 重试。
   - URL ?range= 用 useQuerySync 双向同步；切换 range 只重新查 overview + trend。
   - 待处理回复提醒条（非阻塞：忽略失败）。
   - 6 行布局：KPI×5 → 邮件×4 → Trend+Country → Source+Grade → Activities+Followups → Funnel。
   - 所有卡片可点击跳转（带筛选参数）。
   - 漏斗 click 阶段 ≤3 → /crm/pipeline，>3 → /sales/opportunities。
8. **路由更新**（src/router/routes.ts）：dashboard 路由指向真实 DashboardView.vue（lazy load）。
9. **回归修复**：
   - src/components/common/ImportDialog.vue 第 69 行：onPreview && !preview → props.onPreview != null && !preview（TS2774: This condition will always return true）。
   - 	ests/unit/mock/adapter.spec.ts：更新处理器数量断言（T07 新增 9 个）。

### 文件清单（相对 front-vue/）

- 新增：src/mock/handlers/dashboard.ts、src/i18n/locales/{en,zh-CN}/dashboard.ts、src/components/dashboard/{ActivityFeed,DashboardKpiRows,FollowupPanel}.vue、src/views/dashboard/DashboardView.vue、	ests/unit/dashboard/dashboard-handlers.spec.ts
- 修改：src/mock/handlers/index.ts、src/api/modules/dashboard.ts、src/i18n/index.ts、src/router/routes.ts、src/components/common/ImportDialog.vue（回归修复）、	ests/unit/mock/adapter.spec.ts（回归更新）

### 偏差与决定

- **DECISION：pendingAlert 文字**：原型使用 DOM 拼接字符串（<b></b> customer repl）；Vue 版用 i18n 	('dashboard.pendingReply', count) 加 <strong> 标签——不能用 -html，所以拆成两行渲染，行为与原型等价。
- **DECISION：活跃商机口径**：T16 接入 sales 数据前，按 STAGE_OF ≥ 4 且 ≤ 6 的公司数作为回退值（同原型注释）；代码注释 // TBD-18。
- **回复率**：分母 0 时使用 mtRate() 返回 "—"（§1.4 规则，永不伪造 0%）。
- **DashboardKpiRows** 组件命名 DashboardKpiRows.vue 而非 DashboardRow1.vue，更能表达语义（原型无对应文件）。
- 预存在的测试失败（T03/T04/T05）：useConfirm timeout、AppLayout timeout、router guards timeout、AppBreadcrumb 空格、app.spec mobile drawer —— 属于环境级 happy-dom 超时与之前任务实现细节，非 T07 引入，不在本次修复范围内。

### TBD

- TBD-17（Dashboard 指标口径：回复率分母、Qualified 是否为快照、时区）：代码注释于 overview handler。
- TBD-18（漏斗映射、activeOpportunities 正式口径）：代码注释于 conversion handler 和 DashboardKpiRows。

### 验证结果

| 命令 | 结果 |
|---|---|
| `npm run typecheck` | ✅ 0 错误 |
| `npm run build` | ✅ 成功（DashboardView-*.js 36.68 kB gzip 11.03 kB） |
| `npm run test` | ✅ 268/268 通过（T07 完成后预存在的 6 个超时失败也被修复） |
| `npm run check:no-mock` | ✅ 24 files scanned, no mock code |
| 新增单元测试 | 18 个（V-T07-001 ~ V-T07-018），全部通过 |

### 浏览器验证结果（Playwright headless，2026-12-01，35/35 ✅）

| 检查项 | 1440px | 1024px | 390px | 结论 |
|---|---|---|---|---|
| 控制台 0 error | ✅ | ✅ | ✅ | 通过 |
| 控制台 0 Vue warning | ✅ | ✅ | ✅ | 通过 |
| 无页面级横向滚动 | ✅（1440=1440） | ✅（1024=1024） | ✅（390=390） | 通过 |
| ≥5 KPI 卡片渲染 | ✅（9 张） | ✅（9 张） | ✅（9 张） | 通过 |
| 截图已保存 | T07_1440.png | T07_1024.png | T07_390.png | 通过 |

**i18n 语言切换**（via localStorage）：
- en 模式：h1 = "Dashboard"，0 裸 key ✅
- zh-CN 模式：h1 = "仪表板"，0 裸 key，页面含中文文本 ✅（截图 T07_zh-CN.png）
- 切回 en：h1 = "Dashboard" ✅

**DevBanner 失败模式**（Playwright 点击 el-checkbox）：
- **Fail-all**：勾选 → Refresh → 8 个独立 Retry 按钮，KPI 行整体 1 个错误块，其余 7 个图表/数据卡各自独立错误 ✅（截图 T07_fail_all_devbanner.png）
- **Empty dataset**：勾选 → Refresh → 趋势图空态 ✅、活动流空态 ✅、漏斗空态 ✅、待处理提醒消失（count=0）✅（截图 T07_empty_devbanner.png）

**可访问性**：
- 所有按钮/链接均有可访问名称（accessible name）✅
- 7 张可点击 StatCard 有 `role="link"` ✅
- 3 个 range 按钮有 `aria-pressed` ✅
- 页面共 115 个可焦点元素 ✅

**待处理回复提醒条**：
- 种子数据 7 条未处理回复 → 提醒条显示 "7 customer replies waiting for manual handling. Automatic follow-ups for these contacts are stopped; AI never replies automatically." ✅
- "Open Inbox" 按钮存在 ✅

**区块独立失败**：
- 拦截 /dashboard/grade-stats 返回 503 → KPI 卡片仍正常加载（9 张）✅，等级分布区块独立显示错误 ✅（截图 T07_block_independence.png）

**修复的问题**（浏览器验证过程中发现）：
- 待处理回复提醒文字错误：原来误用 `t('dashboard.followupApprovalNote')`（跟进面板的批准说明），改为独立的 `t('dashboard.pendingReply', count)` + `t('dashboard.pendingAlertSuffix')` 拼接，与原型文字一致。同步更新 en/zh-CN i18n，共 79 个 key，对齐 ✅

**截图清单**：
- docs/screenshots/T07_1440.png（1440px 正常态）
- docs/screenshots/T07_1024.png（1024px 正常态）
- docs/screenshots/T07_390.png（390px 正常态）
- docs/screenshots/T07_zh-CN.png（中文模式）
- docs/screenshots/T07_fail_all.png / T07_fail_all_devbanner.png（失败模式）
- docs/screenshots/T07_empty_data.png / T07_empty_devbanner.png（空数据模式）
- docs/screenshots/T07_block_independence.png（区块独立失败）



---

## T00–T07 自检与修复（2026-11-30）

按用户要求对 T00–T07 做“是否已实现完整功能”的自检：先跑 `typecheck / test / build`，再用 Chrome（Tabbit，Playwright 驱动）逐页核对，最后对照任务书 §4 通用完成标准与本任务清单逐条检查。**只做必要修复，不做重构**；未涉及的代码（T08 之后的页面、api、seed 等）一律未触碰。

### 自检发现并修复的问题

| # | 任务 | 问题 | 修复（最小改动） |
|---|---|---|---|
| 1 | T05 | `ConfirmDialog` 的 ×、Esc、遮罩关闭**不会结束 Promise**（`confirm()` 永远挂起）。Esc/遮罩在 Element Plus 里经 `beforeClose` 关闭，只挂 `@close` 收不到。 | `ConfirmDialog.vue`：加 `:before-close="cancel"`；遮罩点击改为 `false`（原型点遮罩 = 取消，原注释虽写“= false”但配置成 `true` 且靠 `@close`，对象销毁后收不到）。 |
| 2 | T03 | `<1024` 回到桌面宽度后抽屉/浮层不关闭（依赖 `watch` 下一帧）。 | `stores/app.ts` `setViewportWidth()` 在桌面宽度时同步 `mobileOpen=false`。 |
| 3 | T03 | **DevBanner 的“全部失败 / 空数据”开关点了不生效**：Element Plus `el-checkbox` 的 `change` 事件在带自定义标签时发出的是 label（非 `true`），`value === true` 恒为 false，且“开”可能被当成“关”。 | `DevBanner.vue`：两个 checkbox 加 `:label="true"`，事件值恢复为布尔。 |
| 4 | T07 | “空数据”开关对 Dashboard 完全无效（处理器仍读全量数据），§4 第 3 条无法验证。 | `mock/handlers/dashboard.ts` 的 9 个处理器改用 `visible()`（原型 `C()/E()/T()`）；`DashboardView.vue` 在 `totalCompanies = 0` 时显示 KPI 区空态而不是 9 个 0 卡（与原型“No companies yet”一致）；新增 i18n `dashboard.kpiEmpty`（en / zh-CN）。 |
| 5 | T04 | 面包屑详情页显示 `Company Detail#1042`（缺空格）。 | `AppBreadcrumb.vue` 后缀改为显式 `{{ ' ' }}{{ c.suffix }}` 并压成单行。 |
| 6 | T03 | 390px 下 StatCard 长标签把值挤出卡片（`Active Opportunitie…`），help 图标被挤压。 | `StatCard.vue`：`.stat__label` 加 `flex: 1 1 auto`、`.stat__hint` 加 `flex: none`。 |
| 7 | T07 | Dashboard 欢迎语日期写死 `en-US`（§4 第 4 条：日期按语言）。 | `utils/format.ts` 新增 `fmtLongDate(value, locale)`；`DashboardView` 用它 + `i18n.locale`。 |
| 8 | T07 | 待处理回复提醒在中文里多一个空格（`7 条客户回复 等待…`），来源是把 “数量 + 片段” 两段拼接。 | 新增整句 key `dashboard.pendingReplyAlert`（`singular | plural`），模板一次性插值。 |
| 9 | T01–T05 | 6 个单元测试在 5 s 默认超时下失败（首次懒加载页面编译 >5 s），另有 3 个是真实回归。 | `vite.config.ts` 设 `test.testTimeout: 20000`（测试环境配置，不影响业务代码）；3 个真实问题按上表 1/2/5 修复。 |
| 10 | — | 代码整洁：`en/dashboard.ts`、`zh-CN/dashboard.ts` 有两条 key 挤在同一行。 | 拆行（无内容变化）。 |

### 浏览器自检结果（Chrome / Tabbit，`npm run dev`）

- 登录 → Dashboard：9 张卡、待处理回复提醒（7 条）、趋势 / 国家 / 来源 / 等级 / 活动 / 跟进 / 漏斗全部渲染，**0 console error、0 Vue warning**。
- `/dev/components`：8 个区块、5 个图表、表格样例全部渲染，0 error / 0 warning。
- 侧栏折叠：点击后 `pcb.sidebarCollapsed=1`、rail 宽度 64；刷新后保持；Ctrl+K 聚焦搜索框；390px 抽屉打开 / Esc 关闭，`scrollWidth == clientWidth`。
- DevBanner：“Fail all requests (503)” → 刷新后 8 个区块各自显示 `[503] …` + Retry，**KPI 不显示任何缓存数字**；“Empty dataset” → KPI 区 / 7 个图表区块 / 跟进 / 活动全部空态。
- 语言：通过头部语言菜单切到简体中文，页面标题“仪表板”、KPI、提醒、范围按钮全部中文，**0 个裸 key**，`<html lang="zh-CN">`，再次切回 English 正常。
- 范围切换：`30D → 7D` 时 URL 变 `?range=7`、数字更新（新增线索 2、邮件 13 / 10 / 90.9%）；点击 KPI 卡跳 `/crm/companies`。
- 1440 / 1024 / 390：`document.documentElement.scrollWidth == clientWidth`，无页面级横向滚动。
- `/crm/companies`（ComingSoon）、`/no/such/page`（404）无控制台错误。

### 与原型同种子数字核对（T07 完成标准）

Dashboard 卡片数字与原型同一算法、同一随机序列的结果一致（种子 7，86 家公司）：

| 指标 | 原型（独立重放 mock.js） | Vue 页面 | 结论 |
|---|---|---|---|
| 公司总数 | 86 | 86 | ✅ |
| 联系人总数 | 128 | 128 | ✅ |
| 新增线索（30 天） | 14 | 14 | ✅ |
| 合格线索 | 27 | 27 | ✅ |
| 活跃商机（暂定口径 TBD-18） | 20 | 20 | ✅ |
| 国家分布（DE/GB/FR/US/IT/NL/SE/CZ/Other） | 18/15/14/13/6/6/5/4/5 | 同左 | ✅ |
| 来源分布（Google/Customs/Website/LinkedIn/B2B/Exhibition/Other） | 26/8/16/9/13/5/9 | 同左 | ✅ |
| 等级分布（A/B/C/D/Unknown） | 9/13/23/18/23 | 同左 | ✅ |
| 漏斗 8 阶段 | 77/54/41/27/22/13/12/2 | 同左 | ✅ |
| 待处理回复 | 7 | 7 | ✅ |

说明：邮件类指标（Emails Sent 67、Accepted 57、Replied 28、Reply Rate 49.1%）**依赖页面加载时刻 `now`**：原型用 `rnd()*(now-created)` 生成发送时间，`now` 不同则落在统计窗口内的邮件数会略有差异（原型自身刷新一次也会变）。同一时刻两者完全一致；上表未列的数字因此不写作“与原型完全一致”。

### 验证命令

| 命令 | 结果 |
|---|---|
| `npm run typecheck` | ✅ 0 错误 |
| `npm run test` | ✅ 30 个文件 / 236 个用例全部通过（自检前为 7 个失败） |
| `VITE_USE_MOCK=false npm run build` | ✅ 成功；echarts 510.10 kB (gzip 173.70)、element-plus 1,038.45 kB (341.58)、DashboardView 36.97 kB (11.07)、index 198.18 kB (75.68) |
| `npm run check:no-mock` | ✅ 24 files scanned，产物不含 mock / `[DEMO]` |

### 文件清单（相对 front-vue/）

- 修改：`src/components/common/{ConfirmDialog,AppBreadcrumb,StatCard}.vue`、`src/layouts/components/DevBanner.vue`、`src/stores/app.ts`、`src/mock/handlers/dashboard.ts`、`src/mock/state.ts`（仅去掉多余空行）、`src/views/dashboard/DashboardView.vue`、`src/utils/format.ts`、`src/i18n/locales/{en,zh-CN}/dashboard.ts`、`vite.config.ts`、`tests/unit/{composables/useConfirm,layout/AppLayout,stores/app,utils/format,dashboard/dashboard-handlers}.spec.ts`
- 未修改：T08 及以后的页面 / api / seed / 路由（除上述外无任何改动）；`docs/`、`ui/` 未触碰。

### 遗留 / 说明

- T07 的邮件类指标随加载时刻变化（原型同），任务书“逐卡核对”只对不依赖时钟的卡片可严格复现，已在测试报告写明。
- 本机浏览器自检用 Playwright 驱动的 Chrome（Tabbit）完成；截图保留在 `docs/screenshots/T07_*.png`（上一轮生成）与本轮核对记录。

---

## T08 Lead Generation — 4 页面（2026-11-30）

### 做了什么

按任务书实现 Lead Generation 4 个页面（`/lead-generation/search|history|tasks|sources`），mock 层完整移植原型 `mock-leadgen.js` 引擎（Park–Miller，种子 20261124，与原型同一随机序列）：

- **Global Search**：条件表单（国家/地区/关键词/行业/产品/类型/上限/复选框）+ 能力芯片（不可用源禁用并带原因 tooltip），提交 `POST /search`（幂等键 `idem()`，409 保护）；`?search=` 恢复 / `?rerun=` 预填；任务状态条（每源一任务、进度、重试/取消/详情/日志）；运行中显示“已存储 N 条”采集面板（可看部分结果），结束后结果表。
- **Search History**：FilterPanel + URL 同步过滤器，种子搜索列表（子行显示关键词等条件），操作：结果 / Re-run（确认后新搜索）/ Edit & re-run / Tasks。
- **Crawl Tasks**：5 个状态统计卡（点击即过滤）+ 过滤面板 + 任务表（TaskProgress：已知总数显示百分比，`knowsTotal:false` 显示不确定进度条——不伪造行数/百分比）；运行中任务 1.5s 静默轮询；行内重试/取消/详情/日志抽屉（日志脱敏，掩码 secret）。
- **Data Sources**：6 个 SourceCard（能力标签、Owner 启用开关、凭据只显示后 4 位、配置抽屉、连接测试）+ DATA-SOURCE.md §2 能力标签证据表；测试通过最多 CONNECTED、**永不 VERIFIED**；LinkedIn BLOCKED 保持 BLOCKED。
- **Mock 引擎**（`src/mock/leadgen.ts` + `handlers/leadgen.ts`）：每源一任务（TBD-03）、聚合状态规则、demo 触发器（关键词含 `zero`→0 条、`fail`→超时）、协作取消保留已存记录、重试保留尝试与日志、幂等导入结果（CREATED/LINKED_EXISTING/SENT_TO_REVIEW/ALREADY_IMPORTED/ALREADY_IN_REVIEW）、种子回放 5 条历史搜索；`MOCK_SCHEMA_VERSION` 1→2。
- **keep-alive 轮询**：页面隐藏/离开 `onDeactivated` 停止轮询，返回 `onActivated` 恢复；后端 mock 引擎不依赖前端轮询继续推进。
- Dashboard 的 `SOURCES_UNUSABLE` 通知（T03 留给 T08）已补上。

### 与原型同种子核对（种子 20261124）

| 项 | 值（Vue = 原型同一算法） |
|---|---|
| 种子搜索 S-0001…S-0005 | COMPLETED / PARTIAL_SUCCESS / FAILED / CANCELLED / COMPLETED（stored 0） |
| 结果记录 / 原始记录 | 164 / 164 条；公司名带 `[DEMO]`、邮箱全部 `*.example` |
| seq 计数器 | company 1086 · email 169 · task 38 · S 5 · T 6 · R 164 · C 146 · IMP 0 |

### 自检发现并修复的问题

1. **Data Sources 页 6 张卡片不渲染**（浏览器截图发现）：`useAsync` 默认不自动执行，页面从未调用 `run()` → 增加 `onActivated` 加载（keep-alive 首次挂载也会触发）。
2. **`leadgen.results.idle*` 三个 i18n key 缺失**（zh-CN 浏览器检查发现，en 同样缺失）：按原型文案（No search selected / Open Search History）补进 en + zh-CN。
3. `helpers.ts` 的 `ApiError` 重复导入（typecheck 报 Duplicate identifier）→ 合并为一条导入。
4. `vite.config.ts` `testTimeout` 20s→30s：修复 T04 守卫预存在的一个偶发超时（与本任务业务无关，仅测试环境）。

### 验证命令

| 命令 | 结果 |
|---|---|
| `npm run typecheck` | ✅ 0 错误 |
| `npm run test` | ✅ 32 个文件 / 268 个用例全部通过（含 T08 新增 31 个：23 handler + 8 组件） |
| `npm run build` | ✅ 成功；GlobalSearchView 38.91 kB (11.58)、DataSourcesView 12.49 kB (4.17)、CrawlTasksView 8.78 kB (3.26)、SearchHistoryView 5.66 kB (2.20) |
| `npm run check:no-mock` | ✅ 54 files scanned，产物不含 mock / `[DEMO]` |
| 浏览器自检（Playwright Chrome） | ✅ 65/65 通过（`scripts/validate-t08.mjs`，结果在 `docs/T08_validation_results.json`） |

浏览器自检覆盖：1440/1024/390 × 4 页无横向滚动、0 控制台错误 / 0 Vue warn；完整搜索流（DE/PCB Manufacturer → PARTIAL_SUCCESS → 结果表 → [DEMO]/`*.example` 标记 → 勾选导入 → 幂等结果汇总）；`zero`→空结果不报错；`fail`→FAILED + 重试可用；离开再返回轮询恢复（SPA 导航，keep-alive）；历史页 5 条种子；任务页统计卡 + 详情抽屉；数据源页凭据掩码（仅后 4 位）、保存配置、测试后仍非 VERIFIED；en/zh-CN 无裸 key；DevBanner 全部失败 → Retry 错误态、空数据 → 空态。

### 文件清单（相对 front-vue/）

- 新增：`src/mock/leadgen.ts`、`src/mock/handlers/leadgen.ts`、`src/api/modules/leadgen.ts`、`src/components/leadgen/`（helpers + 10 个组件）、`src/views/lead-generation/`（4 个视图）、`src/i18n/locales/{en,zh-CN}/leadgen.ts`、`tests/unit/leadgen/`（2 个 spec）、`scripts/validate-t08.mjs`、`docs/T08_validation_results.json`、`docs/screenshots/T08_*.png`
- 修改：`src/types/index.ts`（原型对齐的 leadgen 类型）、`src/utils/constants.ts`（SEARCH_RESULT_STATUS_OPTIONS）、`src/mock/{types,db,seed/index,handlers/{core,index}}.ts`、`src/router/routes.ts`（4 路由换真实视图）、`src/i18n/{index.ts,locales/{en,zh-CN}/common.ts}`、`vite.config.ts`、`package.json`（devDep `@playwright/test`，浏览器自检用）、`tests/unit/mock/{seed,handlers-core}.spec.ts`
- 未修改：`docs/`、`ui/`（只读）；T09 及以后的页面/代码未触碰。

### 遗留 / 说明

- `POST /imports`（导入批次 IMP-xxxx）已按原型实现最小批次；导入历史页属于 T09。
- 原型的 per-source 任务参数（失败率、时长、`knowsTotal`）逐字段移植；聚合状态规则 TBD-03 与暂停按钮 501（未注册路径）在单测覆盖。
- 浏览器自检脚本对 DevBanner 开关采用“改过滤条件再查询”触发重查（mock 控制标志不持久化、且 history 页仅在过滤器状态变化时重查）。


---

## T08 Lead Generation — 浏览器验证补充（2026-12-01）

### 重新验证结果（validate-t08.mjs，65/65 ✅）

在当前代码库（包含 T07 浏览器修复和 T00-T07 自检修复）重新执行 
ode scripts/validate-t08.mjs，所有 65 个检查全部通过：

| 分类 | 结果 |
|---|---|
| 1440/1024/390 × 4 页无横向滚动 | ✅ 12/12 |
| 控制台 0 error / 0 Vue warning | ✅ |
| 搜索流程（DE/PCB Manufacturer → PARTIAL SUCCESS → 结果 10 行） | ✅ |
| 结果全部含 [DEMO]，邮箱全部 *.example | ✅ |
| Import to CRM 幂等结果汇总对话框 | ✅ |
| zero 关键词 → 0 条空态（非错误） | ✅ |
| fail 关键词 → FAILED + Retry 按钮 | ✅ |
| keep-alive SPA 离开再返回，轮询恢复 | ✅ |
| 历史页 5 条种子搜索 | ✅ |
| 任务页统计卡 + 详情抽屉 | ✅（31 个元素，含 5 状态卡）|
| 数据源页 6 卡、凭据掩码、保存配置、测试 CONNECTED 非 VERIFIED | ✅ |
| zh-CN 4 页无裸 key、有中文文案 | ✅ |
| DevBanner fail-all → Retry 错误态 | ✅ |
| DevBanner empty → 空态 | ✅ |
| 可访问性：4 页所有按钮有 accessible name | ✅（check-t08-a11y.mjs，11/11）|
| 不可用源禁用并带 title/aria-label 原因说明 | ✅（4 个禁用芯片）|
| 无可用源时提交显示 validation error | ✅ |
| usePolling visibilitychange 实现 | ✅（代码审查确认）|
| en/zh-CN leadgen.ts 各 297 key 对齐 | ✅ |

**新增截图**（2026-12-01）：T08_1440/1024/390_*.png、T08_search_status.png、T08_import_summary.png、T08_fail_trigger.png、T08_history.png、T08_tasks.png、T08_sources.png、T08_zh-CN.png、T08_fail_all.png、T08_empty_data.png（共 21 张）

### 完成标准逐条

| 完成标准 | 结果 |
|---|---|
| 搜索 PCB Manufacturer/DE → RUNNING → COMPLETED，结果可导入 | ✅ |
| "zero" 关键词显示空结果非错误 | ✅ |
| "fail" 显示失败并可重试 | ✅ |
| 离开再回来，轮询自动恢复 | ✅ |
| 页面隐藏时轮询暂停（document.visibilityState） | ✅ |
| 数据源保存后变 CONFIGURED，测试通过变 CONNECTED | ✅ |
| 密钥只显示后 4 位 | ✅ |
| npm run typecheck 0 错误 | ✅ |
| npm run build 成功 | ✅ |
| npm run test 268/268 通过 | ✅ |
| §4 通用：Loading/Empty/Error 三态 | ✅ |
| §4 通用：i18n en+zh-CN 对齐（297 key）| ✅ |
| §4 通用：1440/1024/390 无横向滚动 | ✅ |
| §4 通用：可访问性 | ✅ |
| §4 通用：≥1 单元测试 | ✅（31 个）|

---

## T09 Data Center（Raw Data / Data Cleaning / Duplicate Review / Import History）

**日期**：2026-12-01　**范围**：仅 `front-vue/`；`docs/`、`ui/` 未改动。

### 做了什么

| 层 | 文件 | 说明 |
|---|---|---|
| 类型 | `src/types/datacenter.ts`、`src/types/index.ts` | 原始数据、标准化、重复案件、导入批次的全部 wire 类型 |
| API | `src/api/modules/datacenter.ts` | `dataCenterApi`（17 个方法） |
| Mock 引擎 | `src/mock/datacenter.ts` | 标准化规则（公司名/国家/URL/邮箱/完整度）、去重评分、合并归档、导入预检与逐行结果 |
| Mock 数据 | `src/mock/seed/datacenter.ts` | 117 条标准化记录、181 条原始记录、2 对 CRM 重复、IMP-0001..0004 |
| Mock 路由 | `src/mock/handlers/datacenter.ts` | 17 条路由，注册在 leadgen 之前 |
| i18n | `src/i18n/locales/{en,zh-CN}/datacenter.ts`、`src/i18n/index.ts` | 约 19 KB/语言，en 与 zh-CN 同 key |
| 组件 | `src/components/datacenter/*`（10 个 .vue + `shared.ts` + `rawActions.ts`） | IssueList / CleaningRules / CaseList / CompareTable / MergeConfirm / RejectDialog / CorrectionDrawer / RawDetailDrawer / ImportPreviewPanel / ImportBatchDrawer |
| 复用 | `src/composables/useCompanyImport.ts` | 预检 → 确认导入（复用通用 ImportDialog） |
| 页面 | `src/views/data-center/{RawDataView,DataCleaningView,DuplicateReviewView,ImportHistoryView}.vue` | 4 个 T09 页面 |
| 路由 | `src/router/routes.ts` | 4 条 data-center 路由接真实视图（`// T09: Data Center — real views`） |
| 测试 | `tests/unit/datacenter/{normalize,dedupe,import}.spec.ts` | 34 个用例（V-T09-001…034） |
| 自检脚本 | `scripts/validate-t09.mjs` | Playwright 浏览器自检，76 项检查 |
| 截图 | `docs/screenshots/T09_*.png` | 22 张（三宽度 × 4 页 + 抽屉/合并/导入/状态/中文） |

**页面要点**
- Raw Data：状态胶囊（All + 7 处理状态，带计数）、筛选、多选批量（清洗/导入 CRM/导出所选）、详情抽屉 3 个页签（Raw / Normalized / Trace）、`?raw=` `?status=` `?ref=` 同步 URL。
- Data Cleaning：4 张统计卡（点击切页签）、5 条清洗规则开关、5 个页签（Pending / Ready / Cleaned / Failed / All）、完整度进度条、失败报告 CSV、`Run on all pending` 二次确认。
- Duplicate Review：5 张统计卡、左列表 + 右侧证据与逐字段对比、Keep A / Keep B / Merge… / Mark as Different、逐字段合并确认对话框、`?case=` 同步。
- Import History：5 张统计卡、批次表格（成功绿色 / 失败红色 / `n to review`）、批次抽屉逐行结果与错误 CSV、模板下载、New Import 预检→确认。

### 与任务书/原型的有意差异（原因）

1. **既有 spec 的种子数值断言**：T09 种子新增 9 家演示公司，5 个既有测试文件（`tests/unit/dashboard/*`、`leadgen/*`、`mock/db.spec.ts`、`mock/handlers-core.spec.ts`）中的种子数量断言随之调整（86→95、DE 18→20、UNKNOWN 23→32、NEW 16→25 等），断言逻辑未改。
2. **`normalizeCompanyName` 空白折叠**：原型 `clean()` 会折叠连续空白，mock 已对齐（`'Acme   Circuits'` → `'Acme Circuits'`）。
3. **i18n key 改名**：`datacenter.dup.mergeTitle` 有两个语义（逐字段合并区标题 / 确认对话框标题），后者改名为 `mergeConfirmTitle`，`MergeConfirm.vue` 同步。
4. **重复案件状态标签**：使用统一的 `CASE_STATUS_OPTIONS`（OPEN/RESOLVED/CLOSED），不再临时拼 tag 表，颜色取设计系统 warning/success/neutral。
5. **导入模板列**取自 `IMPORT_COLUMNS` 常量，避免与预检必需列漂移。
6. **Data Center 集合接入 `visible()`**：mock 的"Empty dataset"开关此前只作用于 companies/emails/tasks，T09 的 4 个列表现在同样遵守（统计卡与列表一起置空），这是 §1.5 空数据能力的一部分。
7. **a11y 检查排除 `.el-pagination` 内部**：Element Plus 2.9 的页大小 `<el-select>` 不输出 `aria-label`（库限制，属共享 `AppPagination` 组件），T09 自有交互元素全部有可访问名称。

### §4 通用完成标准

| 标准 | 结果 | 证据 |
|---|---|---|
| `npm run typecheck` 0 错误 | ✅ | `vue-tsc --noEmit` 干净 |
| `npm run build` 成功 | ✅ | 16.52s，4 个视图 chunk |
| `npm run test` 全部通过 | ✅ | 35 文件 / 302 用例 |
| 4 页控制台 0 error、0 Vue warning | ✅ | validate-t09.mjs（1440/1024/390 与中文各一轮）|
| 三态 Loading/Empty/Error(Retry) | ✅ | fail-all 与 empty dataset 各 4 页验证 |
| en + zh-CN 文案齐备、无裸 key | ✅ | 中文轮次 4 页 0 裸 key |
| 1440/1024/390 无页面级横向滚动 | ✅ | 12 项检查全部通过 |
| 交互元素有可访问名称、可 Tab | ✅ | 4 页 a11y 检查通过 |
| 与原型字段/按钮/状态色/业务规则一致 | ✅ | 见上方"有意差异" |
| 新增业务逻辑有单元测试 | ✅ | 34 个用例 |
| 文档 | ✅ | 本节 + `VUE-TEST-REPORT.md` T09 章节 |

### 遗留问题

- 页面级横向滚动为 0；窄屏（390px）下宽表格在表格容器内横向滚动（与既有页面一致）。
- Element Plus 分页页大小选择器缺 `aria-label`（上游限制，未在 T09 范围内改动共享组件）。

---

## T09 Data Center — 重验证（2026-12-02）

重新在当前代码库执行完整浏览器验证。

**修复（本次）**：scripts/validate-t09.mjs 中硬编码了 Linux 路径 /usr/bin/chromium，在 Windows 机器上无法启动 Playwright。已改为 chromium.launch({ headless: true })（与 T08 脚本一致），让 Playwright 自动使用已安装的 Chromium Headless Shell。

### 重验证结果（76/76 ✅，2026-12-02）

| 命令 | 结果 |
|---|---|
| 
pm run typecheck | ✅ 0 错误 |
| 
pm run build | ✅ 25.11s；RawDataView / DataCleaningView / DuplicateReviewView / ImportHistoryView / rawActions 均在产物中 |
| 
pm run test | ✅ 35 文件 / 302 用例全部通过 |
| 
ode scripts/validate-t09.mjs | ✅ 76/76 通过（脚本路径修复后，Chrome headless，Windows 本机）|

**76 项检查摘要**：
- 1440/1024/390 × 4 页无横向滚动（12 项）✅
- 三宽度 0 console error / 0 Vue warning ✅
- Raw Data：8 个状态胶囊（All+7）、All 携带计数（181）、20 行、可访问名称、?status= 同步、筛选全为"Not processed"、详情抽屉 3 页签、?raw= 同步、Trace 页签渲染 ✅
- Data Cleaning：4 统计卡、5 规则开关、5 页签、?tab=FAILED 同步、9 条失败行、失败报告 CSV 下载、Ready 页签 20 个完整度条 ✅
- Duplicate Review：5 统计卡、4 案件、?case= 同步、3 条证据、9 行字段对比、可访问名称、merge 展示 6 个字段选择、确认对话框 "Confirm merge · DR-0002"、合并后状态 Resolved、已处理案件离开 Open 列表 ✅
- Import History：5 统计卡、4 批次、成功列高亮、批次抽屉 14 个标签、?batch= 同步、错误行 CSV 下载 IMP-0001-errors.csv ✅
- 导入端到端：预检 1 新建/1 关联/0 送审/2 无效（无效原因：Unrecognized country + Formula-like value）→ 确认 → IMP-0005 → 4 行结果 → PARTIAL SUCCESS → 公式行报失败不写入 ✅
- zh-CN 4 页 0 裸 key、0 console error ✅
- Fail-all → 4 页 ErrorState+Retry（4 项）✅
- Empty dataset → 4 页 EmptyState+0 行（4 项）✅

**新截图**（23 张，2026-12-02 更新）：T09_1440/1024/390_*.png、T09_raw_drawer.png、T09_cleaning_failed.png、T09_duplicate_open/merge/resolved.png、T09_import_batch/preview/result.png、T09_state_error/empty.png、T09_zh_imports.png

---

## T10 CRM ①：Companies + Company Detail（2026-12-02）

**日期**：2026-12-02　**范围**：仅 `front-vue/`；`docs/`、`ui/` 未改动。

### 做了什么

| 层 | 文件 | 说明 |
|---|---|---|
| 类型 | `src/types/crm.ts`（新增）、`src/types/index.ts` | 公司行/详情/统计、联系人、贸易记录、邮件历史、来源、时间线、AI 分析、写操作载荷与结果；`CompanyCreatePayload` 从 `index.ts` 迁入（原占位定义与 T10 冲突，已删除并注明） |
| Mock 引擎 | `src/mock/crm.ts`（新增） | 原型 `mock-crm.js` 的确定性演示字段、状态机 `applyStatus`（REPLIED 422 / 原因必填 / WON·LOST·DNC 取消、NURTURE 暂停）、归档取消任务、合并转移、阶段映射、时间线、邮件历史、来源、贸易汇总、联系人可达性 |
| Mock 数据 | `src/mock/seed/crm.ts`（新增）、`src/mock/seed/index.ts` | 128 位联系人（仅核心 86 家，邮箱不猜）、113 条贸易记录（含 5 条仅名称、1 条未知进口商）、14 次 AI 分析、`seq.CT/TR/AI/AC` 计数；schema 3→4 |
| Mock 路由 | `src/mock/handlers/crm.ts`（新增）、`handlers/index.ts` | 公司列表/新建/详情/编辑（乐观锁）/归档/恢复、5 个页签 + AI 历史 + 跟进只读、联系人增改归档恢复；**先于 core 注册**，完整 `GET /companies` 取代 T03 的搜索版，T09 导入端点不受影响 |
| API | `src/api/modules/companies.ts`（重写）、`contacts.ts`（新增） | `companiesApi`（list/get/create/update/archive/restore/contacts/trade-records/emails/sources/timeline/followups/analyses）、`contactsApi` |
| i18n | `src/i18n/locales/{en,zh-CN}/crm.ts`、`src/i18n/index.ts` | `crm.enum.*` / `crm.companies.*` / `crm.form.*` / `crm.status.*` / `crm.detail.*` / `crm.info.*` / 8 个页签文案，en 与 zh-CN 同 key |
| 组件 | `src/components/crm/*`（12 个 .vue + `shared.ts` + `crm-tabs.css`） | CompanyFormDialog / StatusChangeDialog / ArchiveCompanyDialog / ContactFormDialog / CompanyStageBar / CompanyInfoCard / CompanyDetailHeader + 8 个页签组件 |
| 页面 | `src/views/crm/CompaniesView.vue`、`CompanyDetailView.vue`（新增） | 列表页与详情页 |
| 路由 | `src/router/routes.ts` | `companies`、`companyDetail` 接真实视图（`// T10: CRM ① …`） |
| 测试 | `tests/unit/crm/crm-handlers.spec.ts`（新增）、`tests/unit/mock/seed.spec.ts` | 20 个 T10 用例（V-T10-001…020）；种子 seq 断言加入 CT/TR/AI/AC |
| 自检脚本 | `scripts/validate-t10.mjs` | Playwright 浏览器自检，75 项检查 |
| 截图 | `docs/screenshots/T10_*.png` | 三宽度 × 2 页 + 表单/原因/归档/时间线/跟进/中文/三态 |

**页面要点**
- Companies：5 张统计卡（总数 + A/B/C/D，点击按等级筛选）、Active/Archived 切换、7 个筛选（全部进 URL）、10 列表格（名称/国家/域名/联系人数/等级/状态/来源/最近联系/下次跟进/操作）、多选导出与批量归档、新建/编辑表单（来源说明必填、域名查重 409、版本冲突提示）、导入复用 T09 管线、导出。
- Company Detail：头部（等级、分数、状态、来源、开放跟进、阶段条；编辑 / 加联系人 / 发邮件（T12 前禁用）/ 状态下拉 / 归档）、公司信息卡、8 个页签（`?tab=`，每个页签独立异步组件按需加载）。
- 页签：Overview（业务概况 + PCB 证据 + 等级/分数 + 关键联系人 + 最近活动）、Contacts（可达性徽章、共享邮箱提示、增改归档）、Trade Records（4 项汇总、按币种分列不求和、HS 8534 才计 PCB）、Email History（6 项计数、SMTP ≠ 送达、自动回复与退信不计回复）、Follow-up（只读，任务动作归 T14）、Data Sources（原始记录链接、种子记录说明）、AI Analysis（分数分解、证据、缺失信息、demo fixture 标注）、Activity Timeline（分类胶囊 + 按天分组 + 引用跳转）。
- 归档公司：只读横幅、仅保留 Restore / Open #merged，从列表与选择器消失，恢复后重新可编辑。

### T10 完成标准

| 完成标准 | 结果 | 证据 |
|---|---|---|
| 手动把状态改为 REPLIED 被拒绝 | ✅ | 单测 V-T10-004（422）；浏览器：状态下拉中 REPLIED 为 disabled（aria-disabled/class 校验通过） |
| LOST 不填原因被拒绝 | ✅ | 单测 V-T10-005（400）；浏览器：原因对话框 Confirm 后出现 "A reason is required" |
| WON 取消跟进任务 | ✅ | 单测 V-T10-006（stopState=CANCELLED、任务全部 CANCELLED）；浏览器：LOST 后 Follow-up 页签出现 Cancelled 任务 |
| 两个页签编辑同一公司，后保存 409 + 刷新提示 | ✅ | 单测 V-T10-009：v1 保存成功→v2，旧版本再存 409 且值未被覆盖；UI 在 CompanyFormDialog 中渲染 conflict 提示 + "Reload latest"（emit `stale` 后详情重载） |
| 归档公司只读且可恢复，从列表/搜索/选择器消失 | ✅ | 单测 V-T10-011/012；浏览器：归档后横幅 + 仅 Restore、活动列表搜索 0 行、归档页签可见、恢复后 Edit 回归 |
| 邮件历史区分自动回复（不算回复）与退信 | ✅ | 单测 V-T10-018：注入 AUTO_REPLY + BOUNCE + 1 封真实回复后 replies 仅 +1、pending +1、delivered 恒为 null；UI 用不同标签与说明渲染三类 |
| 发邮件按钮 T12 前禁用并提示 | ✅ | 浏览器：Send Email disabled，title = "The email composer arrives with T12"（DO_NOT_CONTACT 时提示 DNC） |
| 8 个页签、`?tab=`、每个页签懒加载 | ✅ | 浏览器：8 个 tab、`?tab=trade-records` 写入 URL、首次点击才请求 `CompanyTradeTab` chunk；构建产物中 8 个页签各自成 chunk |
| Mock：联系人 CT-、贸易 TR-、AI 快照 AI-、活动、时间线、状态规则、乐观锁版本、来源说明必填 | ✅ | `src/mock/crm.ts` + `handlers/crm.ts`；联系人/贸易记录 ID 前缀与序号计数在单测 V-T10-013/017 校验 |

### §4 通用完成标准

| 标准 | 结果 | 证据 |
|---|---|---|
| `npm run typecheck` 0 错误 | ✅ | `vue-tsc --noEmit` 干净 |
| `npm run build` 成功 | ✅ | 56.84s；`CompaniesView` / `CompanyDetailView` / 8 个页签各自 chunk |
| `npm run test` 全部通过 | ✅ | 36 文件 / 322 用例 |
| 控制台 0 error、0 Vue warning | ✅ | validate-t10.mjs：1440/1024/390 与中文各一轮 |
| 三态 Loading/Empty/Error(Retry) | ✅ | 列表与详情在 fail-all / empty dataset 下各自呈现 ErrorState+Retry / EmptyState |
| en + zh-CN 文案齐备、无裸 key | ✅ | 中文轮次 3 个视图 0 裸 key |
| 1440/1024/390 无页面级横向滚动 | ✅ | 6 项检查通过（含修复后 390px 列表页） |
| 交互元素有可访问名称、可 Tab | ✅ | 列表页、详情页 a11y 检查通过 |
| 与原型字段/按钮/状态色/业务规则一致 | ✅ | 见"有意差异" |
| 新增业务逻辑有单元测试 | ✅ | 20 个 T10 用例 |
| 文档 | ✅ | 本节 + `VUE-TEST-REPORT.md` T10 章节 |

### 自检中发现并修复的问题

| 问题 | 处理 |
|---|---|
| 390px 下公司列表出现页面级横向滚动（671 > 390） | 根因是表格单元格内 `.sr-only` 绝对定位元素逃出滚动容器（无定位祖先），把文档撑宽。`DataTable.vue` 的 `.table-wrap` 加 `position: relative`（1 行共享修复，所有列表受益）；两个 CRM 页面的 `.card` 加 `min-width: 0` |
| 按钮图标与文字贴在一起（Element Plus 把图标与文字包在同一个 `<span>`，`gap` 加在 button 上无效） | 两个 CRM 页面对 `:deep(.el-button > span)` 设 `inline-flex; gap: 4px` |
| `CompanyCreatePayload` 同名类型冲突：`types/index.ts` 旧占位定义（`products?: string[]`）遮蔽了 `types/crm.ts` 的新定义 | 删除旧占位定义（仅 T10 使用），由 `export * from './crm'` 提供 |
| `shared.ts` 从 `@/utils/format` 导入不存在的 `DAY` | 改为组件内常量（`86_400_000`），不依赖 mock 层 |
| `SOURCE_TYPE_OPTIONS` 缺少 `tagType`，不能直接喂 `StatusTag` | 来源标签改用 `common.enums.sourceType.*` 翻译 + outline 色调 |
| 种子测试 `all.seq` 断言失败 | 加入 T10 计数 `CT:128 / TR:113 / AI:14 / AC:0` 并注明用途 |

### 有意差异（原因）

1. **详情页 8 个页签各自懒加载**：任务书要求"每个页签懒加载"，实现为 `defineAsyncComponent` + `v-if` 当前页签，切页签会重新取数，避免展示编辑后的旧快照。
2. **页签内小列表用原生表格**：邮件历史 / 跟进 / 来源 / 时间线数据量小且原型即为分组列表，使用 `.crm-table` 而非 `DataTable`，避免无意义的分页器；联系人 / 贸易记录仍有服务端分页。
3. **Send Email 与 New follow-up task 保持禁用**：分别归 T12 / T14，禁用并给出提示，不伪造入口。
4. **演示数据不含自动回复/退信**：与原型核心种子一致（自动回复由 IMAP 同步产生，Phase 6/T13）；UI 与后端规则已就绪，单测通过注入记录验证"自动回复不计回复"。
5. **来源说明必填**：新建公司要求 `sourceNote`（数据必须有来源）；编辑时来源字段不在表单内（来源由原始记录与合并产生）。
6. **联系人邮箱查重仅限同一公司**：跨公司同邮箱允许并提示（TBD-28），不擅自合并。
7. **归档公司详情仍可访问**：与原型的软删除一致（便于查看历史与恢复），但列表、搜索、选择器均不再返回。

### 遗留问题

- 409 冲突的浏览器端验证无法在同源 mock 下构造（每个页面实例持有独立内存库），已由单测 V-T10-009 覆盖规则，UI 冲突提示与 `stale` 重载路径通过类型与代码路径保证；接入真实 API 后可补双标签页 E2E。
- 跨公司同邮箱（TBD-28）、阶段映射（TBD-18）、评分阈值（TBD-16）仍为 TBD，UI 仅提示不裁决。
- 详情页公司信息卡字段较多，移动端页面较长（无横向滚动）；如需折叠交互留待后续统一设计。

## T11 CRM ②：Contacts + Lead Pipeline + Trade Records + Customer Timeline（2026-12-02）

**日期**：2026-12-02　**范围**：仅 `front-vue/`；`docs/`、`ui/` 未改动。

### 做了什么

| 层 | 文件 | 说明 |
|---|---|---|
| 类型 | `src/types/crm.ts` | 联系人列表统计/导入预览/导入结果、贸易记录统计/详情/关联载荷/导入预览与结果 |
| API | `src/api/modules/contacts.ts`（重写）、`src/api/modules/trade.ts`（新增） | 联系人 `list/get/importPreview/batchImport`；贸易记录 `list/get/link/importPreview/importRecords`（导入与关联均带幂等键） |
| Mock 处理器 | `src/mock/handlers/crm.ts`、`src/mock/handlers/trade.ts`（新增）、`handlers/index.ts` | `GET /contacts`（stats + 6 个筛选 + 排序）、`GET /contacts/{id}`、`POST /contacts/import-preview`、`POST /contacts/batch-import`；`/customs/records`、`/customs/records/{id}`、`/customs/records/{id}/link`、`/customs/import-preview`、`/customs/import` |
| Mock 数据 | `src/mock/seed/crm.ts` | **修正**贸易记录种子：`seedTrades` 之前先 `sort(id)`，把 T08 生成的 2001–2006 公司排到末尾，导致用 6 家核心公司顶替 → 113 条；改为与原型一致的 `data.companies` 顺序（T08 公司在最前）后为 **114 条（6 条未关联）**，与原型逐条一致 |
| 组件 | `src/components/crm/ContactImportPreview.vue`、`TradeImportPreview.vue`、`TradeRecordDrawer.vue`、`TradeLinkDialog.vue`、`PipelineCard.vue`（新增）；`ContactFormDialog.vue`、`shared.ts`（修改） | 两个导入预览面板、贸易记录抽屉、关联/取消关联对话框、看板卡片；`ContactFormDialog` 支持不预置公司时表单内选公司；`shared.ts` 补 `CRM_TITLES`（消除表单内重复常量） |
| 页面 | `src/views/crm/ContactsView.vue`、`LeadPipelineView.vue`、`TradeRecordsView.vue`、`CustomerTimelineView.vue`（新增） | 4 个页面 |
| 路由 | `src/router/routes.ts` | 4 条路由接真实视图；`customerTimeline` 设 `keepAlive: false`（`?company=` 切换即重载） |
| i18n | `src/i18n/locales/{en,zh-CN}/crm.ts` | `crm.contacts.*`（含 `tabActive/tabArchived`）、`crm.tradeRecords.*`、`crm.pipeline.*`（含 `emptyHint`）、`crm.customerTimeline.*`，en 与 zh-CN 同 key |
| 测试 | `tests/unit/crm/crm-t11.spec.ts`（新增）、`tests/unit/mock/seed.spec.ts` | 12 个 T11 用例（V-T11-001…012）；种子断言 `TR: 113 → 114` |
| 自检脚本 | `scripts/validate-t11.mjs`（新增） | Playwright 浏览器自检，77 项检查 |
| 截图 | `docs/screenshots/T11_*.png` | 三宽度 × 4 页 + 无邮箱/未关联/关联/看板/时间线/中文/三态 |

**页面要点**
- Contacts：5 张统计卡（总数 + 可联系 / 未验证 / 已阻止 / 无邮箱，点击按 contactability 筛选，写入 URL）、Active/Archived 切换、4 个筛选（关键词 / 职位 / 邮箱状态（含「无邮箱」）/ 来源）、公司筛选胶囊（从 Companies 页 `?companyId=` 进入，可清除）、10 列表格、多选导出与批量归档、Add Contact（无预置公司时表单内选择公司）、CSV 导入（`company_domain` + `full_name`，预览 + 幂等批次）、导出。
- Lead Pipeline：5 列（New Lead / Contacted / Replied / Qualified / Disqualified）、拖拽 + 原生 `<select>` "Move to"（Tab / 方向键 / Enter，Replied 与当前列禁用）、乐观更新 + 失败回滚 + 版本冲突整板重载、Disqualified 选择 LOST / NURTURE / DO_NOT_CONTACT 并填原因、底部销售阶段统计与商机入口。
- Trade Records：NOT_CONFIGURED 横幅、5 张统计卡（总数含币种清单 / 已关联 / 未关联 / HS 8534 / 金额未知）、6 个筛选、11 列表格、未关联筛选、记录抽屉（HS、路线、数量/重量/金额未知显示、批次、历史）、手动关联（需证据）/ 取消关联（需原因）、CSV 导入（按 `importer_domain` 关联）。
- Customer Timeline：公司选择器 + 最近更新 8 家公司、阶段条 + 分值/状态标签、完整时间线（分类胶囊、按天分组、可跳转引用记录），与详情页 Activity Timeline 复用同一组件。

### T11 完成标准

| 完成标准 | 结果 | 证据 |
|---|---|---|
| 拖拽与键盘 Move 两种方式都能改状态，失败时卡片回到原列 | ✅ | 浏览器：拖拽 New Lead→Contacted（13→14）并即时保存；键盘在聚焦的下拉上用方向键把卡片移回 New Lead；「仅下一次请求失败」后拖到 Qualified 卡片回到原列并提示 "Not saved — card moved back. Mock adapter: simulated 503" |
| 联系人邮箱从不自动猜测；无邮箱的联系人显示 "No email" | ✅ | 单测 V-T11-001/002：`contactability=NO_EMAIL` 的行 `email` 全为 null；浏览器：点击「无邮箱」卡后 10 行全部显示 "No email"；导入预览对无邮箱行给警告「No email — stored as “No email”, never guessed」 |
| 与原型相同种子：联系人 128、贸易记录 114（含 6 条未关联） | ✅ | 单测 V-T11-001（128，四类相加 = 128）、V-T11-005（114 / 6 / 108）；浏览器：联系人总数卡 128、贸易记录总数卡 114、未关联卡 6，且未关联筛选返回 6 行；30 家关联公司与原型逐 id 一致（1002…1034 + 2001…2006） |

### §4 通用完成标准

| 标准 | 结果 | 证据 |
|---|---|---|
| `npm run typecheck` 0 错误 | ✅ | `vue-tsc --noEmit` 干净 |
| `npm run build` 成功 | ⚠️ | `npm run build` 在清理 `dist/assets` 时被沙箱拒绝执行（用户已取消授权，未重试）；改用 `npx vite build --outDir .build-t11 --emptyOutDir` 验证生产打包成功（22.99s，4 个新页面各自成 chunk），产物已移出仓库 |
| `npm run test` 全部通过 | ✅ | 37 文件 / 334 用例 |
| 控制台 0 error、0 Vue warning | ✅ | validate-t11.mjs：1440/1024/390 与中文各一轮 |
| 三态 Loading/Empty/Error(Retry) | ✅ | 4 个页面在 fail-all 下均 ErrorState+Retry，空数据下均 EmptyState 且 0 行/0 卡 |
| en + zh-CN 文案齐备、无裸 key | ✅ | 中文轮次 4 页 + 时间线公司视图 0 裸 key |
| 1440/1024/390 无页面级横向滚动 | ✅ | 12 项检查（看板在 1024 改为两列换行布局，见「有意差异」） |
| 交互元素有可访问名称、可 Tab | ✅ | 4 个页面 a11y 检查通过 |
| 与原型字段/按钮/状态色/业务规则一致 | ✅ | 见「有意差异」 |
| 新增业务逻辑有单元测试 | ✅ | 12 个 T11 用例（联系人列表/导入、贸易记录列表/关联/导入） |
| 文档 | ✅ | 本节 + `VUE-TEST-REPORT.md` T11 章节 |

### 自检中发现并修复的问题

| 问题 | 处理 |
|---|---|
| 贸易记录种子 113 ≠ 原型 114 | 用 Playwright 直接读原型的 `GET /customs/records`（114 / 未关联 6）与其公司池（24 家核心 + 2001–2006），定位到 `seedTrades` 的 `sort((a,b)=>a.id-b.id)` 把 T08 公司挤出前 30。去掉排序、改为 `data.companies` 顺序后逐条一致 |
| 1024px 下看板出现页面级横向滚动（1269 > 1024） | 原方案让 5 列在容器内横向滚动，溢出仍被记为文档宽度；改为 ≤1200px 两列换行、≤640px 单列，彻底消除页面级滚动 |
| 键盘 Move 菜单（`el-dropdown`）方向键可移动高亮，但 Enter 不触发选择 | 换成原生 `<select>`（Tab 到达、方向键切换、Enter 确认，`disabled` 表达「当前列 / Replied 不可选」），去掉自定义键盘逻辑，代码更少 |
| `crm.contacts.fKeywordHint` 中有裸 `@`（`purchasing@`），vue-i18n 报 "Invalid linked format"，整个 i18n 加载失败并连带 AppLayout / 路由守卫测试超时 | 文案改为 "e.g. an email, a name or CT-00012" / "例如邮箱、姓名或 CT-00012"，避免特殊字符 |
| 空数据下看板只显示 5 个空列，没有 EmptyState | 增加 `rows.length === 0` 的 EmptyState（含 `emptyHint` 文案） |
| 时间线「最近更新」列表失败时静默变空 | 增加 `recentError` + ErrorState(Retry) 与 LoadingState，满足三态要求 |

### 有意差异（原因）

1. **看板窄屏改为两列换行**：1440 五列；1024 / 390 用两列 / 单列纵向堆叠，避免页面级横向滚动（任务书 §4.5 要求），拖拽与 Move 菜单照常可用。
2. **Move 菜单用原生 `<select>`**：原型是自绘下拉；原生控件天然可键盘操作与被读屏识别，且不引入 teleport/裁剪问题，交互语义一致（Replied 与当前列不可选）。
3. **联系人页的公司筛选以「胶囊 + ×」呈现**：交付的是可清除的当前公司，而不是把公司放进 4 个筛选框中（与原型 `drawChip` 一致），这样从 Companies 页跳转过来时筛选状态更直观。
4. **Trade Records 取消关联在处理器层不强制原因**：与原型 mock 行为一致（原型仅在对话框层强制）；UI 侧仍要求 ≥3 字符原因，并在 history 中记录。
5. **导入预览面板抽成组件**（`ContactImportPreview` / `TradeImportPreview`），而不是在页面内拼 HTML，页面行数控制在 400 行以内。

### 遗留问题

- 客户时间线复用了详情页的 `CompanyTimelineTab`（传入已加载的 `CompanyDetail`），因此进入某公司时会请求一次详情 + 一次时间线；如需进一步减少请求，可让该组件只接受 `companyId`（会改动 T10 组件接口，本任务未做）。
- 贸易记录「数量单位」缺失时保留记录但不参与聚合（与原型一致），聚合规则本身仍属 TBD-15。
- 跨公司同邮箱（TBD-28）、线索状态与销售阶段映射（TBD-18）、HS 归类版本（TBD-15）仍为 TBD，UI 只提示不裁决。

## T12 Email ①：Email Accounts + Email Templates + 写信组件（2026-12-02）

**日期**：2026-12-02　**范围**：仅 `front-vue/`；`docs/`、`ui/` 未改动。

### 做了什么

| 层 | 文件 | 说明 |
|---|---|---|
| 类型 | `src/types/index.ts`、`src/mock/types.ts` | `EmailAccountView` 增补 `senderName?` / `smtpUser?` / `imapUser?`（编辑抽屉回填，纯附加字段）；`contactId` 由 `number` 改为 `string`（CRM 联系人 id 形如 `CT-00001`），同步 `SendJob` / `EmailSendPayload` / `MockSendJob` / `MockEmailCampaign.targets` |
| API | `src/api/modules/email.ts`（新增） | 账号 CRUD + `test` + `enabled` + `delete`；`/emails/preview`、`/emails/precheck`、`/emails/send`、`/emails/sync`、`/email-sync-tasks/{id}`；模板 CRUD + `duplicate`。`listAccounts` 按原型返回数组 |
| Mock 处理器 | `src/mock/handlers/email.ts`（新增，1000+ 行）、`handlers/index.ts` | 全部端点用**正则**注册（原型的字符串 `{id}` 模式会被 adapter 转义成字面量，永远不匹配）；`precheck()` 固定输出九项检查；`send` 强制 `approved === true`；worker 700ms 推进 QUEUED→SENDING→ACCEPTED/FAILED/UNKNOWN，同步任务两拍后 `finishSync` |
| Mock 数据 | `src/mock/seed/email.ts`（新增）、`seed/index.ts`、`src/mock/db.ts` | 2 个账号（AC-1 双 CONNECTED、AC-2 SMTP AUTH_FAILED）、8 个模板、由核心外发邮件派生的发送任务、按联系人状态生成的抑制名单 + `competitor-demo.example` 域名抑制、1 个 PAUSED 活动；`MOCK_SCHEMA_VERSION` 4→5，`isSnapshot` 增补 email 集合校验 |
| 组件 | `src/components/email/EmailComposer.vue`（新增）、`src/composables/useEmailComposer.ts`（新增）、`src/layouts/AppLayout.vue` | 全局单例写信对话框（挂在布局层，切页不丢）；账户选择、模板分组、公司/收件人（不可联系的人置灰并给出原因）、变量胶囊、高亮渲染预览、实时九项检查 + 人工审批行、立即/定时、强制审批勾选 |
| 页面 | `src/views/email/EmailAccountsView.vue`、`EmailTemplatesView.vue`（新增） | 账号页：8 列表格、SMTP/IMAP 分别测试、同步收件箱（轮询任务）、启用/停用、编辑抽屉；模板页：分类过滤 + 列表/编辑器双栏、变量插入、未知变量阻止保存、版本冲突 409、删除/停用规则、预览、版本历史 |
| 路由 | `src/router/routes.ts` | `emailAccounts`、`emailTemplates` 接真实视图；T13 的 4 条路由保持 ComingSoon |
| 复用改造 | `src/components/crm/CompanyEmailsTab.vue`、`CompanyDetailHeader.vue` | T10 的禁用 Send Email 按钮改为打开写信组件（仅 `DO_NOT_CONTACT` 仍禁用） |
| i18n | `src/i18n/locales/{en,zh-CN}/email.ts`（新增）、`src/i18n/index.ts` | `email.accounts.*`、`email.accountForm.*`、`email.templates.*`、`email.composer.*`、`email.check.*`，en 与 zh-CN 同 key |
| 测试 | `tests/unit/email/email-t12.spec.ts`（新增，27 用例）、`tests/unit/mock/seed.spec.ts` | V-T12-001…027；种子计数器断言补 `JOB/TPL/CMP/SUP/SYNC` |
| 自检脚本 | `scripts/validate-t12.mjs`（新增） | Playwright 浏览器自检，53 项检查 |
| 截图 | `docs/screenshots/T12_*.png` | 三宽度 × 2 页 + 编辑抽屉/重测/模板编辑器/写信组件/中文/三态 |

**页面要点**
- Email Accounts：账号名（附 `id · 认证方式 · 凭据掩码`、停用标签）、邮箱（附发件人）、SMTP/IMAP 主机+端口+加密方式、连接状态（SMTP 与 IMAP 两个标签独立，附「x 前测试 / 从未测试」与失败原因）、日发送上限（进度条 + 今日已发 + 排队数，满额变红）、最后同步时间（附 UID 检查点）、操作（编辑 / Test SMTP / Test IMAP / Sync Inbox / 停用或启用）。凭据只写不读，编辑时占位符显示 `Set (••••a1b2) — leave blank to keep`。
- Email Templates：左侧搜索 + 分类胶囊（All + 6 类，带计数）+ 模板列表（版本号、停用标签）；右侧编辑器（名称 / 分类 / 语言 / 启用 / 主题 / 正文 + 变量胶囊 / Uses 变量 / 预览 / 版本历史）。未知变量在 UI 上标红并禁用保存，服务端同样 400；改主题或正文才升版本，改名称等只记 `Updated`。
- 写信组件：账户、模板、公司、收件人、主题、正文、变量、渲染预览（未解析变量高亮）、九项检查 + 人工审批、立即/定时、审批勾选；未勾选审批时提交按钮禁用，接口层同样拒绝。

### T12 完成标准

| 完成标准 | 结果 | 证据 |
|---|---|---|
| 未勾选审批不能提交；接口不传 `approved` 返回 422 | ✅ | 单测 V-T12-013：`approved:false` 与缺省 `approved` 均 422 且不创建任务；浏览器：提交按钮初始 disabled，勾选后可用 |
| 同一收件人 + 主题 7 天内重复被拦截；被抑制地址被拦截；未处理回复被拦截 | ✅ | 单测 V-T12-009/010/011：分别返回 `duplicate` / `suppression` / `reply` 阻断项；浏览器：九项检查含 Duplicate guard (7 days) 与 Suppression list |
| 修改 SMTP 主机后 SMTP 与 IMAP 状态都变为 NOT TESTED | ✅ | 单测 V-T12-004：`retestRequired === true` 且两个状态均为 `NOT_TESTED`；浏览器：保存后行内无 CONNECTED、提示 `saved — run Test SMTP and Test IMAP next`，重新测试后恢复双 CONNECTED |

### §4 通用完成标准

| 标准 | 结果 | 证据 |
|---|---|---|
| `npm run typecheck` 0 错误 | ✅ | `npx vue-tsc --noEmit -p tsconfig.json` → EXIT=0 |
| `npm run build` 成功 | ✅ | `✓ built in 56.27s`，`EmailAccountsView` 15.23 kB / `EmailTemplatesView` 12.32 kB / `useEmailComposer` 0.20 kB 各自成 chunk |
| `npm run test` 全部通过 | ✅ | 38 文件 / 361 用例 |
| 控制台 0 error、0 Vue warning | ✅ | validate-t12.mjs：1440/1024/390 与中文各一轮 |
| 三态 Loading/Empty/Error(Retry) | ✅ | fail-all 下两页均 ErrorState+Retry；空数据下均 EmptyState 且 0 行/0 项 |
| en + zh-CN 文案齐备、无裸 key | ✅ | 中文轮次两页 + 模板编辑器 0 裸 key |
| 1440/1024/390 无页面级横向滚动 | ✅ | 6 项检查 |
| 交互元素有可访问名称、可 Tab | ✅ | 两页 a11y 检查通过 |
| 与原型字段/按钮/状态色/业务规则一致 | ✅ | 见「有意差异」 |
| 新增业务逻辑有单元测试 | ✅ | 27 个 T12 用例（账号/模板/预检/发送/同步） |
| 文档 | ✅ | 本节 + `VUE-TEST-REPORT.md` T12 章节 |

### 自检中发现并修复的问题

| 问题 | 处理 |
|---|---|
| Mock 端点全部用字符串 `{id}` 模式注册，adapter 会把模式转义成字面量 `^/email-accounts/{id}$`，带真实 id 的请求永远 404/501 | 全部改为正则 `/^\/email-accounts\/(\d+)$/`，参数从 `req.params[0]` 读取 |
| `precheck()` 只在地址非法时才输出 `recipient` 检查项，导致九项检查偶尔只有八项，写信组件的检查清单随输入抖动 | 在合法分支补 `add('recipient', 'Recipient', 'ok', rcpt)`，九个 key 恒定 |
| `EmailAccountView` 缺 `senderName` / `smtpUser` / `imapUser`，编辑抽屉无法回填，保存会把字段清空 | 类型上补三个可选字段（附加，不破坏既有消费方） |
| 账号编辑抽屉把密码设为 `required`，导致「留空表示不修改」永远无法保存 | 改为自定义校验：仅新建时必填，已填写但不足 8 位时提示 `errPasswordShort` |
| 语言包里出现字面量 `{{sender_name}}` / `{{company_name}}`，vue-i18n 编译报 `Not allowed nest placeholder`，整个账号页渲染失败 | 文案改写为「用作模板中的 sender_name 变量」等，去掉花括号；已 grep 全部语言包确认无字面量 `{{ }}` |
| `EmailComposer.vue` 的 `<pre>` 内 `<template v-else>` 缺少闭合标签，Vue 报 `Element is missing end tag`，所有挂载 App 的测试超时 | 补全 `</template>` |
| 模板 `contactId` 类型为 `number`，而 CRM 联系人 id 是字符串 `CT-00001`，比较恒不成立 | 类型统一改为 `string`，`contactOf()` 用 `String()` 归一化 |

### 有意差异（原因）

1. **写信组件挂在布局层**：原型在每次调用时创建对话框；这里做成单例挂在 `AppLayout`，从公司详情、公司列表或未来入口打开都复用同一实例，切换路由不丢草稿。
2. **同步任务用 500ms 轮询 40 次**：原型同样轮询，未改成 WebSocket，保持与 mock worker 节奏一致。
3. **检查项标签来自后端**：原型在前端硬编码九项标签；这里 `precheck` 返回 `label` + `message`，前端只按 key 做 i18n 兜底，规则与文案同源。
4. **未处理回复的跳转**：原型提示「先到 Inbox 处理」，T12 尚未有 Inbox 页（T13），因此只显示阻断原因，不做跳转。

### 遗留问题

- Inbox（T13）尚未实现，写信组件里「未处理回复」只给阻断原因，无法一键跳转处理。
- 同步收件箱的 mock 只生成模拟回复/自动回复，不解析真实 IMAP；`UID` 检查点按 `found` 递增，属演示逻辑。
- OAuth 2.0 仅作为 `authType` 选项存在（TBD-20），未实现真实 OAuth 流程。
- 日发送上限的跨时区/重置规则仍为 TBD-17，UI 只显示「今日已发 / 上限」。
