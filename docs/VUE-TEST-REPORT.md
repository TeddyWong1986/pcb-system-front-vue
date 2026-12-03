# Vue 前端测试报告（front-vue/）

每个任务追加一节，用例编号 `V-xxx` 连续递增。结果：✅ 通过 / ❌ 失败 / ⏭ 不适用。

---

## T00 工程基线与工具链（2026-11-25）

| 编号 | 用例 | 验证方式 | 结果 | 备注 |
|---|---|---|---|---|
| V-001 | 挂载 App 不抛错 | `tests/unit/smoke.spec.ts`（@vue/test-utils + happy-dom） | ✅ | 含 0 console error / 0 Vue warning 断言 |
| V-002 | 占位页渲染 i18n 文案（无裸 key） | 冒烟测试 + 浏览器 DOM 快照 | ✅ | 快照显示 "PCB Lead Intelligence" / "Scaffold ready" / 描述段落，无 `common.*` 原始 key |
| V-003 | en 与 zh-CN 消息 key 完全一致 | 冒烟测试（递归收集 key 后 sort 比对） | ✅ | |
| V-004 | `npm run dev` 打开 `http://127.0.0.1:5173` 返回 200 | curl + 浏览器实测 | ✅ | Vite v5.4.21 ready in 1152ms；验证后已停止 dev server |
| V-005 | 1440 / 1024 / 390 宽度无页面级横向滚动 | 浏览器 evaluate：`scrollWidth == clientWidth` | ✅ | 三种宽度均相等（390/1024/1440） |
| V-006 | `npm run build` 成功 | vue-tsc + vite build | ✅ | 17.45s。产物：index.html 1.07 kB；index CSS 367.69 kB；index JS 97.42 kB；element-plus JS 1,033.54 kB（gzip 338.73）；HomeView JS 0.57 kB；echarts chunk 0.00 kB（T00 尚未引入 echarts 代码，仅 manualChunks 预留） |
| V-007 | `npm run typecheck` 0 错误 | vue-tsc --noEmit | ✅ | 修复了基线遗留的 `src/utils/export.ts` TS2345 |
| V-008 | `npm run test` 全部通过 | vitest run | ✅ | Test Files 1 passed (1)；Tests 3 passed (3) |

### 环境问题记录（非用例缺陷）

- 本机代理环境变量指向未运行服务、cmd PATH 缺系统目录，导致首次 `npm install` 失败，已在命令级绕过（详见 VUE-PROGRESS.md T00 节“偏差与决定”）。不属于代码缺陷。
- `vitest@5` 与 `vite@5` peer 冲突，改用 `vitest@3.2.7`（详见 VUE-PROGRESS.md）。


---

## T01 类型、常量、工具函数对齐（2026-11-25）

结果图例补充：⏳ 已编写、待本地运行（编辑环境无法执行 npm）。

| 编号 | 用例 | 验证方式 | 结果 | 备注 |
|---|---|---|---|---|
| V-009 | `src` 中不再出现旧的“不合格”线索状态 | 全文搜索 `DISQUALIFIED` | ✅ | 0 处（注释里也没有） |
| V-010 | en / zh-CN key 完全一致 | 静态解析两份 common.ts；`smoke.spec.ts` 用例 3 | ✅（静态）/ ⏳（测试） | 各 151 个 key |
| V-011 | 每个枚举的 labelKey 在两种语言都存在，色调属于原型 6 种之一 | `constants.spec.ts` | ✅（静态）/ ⏳（测试） | 24 组枚举 |
| V-012 | 枚举取值与任务书表格一致（LeadStatus 13 个、SendJob 8 个、Smtp 2 个、Followup 4 个、RFQ/QT 各 6 个、抑制原因 4 + 类型 2、InboundKind 3、Association 3、模板分类 6、币种 5） | `constants.spec.ts` | ⏳ | |
| V-013 | `deriveFollowupStatus`：仅 PENDING 派生 DUE / OVERDUE / UPCOMING | `constants.spec.ts` | ⏳ | TBD-26 |
| V-014 | CSV 公式注入防护（`= + - @ \t \r`）、全部加引号、引号转义、BOM 只出现一次、CRLF | `export.spec.ts` | ⏳ | |
| V-015 | `fmtRate` 分母 0/null → `—`；`fmtMoney(null)` → Not estimated；`1,234.00 EUR` 无货币符号 | `format.spec.ts` | ⏳ | |
| V-016 | validators：邮箱、host 拒绝 IP / localhost / .local / .internal / .lan / IPv6、https URL、端口范围、日期不在过去 | `validators.spec.ts` | ⏳ | |
| V-017 | `npm run typecheck` / `npm run build` / `npm run test` 通过；`git commit "T01: …"` | 本地命令 | ⏳ | 需本机执行后回填 |

断言数量：4 个新测试文件合计 100+ 个 `expect`（任务要求 ≥ 15）。

### T01 收尾自检（2026-11-26，静态审查）

| 编号 | 用例 | 验证方式 | 结果 | 备注 |
|---|---|---|---|---|
| V-018 | `types/index.ts` 与 `constants.ts` 枚举一致（会导致 typecheck 失败的不一致） | 静态比对 24 组 union ↔ options | ✅（已修复） | 发现 2 处必然的 TS 错误：`PROCESSING_STATUS_OPTIONS` 仍为旧 4 值（PENDING/CLEANED），`ACTIVITY_TYPE_META` 仍用旧 9 个 key（COMPANY_ADDED…）；均已按原型改正 |
| V-019 | 原始数据处理状态 7 值 + 原型色调（`PROC`） | `constants.spec.ts` 新增用例 | ⏳ | RAW outline / IN_REVIEW warning 等 |
| V-020 | 每个 CRM 活动类型都映射到时间线分类和图标（`CAT_IC`） | `constants.spec.ts` 新增用例 | ⏳ | |
| V-021 | en / zh-CN key 一致（修复后） | 静态解析 | ✅（静态） | 各 155 个 key，差集为空 |

V-012 ~ V-017、V-019、V-020 待本机执行 `npm run typecheck` / `npm run build` / `npm run test` 后回填。


---

## T02 API 层 + Mock 框架 + 持久化（2026-11-26）

结果：⏳ 已编写、待本机运行。

| 编号 | 用例 | 验证方式 | 结果 | 备注 |
|---|---|---|---|---|
| V-022 | 成功解包 `{code:200,data}`，请求带 `X-Request-Id` | `api/http.spec.ts` | ⏳ | |
| V-023 | baseURL `/api/v1`、超时 20 s | `api/http.spec.ts` | ⏳ | |
| V-024 | 业务错误（HTTP 200 + code≠200）→ ApiError | `api/http.spec.ts` | ⏳ | |
| V-025 | HTTP 错误 → ApiError（code / status / message / details），400 / 404 / 409 / 422 / 429 保持原状态码 | `api/http.spec.ts` | ⏳ | |
| V-026 | 未注册路径 → 501 | `api/http.spec.ts` | ⏳ | |
| V-027 | 401 → 调用跳登录处理器 | `api/http.spec.ts` | ⏳ | |
| V-028 | 写请求带 `Idempotency-Key`（生成 / 指定），GET 不带 | `api/http.spec.ts` | ⏳ | |
| V-029 | 网络错误 → code 0、超时 → 408，均可重试 | `api/http.spec.ts` | ⏳ | |
| V-030 | 延迟按设定值；全部失败（持续 503）；下一次失败（仅 1 次，自动复位）；空数据开关 | `mock/adapter.spec.ts` | ⏳ | |
| V-031 | 正则参数、query 合并、JSON body；写请求后标记脏；处理器异常 → 500 | `mock/adapter.spec.ts` | ⏳ | |
| V-032 | Dashboard 8 个接口路径与 `days` 参数；T02 阶段 Dashboard 返回 501 | `mock/adapter.spec.ts` | ⏳ | |
| V-033 | 持久化往返（`pcb.mock.v2`，1.5 s 节流只写 1 次）、pagehide 保存、schema 版本不符重建、JSON 损坏重建、存储满只提示一次、无存储不崩溃、重置演示数据 | `mock/db.spec.ts` | ⏳ | |
| V-034 | 种子：公司 86、第 1 家 `[DEMO] Sample Electronics 01`、状态 / 等级 / 国家 / 来源分布、联系人 128、邮件 169（130/18/6/39/7）、任务 38，确定性、`[DEMO]` + `*.example` | `mock/seed.spec.ts` | ⏳ | 参考值来自独立重放原型生成器 |
| V-035 | `VITE_USE_MOCK=false` 构建产物不含 mock（`[DEMO] Sample Electronics` 等） | `npm run build && npm run check:no-mock` | ⏳ | |
| V-036 | `npm run typecheck` / `npm run test` / `npm run build` 通过 | 本机命令 | ⏳ | |


