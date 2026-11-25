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
