# Phase 1 · 验收报告

> 执行日期：2026-11-11  
> 状态：**Phase 1 实现完成，等待人工验收；未进入 Phase 2。**

## 1. 交付结果

| 项 | 结果 |
|---|---|
| 主路由 | `/`（Home）与 `/workspace?stage=explore|compare|decide|prepare` |
| 阶段结构 | 单一 Career Workspace + 阶段进程条，无四个平级导航 |
| 任务入口 | 首页自然语言输入；Workspace 内紧凑输入 |
| Intent Router | `POST /api/intent`，确定性 Mock |
| A2UI | 四个阶段各一个 surface，官方 Renderer + Basic Catalog + `EvidenceChip` |
| 数据 | 32 个 Mock 目录条目、8 个 Mock 画像、1 个 Mock 来源、0 条薪资观察 |
| 状态 | Workspace v2 + localStorage 恢复；Phase 0 v1 自动迁移 |
| 一致性 | ActionQueue + actionId 服务端去重 + surfaceEpoch 门控 |
| Phase 0 回归 | `/phase0` 页面与 Phase 0 E2E 保留并通过 |

## 2. 环境与版本

| 项 | 值 |
|---|---|
| OS | macOS |
| Node | `v24.15.0` |
| pnpm | `11.28.5` |
| 浏览器 | Chrome `157.0.8103.40`（Playwright Core 本机 Chrome） |
| React | `19.3.1` |
| A2UI | `@a2ui/react@0.15.0` + `@a2ui/web_core@0.15.0` |
| Schema | `zod@3.25.76` |
| 构建 | Vite `7.3.8` / TypeScript `5.9.3` |
| 数据 | `@tessera/career-data` Phase 1 Mock |

## 3. 运行与测试命令

```bash
pnpm install --frozen-lockfile
pnpm dev:server
pnpm dev:web

pnpm typecheck
pnpm test
pnpm build
pnpm e2e:phase0   # /phase0 回归
pnpm e2e:phase1   # Phase 1 主验收
```

### 3.1 结果

```text
pnpm typecheck
  packages/protocol        Done
  packages/career-data     Done
  packages/workspace-state Done
  apps/server              Done
  apps/web                 Done

pnpm test
  packages/career-data     5 tests passed
  packages/workspace-state 17 tests passed (Phase 0 9 + Phase 1 8)
  合计 22 tests passed

pnpm build
  278 modules transformed
  ProductApp JS   51.61 kB | gzip 16.42 kB
  catalog chunk  502.75 kB | gzip 141.47 kB
  index JS       243.46 kB | gzip 74.34 kB

pnpm e2e:phase0
  5 screenshots, E2E PASSED（Phase 0 回归）

pnpm e2e:phase1
  43 assertions passed
  10 screenshots
  no page errors / no console errors
```

原始输出：

- `evidence/logs/typecheck-phase1.log`
- `evidence/logs/test-phase1.log`
- `evidence/logs/build-phase1.log`
- `evidence/logs/e2e-phase1.log`
- `evidence/phase1-e2e.json`
- `evidence/phase0-e2e.json`（回归）

## 4. Phase 1 E2E 覆盖（43 assertions）

| 组 | 验证内容 |
|---|---|
| 首次进入 | 定位文案、自然语言输入、四个阶段模块、Mock 标识；首页无四页主导航 |
| Intent 路由 | “了解技术美术”进入 Explore；任务行保留原始 narrative |
| Explore | 角色搜索、别名、A2UI 档案、EvidenceChip、加入比较 |
| Compare | 两个职业、职责/技能维度、矩阵内容、角色移除 |
| Decide | A2UI TextField、偏好写入、stale 标记、显式更新、分析满足/待确认、保存依据 |
| Prepare | 目标职业、5 项清单、Checkbox 写回 |
| 工作台 | 抽屉展示已保留职业、比较、依据、偏好、准备进度 |
| 刷新 | 恢复阶段、依据、清单进度、勾选状态、URL stage |
| 回溯 | 移除比较职业后 Decide 变 stale、已保存依据不丢失；清空比较集合后仍可操作 |
| 重复 Action | 服务端同 actionId 返回 `deduplicated: true`，serverRevision 不变 |
| 连续点击 | 重复点击加入比较不产生重复职业 |
| 异步乱序 | 延迟旧 surface 响应，旧响应被丢弃，新职业 surface 获胜 |
| 移动端 | 390px Home/Workspace 无水平溢出 |
| 稳定性 | 无 page error、无 console error |