---

## T03 设计系统 + 布局（2026-11-26）

结果：⏳ 已编写、待本机运行；🖼 需本机截图。

| 编号 | 用例 | 验证方式 | 结果 | 备注 |
|---|---|---|---|---|
| V-037 | 菜单 10 项（Dashboard + 9 组）、38 个侧栏页面、Reply Analysis 不在侧栏；菜单文案两种语言都有 | `layout/menu.spec.ts` | ⏳ | |
| V-038 | 高亮规则：详情页 → 列表页、Reply Analysis → Company Analysis；分组归属 | `layout/menu.spec.ts` | ⏳ | |
| V-039 | 面包屑：分组 / 页面；详情页 分组 / 列表链接 / 标题 #id；未知路径 | `layout/menu.spec.ts` | ⏳ | |
| V-040 | 布局模式断点（1024 / 768）；桌面折叠持久化并在新 store（刷新）中恢复；平板强制 rail + 浮层不改保存值；手机抽屉开关、回到桌面自动关闭 | `stores/app.spec.ts` | ⏳ | 完成标准 2：折叠状态刷新后保持 |
| V-041 | 展开分组持久化；语言切换同步 vue-i18n 与 `<html lang>` | `stores/app.spec.ts` | ⏳ | |
| V-042 | 全局搜索：防抖 250 ms、页面匹配（大小写不敏感、≤6）、Ctrl/⌘+K 识别、高亮边界 | `layout/globalSearch.spec.ts` | ⏳ | |
| V-043 | `GET /companies` 关键词（名称 / 域名）、分页、国家 / 等级（UNKNOWN）/ 状态筛选、排序 | `mock/handlers-core.spec.ts` | ⏳ | 种子：DE 18、UNKNOWN 23、NEW 16、`demo1` 命中 10 |
| V-044 | `GET /notifications`：待处理回复 7（只算 REPLY，自动回复 / 退信不算）、逾期跟进 11；空数据模式为空 | `mock/handlers-core.spec.ts` | ⏳ | 参考值由独立重放原型种子得到 |
| V-045 | 外壳：当前页高亮 + `aria-current`、父级展开、面包屑 | `layout/AppLayout.spec.ts` | ⏳ | |
| V-046 | 侧栏与头部所有按钮 / 链接 / 输入框都有可访问名称（展开与折叠两种状态） | `layout/AppLayout.spec.ts` | ⏳ | 完成标准 3 |
| V-047 | 折叠持久化（localStorage）；Ctrl+K 聚焦搜索框；<768 抽屉打开、Esc 关闭 | `layout/AppLayout.spec.ts` | ⏳ | 完成标准 2 |
| V-048 | DevBanner 仅 mock 模式显示 | `layout/AppLayout.spec.ts` | ⏳ | |
| V-049 | 回归：`mock/adapter.spec.ts` 注册数改为 2（/companies、/notifications），Dashboard 仍 501 | `mock/adapter.spec.ts` | ⏳ | 回归修改：T02 |
| V-050 | 1440 / 1024 / 768 / 390 截图与原型同宽并排对比，存 `docs/screenshots/T03_*.png` | 本机浏览器 | 🖼 待做 | 完成标准 1 |
| V-051 | `npm run dev` 外壳页面 0 console error / 0 Vue warning；三种宽度无页面级横向滚动；Tab 可到达所有交互元素 | 本机浏览器 | ⏳ | §4 第 2、5、6 条 |
| V-052 | DevBanner：全部失败 → 通知弹层显示错误 + 重试；空数据 → 通知显示“No notifications”、搜索公司无结果 | 本机浏览器 | ⏳ | §4 第 3 条 |
| V-053 | `npm run typecheck` / `npm run test` / `npm run build` 通过 | 本机命令 | ⏳ | |


---

## T04 路由、菜单、登录与守卫（2026-11-26）

结果：⏳ 已编写、待本机运行。

| 编号 | 用例 | 验证方式 | 结果 | 备注 |
|---|---|---|---|---|
| V-054 | 路由表与任务书 41 个路径完全一致 | `router/routes.spec.ts` | ⏳ | 完成标准 1 |
| V-055 | 41 个路径都解析到各自页面（非 404），meta 完整，标题 key 两种语言都有，每页有规格摘要 | `router/routes.spec.ts` | ⏳ | 完成标准 1 |
| V-056 | 未知路径（`/no/such/page`、`/crm`）→ 404 | `router/routes.spec.ts` | ⏳ | 完成标准 1 |
| V-057 | 只有 `/login` 公开；详情页不缓存；页面组件懒加载 | `router/routes.spec.ts` | ⏳ | |
| V-058 | 菜单由路由 meta 生成：38 个侧栏页、顺序与分组；改 meta（`menu:false` / 去掉分组）菜单随之变化 | `router/routes.spec.ts` | ⏳ | 完成标准 3 |
| V-059 | 守卫 3 种情况：未登录 → `/login?redirect=`；已登录访问 `/login` → Dashboard；已登录正常进入 | `router/guards.spec.ts` | ⏳ | 完成标准 3 |
| V-060 | `safeRedirect` 拒绝站外 / `//host` / `/\host` / `/login`；`document.title` 格式 | `router/guards.spec.ts` | ⏳ | |
| V-061 | 未登录打开 `/crm/contacts` → 登录 → 回到 `/crm/contacts`（标题 “Contacts · PCB Lead Intelligence”）；之后访问 `/login` → `/dashboard` | `router/guards.spec.ts` | ⏳ | 完成标准 2 |
| V-062 | 会话刷新后保留（sessionStorage）；损坏数据视为未登录 | `router/guards.spec.ts` | ⏳ | |
| V-063 | `useQuerySync` 纯函数：各类型解析与回退、写入时去掉默认值并保留其他 key | `composables/useQuerySync.spec.ts` | ⏳ | 完成标准 3 |
| V-064 | `useQuerySync` + 路由：加载时读取 URL、状态变化写入 URL（replace）、后退时状态跟随、`reset()` | `composables/useQuerySync.spec.ts` | ⏳ | 完成标准 3 |
| V-065 | Mock 登录：合法邮箱 + ≥8 位密码成功；非法邮箱 / 短密码 400（“At least 8 characters”） | `stores/auth.spec.ts` | ⏳ | TBD-02 |
| V-066 | 登录后 sessionStorage 只有用户资料，不含密码 / token；退出清除会话（接口失败也清除） | `stores/auth.spec.ts` | ⏳ | §1.4 凭据红线 |
| V-067 | 冒烟：App 挂载后落到登录页，0 console error / 0 Vue warning；en / zh-CN（common + menu）key 一致 | `smoke.spec.ts` | ⏳ | 回归修改：T00 |
| V-068 | 回归：外壳测试改为挂载根 router-view；菜单测试改为 41 个子路由；adapter 注册数 4 | `layout/*.spec.ts`、`mock/adapter.spec.ts` | ⏳ | 回归修复：T03 |
| V-069 | 浏览器：41 个路径逐个打开（ComingSoon 显示规格、`?tab=` 刷新保持）、`/foo` 404、登录 → 回跳、Sign out；三种宽度无横向滚动；0 console error / warning | 本机 `npm run dev` | ⏳ | §4 第 2、5、6 条 |
| V-070 | DevBanner“全部失败”时登录显示错误条，恢复后可登录 | 本机浏览器 | ⏳ | §4 第 3 条 |
| V-071 | `npm run typecheck` / `npm run test` / `npm run build` 通过 | 本机命令 | ⏳ | |


---

## T05 通用组件（2026-11-26）

结果：⏳ 已编写、待本机运行。每个组件：渲染 / 交互 / 边界。

