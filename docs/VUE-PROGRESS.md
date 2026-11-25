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