关键证据：

- `evidence/phase1-e2e.json`（43 条断言、截图列表、duplicateAction 结果）
- `evidence/protocol/phase1-surfaces.json`（四个阶段的真实 A2UI 消息）
- `evidence/protocol/phase1-duplicate-action.json`（同 actionId 两次请求）
- 服务端日志 `evidence/logs/server.log`

## 5. 截图

| 截图 | 内容 |
|---|---|
| `phase1/01-home.png` | Neo-Minimal Bento 首页 |
| `phase1/02-explore.png` | Explore 列表 + A2UI 档案 |
| `phase1/03-compare.png` | 比较矩阵 |
| `phase1/04-decide.png` | 偏好 + 分析 + 已保存依据 |
| `phase1/05-prepare.png` | 目标职业 + 准备清单 |
| `phase1/06-workbench.png` | 工作台抽屉 |
| `phase1/07-after-reload.png` | 刷新恢复 |
| `phase1/08-backtrack.png` | 回溯修改与 stale |
| `phase1/09-mobile-home.png` | 390px 首页 |
| `phase1/10-mobile-workspace.png` | 390px Workspace |

## 6. 与需求的对应

| 需求 | 实现 |
|---|---|
| 首页定位 + 任务输入 + 四阶段 | Home Hero + TaskInput + 四阶段 Bento 模块 |
| Explore 搜索/档案/加入比较 | 确定性列表 + A2UI 档案 + action |
| Compare 已选与基础对比 | chips + 维度控制 + A2UI 矩阵 |
| Decide 偏好与基础分析 | A2UI 偏好表单 + 分析卡（满足/不满足/待确认） |
| Prepare 准备清单 | A2UI CheckBox 清单 + 目标职业 |
| 全局当前任务/已选/返回 | TaskLine + StageRail + WorkbenchDrawer + 浏览器返回 |
| 非强制线性 | 阶段条任意进入；空态可操作 |
| Agent 选阶段 | `/api/intent` 确定性 Router |
| 共享 Workspace | v2 store + localStorage + 阶段指纹 |
| 回溯修改 | stale 标记 + 保留 savedFindings/preparationItems |
| 减少重复导航 | 无四页主导航；一个 rail、一行 task line、一个抽屉 |
| A2UI 生成任务界面 | 四阶段 surface；无 React 硬编码分析/矩阵/档案 |
| 视觉 | 青柠/炭黑/白/雾灰，Bento，大圆角，轻阴影 |
| Phase 0 保留 | `/phase0` + Phase 0 E2E + 原单测 |

## 7. 明确未完成（Phase 2+）

- 真实 LLM / Live 模式、失败回退与流式生成。
- 自然语言重排比较、复杂对比、交集/差异视图。
- 多 surface 并发、跨标签页同步。
- 单轮模拟面试、语音、简历解析（Phase 3/后续）。
- 真实职业来源、薪资观察、JobPosting 适配器。
- 品牌视觉定稿、逐像素参考图对齐、完整 a11y 与性能优化。
- 账号/云同步/权限。

## 8. 已知限制

1. 数据全部为 **Mock 示例**；没有薪资数字，也没有真实职业研究结论。
2. Intent Router 是确定性规则，不是 LLM；复杂自然语言可能走澄清。
3. 服务端 session 在内存；重启后新建 session，但本地 Workspace 会恢复。
4. ActionQueue 串行发送，一致性优先、吞吐次之。
5. 当前会话没有可读取的 TaskLab 参考图文件；视觉按给定色板与 Bento 约束实现，可在提供图后做视觉对齐。
6. 移动端 Compare 退化为纵向卡片，不呈现完整矩阵。

## 9. 验收清单

- [ ] 首页信息架构与自然语言入口符合预期。
- [ ] 单一 Workspace + 阶段进程条符合预期，无四个平级导航。
- [ ] 四阶段基础流程与共享状态可用。
- [ ] 回溯修改、刷新恢复、stale 行为可接受。
- [ ] A2UI 四阶段 surface 与 React Shell 边界可接受。
- [ ] Mock 数据标识与“无薪资数字”边界可接受。
- [ ] 视觉方向（青柠/炭黑/白/雾灰 + Bento）可接受。

确认后进入 Phase 2；本次不自动跨阶段。