| 编号 | 对象 | 渲染 | 交互 | 边界 | 文件 | 结果 |
|---|---|---|---|---|---|---|
| V-072 | PageHeader | h1 + 副标题 + actions | actions 插槽内容可点（插槽） | 无副标题 / 无 actions 时不渲染 | components/display.spec.ts | ⏳ |
| V-073 | AppBreadcrumb | 分组 / 列表链接 / 详情 #id | 首页链接（aria-label） | path / titleKey 覆盖当前路由 | display.spec.ts | ⏳ |
| V-074 | StatCard | 千分位、±delta 文案 | 点击 / Enter / Space 发出 click；role=link、tabindex | delta null → “— vs prev. period”；na → N/A；null → “—”；不可点时无 tabindex | display.spec.ts | ⏳ |
| V-075 | StatusTag | EnumOption 色调 + 文案 | 切换语言后文案变化 | 兜底色调；null → “—” | display.spec.ts | ⏳ |
| V-076 | GradeTag | A–D + 读屏文字 | —（无交互） | UNKNOWN / null → Unknown 虚线 | display.spec.ts | ⏳ |
| V-077 | EmptyState / LoadingState / ErrorState | 标题 / role=status / role=alert + 说明 | action、Retry 发出事件 | 行数夹在 1–20；无 action 不渲染按钮；无 error 时默认文案 | display.spec.ts | ⏳ |
| V-078 | RawValue / StatusBar / AppTimeline | 原样显示 / 数量 / 事件 | 药丸点击发出、当前项不重复发出 | 未知数量 “—”；时间线 XSS 文本不执行；空时间线 | display.spec.ts | ⏳ |
| V-079 | FilterPanel | 标签 + Search / Reset | 提交只输出非空、去空格的值 | 仅空格视为空；Reset 发出 reset + search({}) | components/data.spec.ts | ⏳ |
| V-080 | DataTable + useTable | 行、“—”、caption、分页 | 排序表头是 button（aria-label、aria-sort 变化、请求带 sort）；勾选 → 批量栏；全选本页 | Loading → Empty → Error（[503]）→ Retry → 数据 → 静默刷新失败显示旧数据警告 | data.spec.ts | ⏳ |
| V-081 | AppPagination | 显示总数 | 下一页 → change(2,10) | 改条数回第 1 页；同一页不发出；10/20/50 | data.spec.ts | ⏳ |
| V-082 | DateRangePicker | 预设按钮 + aria-pressed | 点预设发出 | 自定义起止颠倒 → 行内错误且不发出；有效区间发出；365 / all；`checkRange` | data.spec.ts | ⏳ |
| V-083 | DetailDrawer | 标题 + 内容 | 关闭 → update:modelValue(false) | <560px 全宽 | components/overlays.spec.ts | ⏳ |
| V-084 | ExportDialog | TBD-24 说明、列复选框 | 导出调用 getRows + downloadCsv（所选列）并关闭 | 不选列时提示且不取数 | overlays.spec.ts | ⏳ |
| V-085 | ImportDialog | 合法来源警告、必需列 | 填写来源 / 许可 / 文件 → 预检显示行列数、分隔符、公式行数 | 三项必填提示；非 UTF-8 文件被拒 | overlays.spec.ts | ⏳ |
| V-086 | CompanySelector | — | 选中发出 id 与公司 | 250 ms 防抖只发最后一次；空关键词不请求；失败进入 error | overlays.spec.ts | ⏳ |
| V-087 | ContactSelector | 无公司时禁用 + 提示 | 设置公司后加载联系人 | 换公司清空选择；加载失败进入 error | overlays.spec.ts | ⏳ |
| V-088 | ConfirmDialog + useConfirm | 消息按纯文本显示、危险按钮 | Confirm → true；Cancel → false | Esc → false；新开取消旧的；旧 id 结算被忽略 | composables/useConfirm.spec.ts | ⏳ |
| V-089 | useTable | 加载参数 | 排序循环、query 重置页码与选择、本页选择 | 空页回退；硬失败清空、静默失败保留并标记 stale；乱序响应忽略 | composables/useTable.spec.ts | ⏳ |
| V-090 | usePolling | 立即执行 + 按间隔 | stop() | 不重叠；返回 false 停止；隐藏暂停 / 可见恢复（visibilityState）；失败继续 | composables/usePolling.spec.ts | ⏳ |
| V-091 | useAsync | loading / data | retry 重用参数 | 失败不抛出、转 ApiError、清空 data；只认最新 | composables/useAsync.spec.ts | ⏳ |
| V-092 | csv.ts | BOM、表头规范化 | 别名映射 | `;` / TAB、带引号换行与转义引号、空行、非 UTF-8、缺列、无数据行、超行数、公式样值、模板 BOM | utils/csv.spec.ts | ⏳ |
| V-093 | 组件展示页 | `/dev/components`，3 个区块 | 表格有行 | dev 路由不进侧栏；挂载时 0 console error / 0 Vue warning | views/gallery.spec.ts | ⏳ |
| V-094 | 回归 | — | — | menu.spec 排除 dev 路由后仍是 41 条 | layout/menu.spec.ts | ⏳ |
| V-095 | 浏览器：Gallery 0 控制台警告；键盘操作 ConfirmDialog（Esc）、排序表头、StatCard；三种宽度无横向滚动 | — | — | — | 本机 `npm run dev` | ⏳ |
| V-096 | `npm run typecheck` / `npm run test` / `npm run build` | — | — | — | 本机命令 | ⏳ |


---

## T06 图表组件（2026-11-26）

结果：⏳ 已编写、待本机运行。

| 编号 | 用例 | 验证方式 | 结果 | 备注 |
|---|---|---|---|---|
| V-097 | `escapeHtml` 转义 tooltip 文字；`withAlpha`；日期按语言格式化、无效日期 “—” | charts/options.spec.ts | ⏳ | |
| V-098 | 折线：总数 / 天数 / 峰值摘要；category 轴 + 一条面积折线；≤31 点显示圆点；tooltip 转义 | options.spec.ts | ⏳ | 数据 → option 纯函数 |
| V-099 | BarList：Top N + Other(n)、宽度、占比；总数 0 / 未知 → “—” | options.spec.ts | ⏳ | |
| V-100 | Donut：按等级配色、跳过 0 扇区、占比、tooltip 转义 | options.spec.ts | ⏳ | |
| V-101 | Funnel：环节 / 累计转化；分母 0 → “—”（不是 0% 或 NaN）；最小宽度 4% | options.spec.ts | ⏳ | |
| V-102 | Column：每个系列一组柱、未知值为空缺、合计、空判断、tooltip 转义 | options.spec.ts | ⏳ | |
| V-103 | LineChart：创建一个实例、aria 摘要；容器 resize → `chart.resize()`；卸载 → `dispose()` + observer 断开；数据变化只 setOption 不重建；空 / 全 0 → EmptyState 不建图，有数据后再建、再变空时销毁；keep-alive 重新激活 resize 不销毁 | charts/components.spec.ts | ⏳ | 完成标准 2（重绘、无泄漏） |
| V-104 | BarList：按钮行 + aria-label、Other 不可点、点击下钻、可排除行、总数 0 显示 “—”、空态 | components.spec.ts | ⏳ | |
| V-105 | DonutChart：中心总数、图例 aria、聚焦高亮扇区 + 其他变淡、点图例 / 扇区发出 select、总数 0 空态 | components.spec.ts | ⏳ | |
| V-106 | FunnelChart：环节 / 累计文案、分母 0 “—”、按钮发出阶段、首阶段 0 空态 | components.spec.ts | ⏳ | |
| V-107 | ColumnChart：两组 bar、HTML 图例、aria 摘要、无数据空态 | components.spec.ts | ⏳ | |
| V-108 | 回归：展示页 4 个区块，0 console error / warning | views/gallery.spec.ts | ⏳ | 回归修改：T05 |
| V-109 | echarts chunk 只含 line / bar / pie，记录各 chunk 大小 | `$env:VITE_ENABLE_GALLERY="true"; npm run build:only; npm run check:bundle` | ⏳ | 完成标准 1 |
| V-110 | 浏览器：窗口缩放、侧栏折叠时图表重绘；切换路由后无内存泄漏警告；三种宽度无横向滚动 | 本机 `npm run dev` → `/dev/components` | ⏳ | 完成标准 2 |
| V-111 | `npm run typecheck` / `npm run test` / `npm run build` 通过 | 本机命令 | ⏳ | |

---

## T07 Dashboard（2026-11-30）

| 编号 | 用例 | 验证方式 | 结果 | 备注 |
|---|---|---|---|---|
| V-T07-001 | /dashboard/overview 返回必需字段 | dashboard-handlers.spec.ts | ✅ | |
| V-T07-002 | emailsDelivered 始终为 null，deliveryEventsReliable 始终为 false（EMAIL-FLOW §7） | dashboard-handlers.spec.ts | ✅ | SMTP ACCEPTED ≠ DELIVERED |
| V-T07-003 | delta 为 null 或有限数字，不伪造百分比 | dashboard-handlers.spec.ts | ✅ | 分母为 0 时返回 null |
| V-T07-004 | totalCompanies = 86（与种子一致） | dashboard-handlers.spec.ts | ✅ | |
| V-T07-005 | /dashboard/leads-trend 返回正确天数的点 | dashboard-handlers.spec.ts | ✅ | |
| V-T07-006 | 趋势 total <= totalCompanies（新增公司数 ≤ 总数） | dashboard-handlers.spec.ts | ✅ | |
| V-T07-007 | /dashboard/country-stats items 数量之和等于 total（= 86） | dashboard-handlers.spec.ts | ✅ | |
| V-T07-008 | /dashboard/source-stats items 数量之和等于 total | dashboard-handlers.spec.ts | ✅ | |
| V-T07-009 | source-stats total = 86 | dashboard-handlers.spec.ts | ✅ | |
| V-T07-010 | /dashboard/grade-stats items 数量之和等于 total（= 86） | dashboard-handlers.spec.ts | ✅ | |
| V-T07-011 | /dashboard/conversion 各阶段单调递减（漏斗逻辑正确） | dashboard-handlers.spec.ts | ✅ | |
| V-T07-012 | funnel 阶段[0].count + excluded ≤ 86 | dashboard-handlers.spec.ts | ✅ | |
| V-T07-013 | /dashboard/followup-stats counts 与数组长度一致 | dashboard-handlers.spec.ts | ✅ | |
| V-T07-014 | /dashboard/pending-replies count ≥ 0 | dashboard-handlers.spec.ts | ✅ | |
| V-T07-015 | overview 的 pendingReplies = pending-replies 的 count | dashboard-handlers.spec.ts | ✅ | |
| V-T07-016 | /activities 最多 8 条、按时间降序 | dashboard-handlers.spec.ts | ✅ | |
| V-T07-017 | activity items 有 type/text/at/route 字段 | dashboard-handlers.spec.ts | ✅ | |
| V-T07-018 | 自动回复和退信不计入活动回复（kind=REPLY 或无 kind） | dashboard-handlers.spec.ts | ✅ | |
| V-T07-019 | npm run typecheck 0 错误 | 命令行 | ✅ | 同时修复 T05 ImportDialog 回归 |
| V-T07-020 | npm run build 成功 | 命令行 | ✅ | DashboardView-*.js 36.68 kB, echarts-*.js 510.10 kB |
| V-T07-021 | npm run check:no-mock 通过 | 命令行 | ✅ | 24 files scanned |
| V-T07-022 | 各区块独立失败（DevBanner 全部失败验证） | Playwright headless（check-devbanner2.mjs）| ✅ | 8 Retry buttons；KPI 1块+图表7块各自独立 |
| V-T07-023 | 1440/1024/390 无页面级横向滚动 | Playwright headless（validate-t07.mjs）| ✅ | scrollWidth==clientWidth 三宽度全通过 |
| V-T07-024 | 语言切换 en/zh-CN，无裸 key | Playwright headless（validate-t07.mjs）| ✅ | 仪表板/Dashboard，0 bare keys both |
| V-T07-025 | 控制台 0 error、0 Vue warning（三宽度）| Playwright headless | ✅ | 1440/1024/390 全通过 |
| V-T07-026 | 待处理回复提醒条文字正确、Open Inbox 按钮 | Playwright headless | ✅ | "7 customer replies waiting for manual handling..." |
| V-T07-027 | Empty dataset 模式：趋势/活动/漏斗空态、提醒消失 | Playwright + DevBanner | ✅ | 截图 T07_empty_devbanner.png |
| V-T07-028 | 所有按钮/链接有可访问名称；StatCard role=link；range aria-pressed | Playwright headless | ✅ | 115 focusable elements |
| V-T07-029 | 修复 pendingAlert 文字错误（误用 followupApprovalNote） | 浏览器验证发现 → 直接修复 | ✅ | en/zh-CN dashboard.ts 各 79 key 对齐 |

**产物大小（T07 build）**

| chunk | 原始 | gzip |
|---|---|---|
| DashboardView-*.js | 36.68 kB | 11.03 kB |
| echarts-*.js | 510.10 kB | 173.70 kB |
| element-plus-*.js | 1,038.45 kB | 341.58 kB |
| index-*.js | 198.10 kB | 75.65 kB |


---

## T00–T07 自检与修复（2026-11-30）

自检方式：`typecheck / test / build / check:no-mock` + Chrome（Tabbit / Playwright）逐页核对。下表为本轮新增或更新状态的用例（编号继续 `V-T07-xxx` 之外的 `V-SC-xxx`）。

| 编号 | 用例 | 验证方式 | 结果 | 备注 |
|---|---|---|---|---|
| V-SC-001 | ConfirmDialog 点 × 关闭时 Promise 以 `false` 结束 | `composables/useConfirm.spec.ts`（直接调用 el-dialog 的 `handleClose`） | ✅ | 修复前会超时挂起 |
| V-SC-002 | ConfirmDialog Cancel 按钮、遮罩/Esc 两条路径都以 `false` 结束 | 同上 | ✅ | `before-close` |
| V-SC-003 | 浏览器：DevBanner 两个开关真正驱动 mockControls | `layout/AppLayout.spec.ts`（DevBanner 单独挂载 + 点击 checkbox input） | ✅ | 修复前点击无效 |
| V-SC-004 | Dashboard 处理器在“空数据”开关下所有计数为 0、数组为空 | `dashboard/dashboard-handlers.spec.ts` V-T07-019 | ✅ | 9 个端点全覆盖 |
| V-SC-005 | 关闭“空数据”后数字恢复（86） | 同文件 V-T07-020 | ✅ | |
| V-SC-006 | 手机宽度回到桌面时抽屉同步关闭 | `stores/app.spec.ts` 新增同步用例 | ✅ | |
| V-SC-007 | 面包屑详情页后缀带空格（`Company Detail #1042`） | `components/display.spec.ts` | ✅ | |
| V-SC-008 | `fmtLongDate` 随语言变化（en / zh-CN / 无效值 `—`） | `utils/format.spec.ts` | ✅ | |
| V-SC-009 | 浏览器：登录 → Dashboard，0 console error / 0 Vue warning | Chrome（Tabbit） | ✅ | |
| V-SC-010 | 浏览器：侧栏折叠持久化、Ctrl+K、<768 抽屉 + Esc | Chrome | ✅ | `pcb.sidebarCollapsed=1`，rail 64px |
| V-SC-011 | 浏览器：DevBanner “全部失败” → 8 个区块独立 Error + Retry，KPI 无缓存数字 | Chrome | ✅ | 截图见 VUE-PROGRESS |
| V-SC-012 | 浏览器：DevBanner “空数据” → KPI / 图表 / 跟进 / 活动全部空态 | Chrome | ✅ | 修复后通过 |
| V-SC-013 | 浏览器：切换简体中文，0 裸 key、`<html lang>` 同步、日期本地化 | Chrome | ✅ | `仪表板`、`7 条客户回复等待人工处理…` |
| V-SC-014 | 浏览器：`?range=7` 同步与数字变化；KPI 卡跳转 `/crm/companies` | Chrome | ✅ | |
| V-SC-015 | 1440 / 1024 / 390 无页面级横向滚动 | Chrome `scrollWidth == clientWidth` | ✅ | 390px StatCard 长标签已修 |
| V-SC-016 | `/dev/components`、ComingSoon、404 无控制台错误 | Chrome | ✅ | |
| V-SC-017 | `npm run typecheck` 0 错误 | 本机 | ✅ | |
| V-SC-018 | `npm run test` 全部通过 | 本机 | ✅ | 30 文件 / 236 用例 |
| V-SC-019 | `VITE_USE_MOCK=false npm run build` + `check:no-mock` | 本机 | ✅ | 24 files scanned |
| V-SC-020 | 与原型同种子核对 Dashboard 不依赖时钟的卡片与分布 | 独立重放原型 `mock.js` 生成器（Python）对照页面 | ✅ | 公司 86 / 联系人 128 / 新增 14 / 合格 27 / 活跃商机 20；国家、来源、等级、漏斗、待处理回复逐一相同 |
| V-SC-021 | 邮件类指标（Sent / Accepted / Replied / Reply Rate） | 同种子对照 | ⚠️ 说明 | 依赖页面加载时刻 `now`，原型自身刷新也会变；同一时刻算法一致，故不写“完全一致” |

---

## T08 Lead Generation（2026-11-30）

### 单元测试（`tests/unit/leadgen/`，31 个新用例）

handler 测试（`leadgen-handlers.spec.ts`，23 个，ticker 禁用后手动 `stepTasks` 保证确定性）：

| 编号 | 用例 | 结果 | 备注 |
|---|---|---|---|
| V-T08-001 | GET /sources：6 源、能力标签、凭据掩码（仅后 4 位）、无 demo 调节参数泄漏 | ✅ | `••••3f2a` |
| V-T08-002 | PUT /sources/:id/config 校验（provider/license 必填、credential≥8、rateLimit 1–600） | ✅ | |
| V-T08-003 | POST /sources/:id/test：NOT_CONFIGURED→400；LINKEDIN 保持 BLOCKED；成功最多 CONNECTED、永不 VERIFIED | ✅ | |
| V-T08-004 | 不可用源（NOT_CONFIGURED/BLOCKED/disabled）选入搜索 → 409 + 每源原因 | ✅ | |
| V-T08-005 | POST /search 校验（country/keyword/limit/sources 必填） | ✅ | |
| V-T08-006 | 每选中源创建一个任务（TBD-03） | ✅ | |
| V-T08-007 | 幂等重放：同 `Idempotency-Key` 返回同一 search | ✅ | |
| V-T08-008 | 关键词含 `zero` → 0 条结果（正常空态，不伪造） | ✅ | |
| V-T08-009 | 关键词含 `fail` → 任务 FAILED → retry 尝试 2 → 完成，尝试/日志保留 | ✅ | |
| V-T08-010 | retry 状态保护（非 FAILED/PARTIAL → 409） | ✅ | |
| V-T08-011 | 协作取消：cancelRequested → 下个检查点停止，已存记录保留 | ✅ | |
| V-T08-012 | 聚合状态：全 FAILED→FAILED；混合→PARTIAL_SUCCESS（TBD-03） | ✅ | |
| V-T08-013 | GET /crawl-tasks 统计 + 过滤器（状态/源/搜索） | ✅ | |
| V-T08-014 | 种子历史 S-0001…S-0005 状态与 stored 数 | ✅ | 164 结果 |
| V-T08-015 | 日志脱敏（credential/secret 掩码） | ✅ | |
| V-T08-016 | 导入结果 CREATED（新公司） | ✅ | |
| V-T08-017 | ALREADY_IMPORTED（幂等重导） | ✅ | |
| V-T08-018 | LINKED_EXISTING（同域名关联来源） | ✅ | |
| V-T08-019 | SENT_TO_REVIEW（疑似重复送审核，不自动合并） | ✅ | |
| V-T08-020 | ALREADY_IN_REVIEW | ✅ | |
| V-T08-021 | POST /imports 批次 IMP-xxxx（最小实现，T09 接历史页） | ✅ | |
| V-T08-022 | 404（未知 search/task/raw）与 forceEmpty（数据空、源配置保留） | ✅ | |
| V-T08-023 | 未注册路径（暂停任务）→ 501 明确不可用 | ✅ | TBD-03 |

组件测试（`leadgen-components.spec.ts`，8 个）：SourceChips 不可用源禁用 + 原因 tooltip + 切换 emit；TaskProgress 百分比 / 不确定条（无 %）/ Queued；helpers（dur、errMsg 错误包、isRunning、idem 唯一性）。全部 ✅。

### 浏览器自检（Playwright Chrome，`scripts/validate-t08.mjs` — 65/65 通过）

| 编号 | 用例 | 结果 | 备注 |
|---|---|---|---|
| V-T08-B01 | 1440/1024/390 × 4 页无页面级横向滚动 | ✅ | `scrollWidth == clientWidth` |
| V-T08-B02 | 全流程 0 控制台错误 / 0 Vue warning（含 zh-CN） | ✅ | |
| V-T08-B03 | 搜索页 6 个源芯片；不可用源禁用（4 个） | ✅ | 业务规则即规则本身 |
| V-T08-B04 | DE / PCB Manufacturer 搜索 → 任务到终态（PARTIAL_SUCCESS）→ 结果表 10 行 | ✅ | 截图 T08_1440_search.png |
| V-T08-B05 | 结果全部带 `[DEMO]` 标记、邮箱全部 `*.example`，无真实样式行 | ✅ | |
| V-T08-B06 | 勾选行 → Import to CRM → 确认 → 幂等结果汇总对话框 | ✅ | T08_import_summary.png |
| V-T08-B07 | `zero` 关键词 → 0 条结果 + 空态（无错误） | ✅ | |
| V-T08-B08 | `fail` 关键词 → FAILED 可见 + 重试按钮可用 | ✅ | T08_fail_trigger.png |
| V-T08-B09 | SPA 离开再返回，轮询恢复、任务推进到终态（keep-alive） | ✅ | |
| V-T08-B10 | 历史页 5 条种子搜索列出 | ✅ | |
| V-T08-B11 | 任务页 ≥5 统计卡、任务行、详情抽屉可开 | ✅ | |
| V-T08-B12 | 数据源页 6 卡、凭据仅 `••••` + 后 4 位、无明文 key | ✅ | 修复“卡片不渲染”后通过 |
| V-T08-B13 | 保存配置 → CONFIGURED/CONNECTED；测试后卡片无 VERIFIED | ✅ | |
| V-T08-B14 | zh-CN 全部 4 页无裸 key、有中文文案 | ✅ | 修复 `idle*` 缺失后通过 |
| V-T08-B15 | DevBanner 全部失败 → history 出现 Retry 错误态 | ✅ | T08_fail_all.png |
| V-T08-B16 | DevBanner 空数据 → history 空态 | ✅ | T08_empty_data.png |
| V-T08-B17 | `npm run typecheck` 0 错误 | ✅ | |
| V-T08-B18 | `npm run test` 全部通过 | ✅ | 32 文件 / 268 用例 |
| V-T08-B19 | `npm run build` 成功 | ✅ | GlobalSearchView 38.91 kB |
| V-T08-B20 | `npm run check:no-mock` 通过 | ✅ | 54 files scanned |

### 结论

T08 完成标准与 §4 通用完成标准全部满足；浏览器自检 65/65 通过。自检发现并已修复 3 个真实问题（Data Sources 页不加载、`leadgen.results.idle*` i18n key 缺失、`helpers.ts` 重复导入）。


---

## T08 Lead Generation — 补充验证（2026-12-01）

重新执行 
ode scripts/validate-t08.mjs + 
ode scripts/check-t08-a11y.mjs，共 76 个检查，全部通过。

| 编号 | 用例 | 结果 | 备注 |
|---|---|---|---|
| V-T08-R01 | validate-t08.mjs 65/65（2026-12-01 重跑） | ✅ | 与初版结果一致 |
| V-T08-R02 | check-t08-a11y.mjs 11/11（4 页可访问性 + 业务规则） | ✅ | 4 个禁用芯片有 title 说明 |
| V-T08-R03 | 无可用源时提交 → validation error（非 submit disabled） | ✅ | 搜索页 form submit 校验 |
| V-T08-R04 | leadgen.ts en/zh-CN 各 297 key 一致 | ✅ | 静态比较 |
| V-T08-R05 | npm run test 268/268 通过 | ✅ | |
| V-T08-R06 | npm run typecheck 0 错误 | ✅ | |
| V-T08-R07 | npm run build 成功 | ✅ | GlobalSearchView 38.91 kB |

---

## T09 Data Center — 测试报告（2026-12-01）

### 1. 命令与结果

| 命令 | 结果 |
|---|---|
| `npx vue-tsc --noEmit -p tsconfig.json` | **0 错误** |
| `npx vite build` | **成功** 16.52s（`RawDataView` / `DataCleaningView` / `DuplicateReviewView` / `ImportHistoryView` / `rawActions` / `useCompanyImport` chunk 均在产物中） |
| `npx vitest run` | **35 文件 / 302 用例全部通过**（原 32 文件/268 + 新增 3 文件/34） |
| `node scripts/validate-t09.mjs` | **76/76 检查通过**（Chrome headless，1440 / 1024 / 390 + zh-CN + 三态） |

### 2. 单元测试（V-T09-001 … 034）

| 文件 | 用例 | 覆盖 |
|---|---|---|
| `tests/unit/datacenter/normalize.spec.ts` | V-T09-001…019（19） | 公司名（去空白/标题化/法人形式拆分/规则关闭只 trim）、`normKey`、国家（别名/ISO/未知→错误+建议不自动套用）、URL（补 https / 去 www / SSRF 拒绝 IP+localhost / ftp 与无点域名 warning）、邮箱（小写 VALID / 无效不修复 / FREEMAIL / DOMAIN_MISMATCH）、公式注入（`isFormulaLike`、含公式单元格的行 FAILED）、完整记录 CLEANED 且电话归一 `+49301234567`、未知国家 FAILED + suggestion |
| `tests/unit/datacenter/dedupe.spec.ts` | V-T09-020…026（7） | 同名同国 55（strong + DOMAIN_DIFF）、同名异国 20（不 suspect）、域名根 25 + 名称 20 = 45 达阈值、同电话 20、邮箱域=对方网站域 45（strong）、FREEMAIL 不作域名证据、分数上限 99 |
| `tests/unit/datacenter/import.spec.ts` | V-T09-027…034（8） | 预检 1 create / 1 link / 2 invalid（行号 [4,5]）、导入后 success+duplicates+failed+skipped === total 且 PARTIAL_SUCCESS、逐行结果 `['CREATED','LINKED','FAILED','FAILED']`、失败行不建公司、缺少 source/licence/必需列 → 400、CRM_PAIR MERGE → RESOLVED + B 归档 + 联系人累加、二次 resolve 409 / 同 key 重放成功、非法合并字段 400、已导入记录 `correctNormalized` → 409 |

### 3. 浏览器自检（validate-t09.mjs，76 项）

| 分组 | 检查项 | 结果 |
|---|---|---|
| 三宽度 | 1440 / 1024 / 390 × 4 页 = 12 项"无页面级横向滚动" | ✅ |
| 控制台 | 三宽度各 0 console error / 0 Vue warning；中文轮 0/0；1440 全流程 0/0 | ✅ |
| Raw Data | 8 个状态胶囊、All 带计数 181、20 行、可访问名称、`?status=` 同步、筛选结果全部"Not processed"、抽屉 3 页签、`?raw=` 同步、Trace 页签渲染关联与处理历史 | ✅ |
| Data Cleaning | 4 统计卡、5 规则开关、5 页签、`?tab=FAILED` 同步、9 条失败记录带原因、失败报告 CSV 下载、Ready 页签 20 个完整度条 | ✅ |
| Duplicate Review | 5 统计卡、4 案件、`?case=` 同步、3 条证据、9 行字段对比、可访问名称、逐字段合并 6 个选择、确认对话框 `Confirm merge · DR-0002`、合并后状态 Resolved、已处理案件离开 Open 列表 | ✅ |
| Import History | 5 统计卡、4 批次、成功列高亮、批次抽屉逐行结果（14 个标签）、`?batch=` 同步、错误 CSV 下载 `IMP-0001-errors.csv` | ✅ |
| 导入端到端 | 新建导入对话框 → 上传 4 行 CSV → 预检 **1 新建 / 1 关联 / 0 送审 / 2 无效**（无效原因 Unrecognized country、Formula-like value）→ 确认 → 打开 IMP-0005 → 4 行逐行结果 → **Partial success** → 公式行被拒绝写入 | ✅ |
| i18n | zh-CN 4 页 0 裸 key、0 console error（截图 `T09_zh_imports.png`） | ✅ |
| 三态 | `Fail all requests` 4 页均出现 ErrorState + Retry；`Empty dataset` 4 页均出现 EmptyState 且 0 行 | ✅ |

### 4. 完成标准对照

| 完成标准 | 结果 | 证据 |
|---|---|---|
| 导入含重复/格式错误/公式单元格的 CSV，结果分为新建/关联/送审/跳过/失败，计数与原型一致 | ✅ | 浏览器端 IMP-0005：预检 1/1/0/2，批次 Partial success（Created 1 / Linked 1 / Failed 2），逐行 Created / Linked to existing / Failed（Unrecognized country）/ Failed（Formula-like value）；单测 V-T09-027/028 |
| 合并后被合并公司出现在归档中，联系人数量正确转移 | ✅ | 单测 V-T09-031：B 进入 `archived`（`mergedInto=A`、`archivedBy` 含案件号）、`kept.contacts = a.contacts + b.contacts`、companies 不再含 B；浏览器端 DR-0002 合并后状态 Resolved 并离开 Open 列表 |
| 单元测试：标准化函数（域名、国家、公司名）、去重评分 | ✅ | normalize.spec.ts（19）+ dedupe.spec.ts（7） |

### 5. 自检中发现并修复的问题

| 问题 | 处理 |
|---|---|
| "Empty dataset" 对 Data Center 4 个列表无效（行仍在） | `src/mock/datacenter.ts` 的 rawPage / normalizedPage / duplicatePage / importPage 改用 `visible(...)` |
| 自检脚本首次运行无浏览器 | `chromium.launch({ executablePath: '/usr/bin/chromium' })` |
| 详情抽屉与更正抽屉共用 `.detail-drawer` 类导致选择器歧义（脚本侧） | 断言改用 `.el-drawer.open` |
| a11y 判定未计入 `<label for>` 关联（脚本侧误报） | 检查器加入 `labels` / 占位符 / 祖先 `aria-label`，并排除 Element Plus 分页内部 |

### 6. 截图

`docs/screenshots/`：`T09_{1440,1024,390}_{raw,cleaning,duplicates,imports}.png`、`T09_raw_drawer.png`、`T09_cleaning_failed.png`、`T09_duplicate_open.png`、`T09_duplicate_merge.png`、`T09_duplicate_resolved.png`、`T09_import_batch.png`、`T09_import_preview.png`、`T09_import_result.png`、`T09_zh_imports.png`、`T09_state_error.png`、`T09_state_empty.png`。

---

## T09 Data Center — 重验证（2026-12-02）

| 编号 | 用例 | 结果 | 备注 |
|---|---|---|---|
| V-T09-R01 | validate-t09.mjs 76/76（2026-12-02 重跑，Windows 本机） | ✅ | 修复脚本硬编码 /usr/bin/chromium 路径 |
| V-T09-R02 | npm run typecheck 0 错误 | ✅ | |
| V-T09-R03 | npm run build 成功（25.11s） | ✅ | |
| V-T09-R04 | npm run test 302/302 通过 | ✅ | |
| V-T09-R05 | 导入预检：1 新建/1 关联/0 送审/2 无效（Unrecognized country + Formula-like value） | ✅ | 完成标准 1 |
| V-T09-R06 | 确认导入后 IMP-0005 生成，4 行结果，PARTIAL SUCCESS | ✅ | 完成标准 1 |
| V-T09-R07 | 公式行报 Failed，不写入 CRM | ✅ | 完成标准 1 |
| V-T09-R08 | 合并后 DR-0002 状态 Resolved，离开 Open 列表 | ✅ | 完成标准 2 |
| V-T09-R09 | zh-CN 4 页 0 裸 key | ✅ | |
| V-T09-R10 | Fail-all 4 页各自 ErrorState+Retry | ✅ | §4 通用标准 3 |
| V-T09-R11 | Empty dataset 4 页各自 EmptyState | ✅ | §4 通用标准 3 |

---

## T10 CRM ①：Companies + Company Detail — 测试报告（2026-12-02）

### 1. 执行命令

| 命令 | 结果 |
|---|---|
| `npm run typecheck` | ✅ 0 错误 |
| `npm run build` | ✅ 56.84s；`CompaniesView`、`CompanyDetailView` 与 8 个页签组件均为独立 chunk（懒加载证据） |
| `npm run test` | ✅ 36 文件 / 322 用例全部通过 |
| `node scripts/validate-t10.mjs` | ✅ 75/75 通过（Chrome headless，1440/1024/390 + zh-CN + 三态） |

### 2. 单元测试（`tests/unit/crm/crm-handlers.spec.ts`，20 个）

| 编号 | 用例 | 结果 | 备注 |
|---|---|---|---|
| V-T10-001 | `GET /companies` 统计与种子一致、只返回活动记录 | ✅ | total/archived 与库一致；A+B+C+D+unknown = total |
| V-T10-002 | 归档公司仅在 `archived=1` 时列出 | ✅ | 归档后活动列表不含该 id，归档列表带 `archiveReason` |
| V-T10-003 | `GET /companies/{id}` 返回详情 + stage + version；不存在 404 | ✅ | |
| V-T10-004 | 手动设 REPLIED → 422 | ✅ | 状态未被写入 |
| V-T10-005 | LOST 无原因 → 400；有原因 → 任务全部 CANCELLED | ✅ | `stopState=CANCELLED`，`stopReason='Lead status → LOST'` |
| V-T10-006 | WON 取消开放跟进 | ✅ | `stopped>0` 且任务全部 CANCELLED |
| V-T10-007 | NURTURE 暂停而非取消 | ✅ | `stopState=PAUSED` |
| V-T10-008 | 离开 DO_NOT_CONTACT 需要原因 | ✅ | 无原因 400；有原因成功 |
| V-T10-009 | 陈旧版本保存 → 409 且不覆盖新值 | ✅ | 后保存者 409；库中保留先保存者的值 |
| V-T10-010 | 手工改等级需要原因并记入 history | ✅ | 无原因 400；有原因 changes 含 leadGrade |
| V-T10-011 | 归档为软删除（邮件/联系人/贸易记录保留）且可恢复 | ✅ | 归档前后计数一致；恢复后回到活动列表 |
| V-T10-012 | 归档公司不可编辑、不可重复归档 | ✅ | PUT/DELETE 均 409 |
| V-T10-013 | 新联系人邮箱状态 UNVERIFIED；无邮箱则不猜 | ✅ | `CT-#####` 编号；email null → emailStatus null |
| V-T10-014 | 同公司重复邮箱 → 409 | ✅ | |
| V-T10-015 | 改邮箱后状态重置为 UNVERIFIED | ✅ | 先置 VALID，改邮箱后回到 UNVERIFIED |
| V-T10-016 | BOUNCED 不能手工设置或清除 | ✅ | 手工设 BOUNCED → 400；已 BOUNCED 改为 VALID → 409 |
| V-T10-017 | 贸易记录按币种分列、仅 HS 8534 计 PCB | ✅ | 分币种求和 = 记录金额总和 |
| V-T10-018 | 自动回复/退信不计回复，delivered 恒为 null | ✅ | 注入 AUTO_REPLY + BOUNCE + 1 真实回复：replies 仅 +1、pending +1 |
| V-T10-019 | 时间线分类计数 = 事件总数，可按分类过滤 | ✅ | |
| V-T10-020 | 跟进任务只读列表（状态/停止原因） | ✅ | 归档/状态变更后的结果可读 |

### 3. 浏览器自检（`scripts/validate-t10.mjs`，75 项）

| 分组 | 检查 | 结果 |
|---|---|---|
| 三宽度 | 1440/1024/390 × 列表页与详情页无页面级横向滚动、0 console error、0 Vue warning（12 项） | ✅ |
| Companies | 5 统计卡、2 状态胶囊、7 筛选、10 数据列、10 行、可访问名称、等级卡筛选写入 `?grade=A` 且结果全为 A、归档页签写入 `?archived=1`、新建对话框打开、缺少来源说明被拒绝 | ✅ |
| Detail | 头部渲染、8 个页签、默认页签不写入 URL、Send Email 禁用且提示 T12、阶段条、可访问名称 | ✅ |
| 懒加载 | 点击 Trade Records 后 URL 写入 `?tab=trade-records`，并首次请求 `CompanyTradeTab` chunk | ✅ |
| Trade | 4 项汇总、记录行、币种不求和说明 | ✅ |
| Email | 6 项计数、SMTP ≠ 送达说明、delivered 显示 N/A | ✅ |
| Contacts | 联系人行 + 可达性徽章、无来源被拒绝、新增后出现在列表 | ✅ |
| Sources | 主来源说明、来源记录行或种子记录说明 | ✅ |
| AI | 分数分解或空状态、fixture/TBD 标注 | ✅ |
| Timeline | 8 个分类胶囊、11 个事件按天分组 | ✅ |
| Overview | PCB business match 区块 | ✅ |
| 状态规则 | REPLIED 禁选、LOST 打开原因对话框、无原因被拒绝、改为 LOST 成功 | ✅ |
| 跟进 | 停止/关闭分区、LOST 后任务为 Cancelled | ✅ |
| 归档/恢复 | 归档确认、只读横幅、仅 Restore、活动列表搜索 0 行、归档页签可见、恢复后 Edit 回归 | ✅ |
| URL 状态 | 浏览器后退离开 Contacts、前进回到 `?tab=contacts` | ✅ |
| i18n | zh-CN 列表/详情/时间线 0 裸 key、0 console error | ✅ |
| 三态 | fail-all → 列表 ErrorState+Retry、详情 ErrorState；empty dataset → 两页 EmptyState 且 0 行 | ✅ |

### 4. 截图（`docs/screenshots/`）

`T10_{1440,1024,390}_companies.png`、`T10_{1440,1024,390}_detail.png`、`T10_company_form.png`、`T10_detail_overview.png`、`T10_timeline.png`、`T10_status_reason.png`、`T10_followup.png`、`T10_archived.png`、`T10_zh_detail.png`、`T10_state_error.png`、`T10_state_empty.png`。

### 5. 未覆盖项

| 项 | 原因 |
|---|---|
| 双标签页并发编辑 409 的浏览器端复现 | 每个页面实例持有独立内存 mock 库，同源双标签页无法共享写入；规则由 V-T10-009 覆盖，UI 冲突提示由 `CompanyFormDialog` 的 conflict 分支渲染 |
| 自动回复/退信的浏览器展示 | 演示种子不含这类入站邮件（与原型一致，Phase 6/T13 由 IMAP 同步产生）；规则由 V-T10-018 覆盖 |

## T11 CRM ②：Contacts + Lead Pipeline + Trade Records + Customer Timeline — 测试报告（2026-12-02）

### 1. 执行命令

| 命令 | 结果 |
|---|---|
| `npm run typecheck` | ✅ 0 错误 |
| `npm run build` | ⚠️ 被沙箱拒绝（清理 `dist/assets` 时需授权，用户取消；未重试）。改用 `npx vite build --outDir .build-t11 --emptyOutDir` 验证：✅ 22.99s，`ContactsView` / `LeadPipelineView` / `TradeRecordsView` / `CustomerTimelineView` 各自成 chunk |
| `npm run test` | ✅ 37 文件 / 334 用例全部通过 |
| `node scripts/validate-t11.mjs` | ✅ 77/77 通过（Chrome headless，1440/1024/390 + zh-CN + 三态） |

### 2. 单元测试（`tests/unit/crm/crm-t11.spec.ts`，12 个）

| 编号 | 用例 | 结果 | 备注 |
|---|---|---|---|
| V-T11-001 | 联系人列表返回 128 条活动记录与 5 项统计 | ✅ | 可联系 + 未验证 + 已阻止 + 无邮箱 = 128 |
| V-T11-002 | 按可达性筛选不猜测邮箱 | ✅ | `contactability=NO_EMAIL` 的行 `email` 全为 null |
| V-T11-003 | 「无邮箱」「其他职位」「已归档」「关键词」筛选 | ✅ | 无邮箱行 `emailStatus` 也为 null；OTHER 排除已知职位 |
| V-T11-004 | 按公司筛选 | ✅ | 行均属该公司 |
| V-T11-005 | 贸易记录 114 条 / 未关联 6 / 已关联 108 / 币种清单 / 金额未知 | ✅ | 与原型 `GET /customs/records` 一致 |
| V-T11-006 | 未关联、PCB 证据、HS 前缀筛选 | ✅ | |
| V-T11-007 | 联系人导入预览：域名匹配、未知公司 / 非法邮箱 / 公式注入被拒 | ✅ | 4 行 → 1 可建、3 无效 |
| V-T11-008 | 导入联系人状态 UNVERIFIED、来源 CSV_IMPORT、按幂等键重放 | ✅ | 重放不新增记录，返回同一批次号 |
| V-T11-009 | 导入缺来源或许可依据 → 400 | ✅ | |
| V-T11-010 | 关联需证据；重复关联同公司 409；取消关联需理由并写历史 | ✅ | history 同时保留关联证据与取消理由；未关联记录再取消 → 409 |
| V-T11-011 | 海关导入按 `importer_domain` 关联、未知进口商保持未关联 | ✅ | 3 行 → 1 关联 / 1 未关联 / 1 失败；HS 8473 → VERIFY、金额缺失为 null |
| V-T11-012 | 有金额无币种的行无效（不设默认币种） | ✅ | 预览 `valid=0`，错误信息提到 Currency |

### 3. 浏览器自检（`scripts/validate-t11.mjs`，77 项）

| 分组 | 检查 | 结果 |
|---|---|---|
| 三宽度 | 1440/1024/390 × 4 页无页面级横向滚动、0 console error、0 Vue warning（18 项） | ✅ |
| Contacts | 5 统计卡、2 状态胶囊、4 筛选、10 数据列、10 行、总数 128、可访问名称、「无邮箱」卡筛选写入 `?contactability=NO_EMAIL` 且 10 行全部显示 "No email"、Add Contact 需选公司（未选被拒）、导入对话框列出 `company_domain`/`full_name` | ✅ |
| Pipeline | 5 列、Replied 列锁定、73 张卡、销售阶段 5 项、可访问名称、拖拽 New Lead→Contacted 并即时保存、"Move to" 中 Replied 禁用、方向键把卡移回 New Lead、失败（fail next）后卡片回到原列并提示回滚 | ✅ |
| Trade Records | 5 统计卡、NOT_CONFIGURED + 币种说明、6 筛选、11 数据列、总数 114、未关联 6、可访问名称、未关联筛选写入 `?link=UNLINKED` 且返回 6 行、记录抽屉（HS + demo 声明）、关联对话框（名称不足以关联的提示、空表单被拒） | ✅ |
| Customer Timeline | 最近更新 8 家、选择后 `?company=` 写入、阶段条 9 段、8 个分类胶囊 + 8 个事件、Clear 回到最近列表 | ✅ |
| i18n | zh-CN 4 个页面 + 时间线公司视图 0 裸 key、0 console error、0 Vue warning | ✅ |
| 三态 | fail-all → 4 页 ErrorState+Retry；empty dataset → 4 页 EmptyState 且 0 行 / 0 卡 | ✅ |

### 4. 截图（`docs/screenshots/`）

`T11_{1440,1024,390}_{contacts,pipeline,trade-records,timeline}.png`、`T11_contacts_no_email.png`、`T11_pipeline.png`、`T11_trade_unlinked.png`、`T11_trade_link.png`、`T11_timeline_company.png`、`T11_zh.png`、`T11_state_error.png`、`T11_state_empty.png`。

### 5. 未覆盖项

| 项 | 原因 |
|---|---|
| 拖拽的浏览器自动化使用合成 `DragEvent` | Playwright 的 `dragTo` 走鼠标事件，HTML5 `dragstart`/`drop` 不稳定；脚本用 `DataTransfer` 派发原生事件（与真实拖拽走同一套 handler），并用「仅下一次请求失败」验证回滚 |
| 导入「执行」全流程（选文件 → 预览 → 提交）的浏览器验证 | 需构造真实 CSV 文件上传；规则由 V-T11-007/008/011/012 在处理器层覆盖，页面只做了对话框打开与列名校验 |
| 贸易记录「更换公司」后旧公司的证据清理 | 原型与当前实现都把证据留在记录 history（不删除），跨公司归属规则属 TBD-28/15 |

## T12 Email ①：Email Accounts + Email Templates + 写信组件 — 测试报告（2026-12-02）

### 1. 执行命令

| 命令 | 结果 |
|---|---|
| `npx vue-tsc --noEmit -p tsconfig.json` | ✅ 0 错误 |
| `npm run build` | ✅ `✓ built in 56.27s`；`EmailAccountsView` 15.23 kB、`EmailTemplatesView` 12.32 kB、`useEmailComposer` 0.20 kB |
| `npm run check:no-mock` | ✅ 149 个文件扫描，无 mock 代码或演示数据泄漏 |
| `npm run check:bundle` | ✅ echarts chunk 无未注册图表类型 |
| `npx vitest run` | ✅ 38 文件 / 361 用例全部通过 |
| `node scripts/validate-t12.mjs` | ✅ 53/53 通过（Chrome headless，1440/1024/390 + zh-CN + 三态） |

### 2. 单元测试（`tests/unit/email/email-t12.spec.ts`，27 个）

| 编号 | 用例 | 结果 | 备注 |
|---|---|---|---|
| V-T12-001 | 种子账号 2 个，AC-1 双 CONNECTED、AC-2 SMTP AUTH_FAILED | ✅ | 与原型一致 |
| V-T12-002 | 账号响应不含 `password` 字段 | ✅ | 只回 `credentialHint` |
| V-T12-003 | SMTP 与 IMAP 分别测试，互不影响 | ✅ | 只测 SMTP 时 IMAP 仍为原状态 |
| V-T12-004 | 修改 SMTP 主机 → 两个状态均为 NOT_TESTED 且 `retestRequired` | ✅ | **完成标准 3** |
| V-T12-005 | 仅改名称不重置状态 | ✅ | 连接参数未变 |
| V-T12-006 | 停用账号会暂停其 QUEUED 任务 | ✅ | 任务变 PAUSED，无残留 QUEUED |
| V-T12-007 | SSRF：`127.0.0.1` 主机被拒 400 | ✅ | |
| V-T12-008 | `precheck` 返回固定九项且无阻断 | ✅ | account/limit/company/recipient/suppression/validity/reply/duplicate/content |
| V-T12-009 | 同一收件人 + 主题 7 天内重复 → `duplicate` 阻断 | ✅ | **完成标准 2** |
| V-T12-010 | 被抑制地址 → `suppression` 阻断并给出原因 | ✅ | **完成标准 2** |
| V-T12-011 | 同公司未处理回复 → `reply` 阻断 | ✅ | **完成标准 2** |
| V-T12-012 | 未知变量、未解析变量 → `content` 阻断 | ✅ | |
| V-T12-013 | `approved:false` 与缺省 `approved` 均 422，且不创建任务 | ✅ | **完成标准 1** |
| V-T12-014 | 审批通过后任务为 QUEUED，事件 `['APPROVED','QUEUED']` | ✅ | |
| V-T12-015 | 同一幂等键重放返回同一任务 + `replayed: true` | ✅ | |
| V-T12-016 | 预检阻断时发送返回 409 | ✅ | |
| V-T12-017 | `scheduleAt` 在过去 → 400 | ✅ | |
| V-T12-018 | 模板列表 8 条 + 分类计数 + 变量清单 | ✅ | |
| V-T12-019 | 未知变量 / 花括号不配对 / `<script>` 均 400 | ✅ | |
| V-T12-020 | 只有主题或正文变化才升版本 | ✅ | 改名称不升版本 |
| V-T12-021 | 版本冲突 409 | ✅ | |
| V-T12-022 | 被活动引用的模板删除 → 409 | ✅ | |
| V-T12-023 | 有发送历史的模板 → `{deleted:false, disabled:true}` 且 `enabled=false` | ✅ | |
| V-T12-024 | 复制模板 → v1 且名称含 `(copy)` | ✅ | |
| V-T12-025 | 预览渲染变量并报告 `unknown` / `missing` | ✅ | |
| V-T12-026 | IMAP 未连接时同步 → 409 | ✅ | |
| V-T12-027 | 同步任务可按 id 查询 | ✅ | |

### 3. 浏览器自检（`scripts/validate-t12.mjs`，53 项）

| 分组 | 检查 | 结果 |
|---|---|---|
| 三宽度 | 1440/1024/390 × 2 页无页面级横向滚动、0 console error、0 Vue warning（12 项） | ✅ |
| Email Accounts | 2 个种子账号、AC-1 双 CONNECTED、AC-2 SMTP AUTH FAILED、凭据掩码 `••••a1b2` / `••••9x7q`、8 个数据列、Test SMTP 提示 `AUTH FAILED — 535 5.7.8 …`、Test IMAP 成功、编辑抽屉、密码占位符 `Set (••••a1b2) — leave blank to keep`、重测提示、改主机后两个状态均 NOT TESTED、重测后恢复双 CONNECTED | ✅ |
| Email Templates | 8 个模板、All + 6 分类胶囊、编辑器显示版本/Uses/预览、未知变量标记为阻止保存、保存未知变量被拒（`Unknown variable(s): {{unknown_var}} …`）、改正文 → `Saved as v2`、分类过滤返回 1 条 | ✅ |
| 写信组件 | 公司详情页 Send Email 可用、对话框打开、审批勾选存在、页脚 `Queued ≠ sent`、九项检查 + 人工审批行共 10 行、未勾选时提交禁用、勾选后可提交 | ✅ |
| i18n | zh-CN 两页 + 模板编辑器 0 裸 key、0 console error、0 Vue warning | ✅ |
| 三态 | fail-all → 两页 ErrorState+Retry；empty dataset → 两页 EmptyState 且 0 行 / 0 项 | ✅ |

### 4. 端到端发送（手工脚本验证，脚本已删除）

公司详情 → Send Email → 选择 `purchasing@demo01.example` → 主题 + 含 `{{contact_name}}` 的正文 → 预览渲染为 `Hello [DEMO] Contact 1001-A, …` 且提示 `All variables resolved` → 勾选审批 → 提示 `100131 queued for purchasing@demo01.example — not sent yet. The SMTP result appears in Sent Emails.` → 对话框关闭。
检查行实测：Daily limit ok、Company warn（`Company is LOST - default marketing stopped; make sure this email is not marketing`）、Recipient ok、Suppression ok、Address validity warn（`Address is UNVERIFIED - sending policy TBD-06/11`）、Pending replies ok、Duplicate guard ok、Content ok、Human approval。

### 5. 截图（`docs/screenshots/`）

`T12_accounts_{1440,1024,390}.png`、`T12_templates_{1440,1024,390}.png`、`T12_accounts_retest.png`、`T12_templates_editor.png`、`T12_composer.png`、`T12_zh.png`、`T12_state_error.png`、`T12_state_empty.png`。

### 6. 未覆盖项

| 项 | 原因 |
|---|---|
| 未审批发送的 422 用单元测试覆盖而非浏览器 | mock adapter 只拦截应用内的 axios 实例，脚本直接 `window.fetch` 打不到 mock；422 规则由 V-T12-013 在处理器层覆盖 |
| 同步收件箱的完整轮询结果断言 | 脚本只验证 409 分支与任务可查询；成功路径需要等待 worker 两拍（约 1.4s）并依赖随机生成的回复数量，规则由 V-T12-027 覆盖 |
| OAuth 2.0 登录流程 | TBD-20，`authType` 仅作为选项存在 |
| Inbox 跳转 | T13 才实现收件箱页面 |
