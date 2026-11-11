# Phase 0 总结报告：A2UI 协议 / 依赖 Spike

> 执行日期：2026-11-11  
> 状态：**已完成，等待人工验收**。未进入 Phase 1。  
> 基线 PRD：[Tessera Career Lab PRD v1.2 Alpha](../PRD-v1.2_Alpha.md)

## 1. 目标与结论

Phase 0 只回答四个问题：

1. 官方 A2UI React Renderer 与哪个协议版本兼容？
2. 能否只用官方 renderer 跑通「消息 → 组件 → data binding → action」？
3. 自定义领域组件能否注册进同一 Catalog？
4. Workspace State 与 A2UI Surface 如何同步而不互相覆盖？

结论：

| 问题 | 结论 |
| --- | --- |
| 协议 | 锁定 A2UI **v0.9 线**（`v0.9` envelope；运行时接受 `v0.9.1` 并归一化为 `v0.9`）。 |
| Renderer | `@a2ui/react@0.15.0` 官方包，使用 `@a2ui/react/v0_9` 的 `A2uiSurface`。 |
| Core | `@a2ui/web_core@0.15.0` 官方包，`MessageProcessor` + `v0_9/basic_catalog`。 |
| v1.0 | 部分能力可运行，但没有 React v1.0 入口，schema 不兼容；**Alpha 不采用**。详见 [协议核验](01-protocol-compatibility.md)。 |
| PoC | 通过。组件渲染 / 双向绑定 / action 回传 / 刷新恢复均有自动化证据。 |
| 状态同步 | 已实现可测试的桥：Workspace State 为权威，surface 绑定路径按 origin 抑制回声。详见 [同步设计](04-state-sync.md)。 |

## 2. 实际运行证据

| 证据 | 位置 | 结果 |
| --- | --- | --- |
| 初始渲染 | `evidence/screenshots/01-initial-render.png` | Basic Catalog（Column/Row/Card/Text/TextField/Button）+ 自定义 `EvidenceChip` 渲染成功 |
| 数据绑定 | `evidence/screenshots/02-data-binding.png` | TextField 输入「上海」→ 同一 data model 的第二个 Text 立即同步 → localStorage workspace 写入 |
| Action 回传 | `evidence/screenshots/03-action-roundtrip.png` | 点击「加入比较」→ `ActionPayload add_to_compare` → 服务端日志 → 3 条 `updateDataModel` → 状态/计数更新 |
| 刷新恢复 | `evidence/screenshots/04-after-reload.png` | 刷新后 Workspace State 恢复（上海 / 1 个比较职业），surface 重建但不覆盖状态 |
| v1.0 探针 | `evidence/screenshots/05-v1-probe.png` | v1.0 basic surface 可渲染；v0.9 字段被 v1.0 schema 拒绝 |
| E2E 原始结果 | `evidence/phase0-e2e.json` | `ok: true`，无 page error / console error |
| 服务端日志 | `evidence/logs/server.log` | 入站 action 含解析后的 context，如 `roleId: role-technical-artist-demo` |
| 原始 A2UI JSON | `evidence/protocol/session-response.json`、`action-request.json`、`action-response.json` | 可直接查看完整消息 |

E2E 脚本：`scripts/e2e-phase0.mjs`（Playwright Core + 本机 Chrome 157.0.8103.40）。

## 3. 验证命令与结果

```text
pnpm typecheck
  packages/protocol      Done
  packages/workspace-state Done
  apps/server            Done
  apps/web               Done

pnpm test
  Test Files  1 passed (1)
  Tests       9 passed (9)

pnpm build（@tessera/web）
  ✓ 260 modules transformed
  dist/assets/index-*.js  746.32 kB │ gzip: 216.40 kB
  ✓ built in 1.28s

pnpm e2e:phase0
  ✓ A2UI surface rendered
  ✓ Data model two-way binding
  ✓ Action round-trip
  ✓ Reload restore
  ✓ v1.0 compatibility probe
  E2E PASSED
```

## 4. 依赖锁定摘要

| 包 | 版本 | 作用 |
| --- | --- | --- |
| `@a2ui/react` | `0.15.0` | 官方 React Renderer（`A2uiSurface`、`createComponentImplementation`） |
| `@a2ui/web_core` | `0.15.0` | 官方 Core（`MessageProcessor`、Basic Catalog、Catalog/Zod schema） |
| `react` / `react-dom` | `19.3.1` | Renderer peer 要求 `^18 || ^19` |
| `zod` | `3.25.76` | Renderer peer 要求 `^3.25.76`，不可用 zod 4 |
| `zustand` | `5.1.0` | Workspace State store（vanilla store，便于 Node 单测） |
| `express` | `5.3.0` | Mock Agent HTTP 服务 |
| `vite` | `7.3.8` | Web 构建 |
| `typescript` | `5.9.3` | 类型检查 |
| `vitest` | `4.1.12` | 同步逻辑单元测试 |
| `tsx` | `4.23.15` | 服务端 TS 直接运行 |
| `playwright-core` | `1.65.0` | 使用本机 Chrome 的 E2E（不下载 Chromium） |

完整 integrity / 传递依赖 / 升级规则见 [依赖锁定清单](05-dependency-lock.md)。

## 5. 架构与状态边界（一句话版）

- **App Shell**：确定性 React，负责布局、日志、持久化、模块导航（Phase 1 扩展）。
- **A2UI Surface**：完全由 mock agent 消息生成；服务端只发送 Catalog 允许的组件名与属性。
- **Workspace State**：唯一权威业务状态；surface data model 只是任务投影。
- **同步桥**：只同步白名单 JSON Pointer；origin 标记 + 值比较抑制回声；未绑定路径留在 surface 本地。
- **Action**：A2UI `ActionPayload` → 白名单校验 → 本地确定性 reducer → HTTP 到 mock agent → 返回 A2UI 消息。

详见 [架构方案](03-architecture.md) 与 [状态同步设计](04-state-sync.md)。

## 6. 本阶段明确没有做的事

- 没有开发 Explore / Compare / Decide / Prepare 四个模块的完整功能。
- 没有接入真实 LLM，没有 API Key，没有 Live 模式。
- 没有建立 30–40 个职业目录、8–12 个深度画像或任何薪资数据。
- 没有招聘网站抓取、账号系统、向量数据库、多 Agent。
- 没有把自建 JSON renderer 冒充 A2UI；所有渲染均经过官方 `MessageProcessor` + `A2uiSurface`。
- 没有持久化 surface / 组件 JSON；只持久化 Workspace State。

## 7. 人工验收清单

- [ ] 认可协议锁定为 v0.9 线（而非 v1.0）。
- [ ] 认可 `@a2ui/react@0.15.0` + `@a2ui/web_core@0.15.0` + `zod@3.25.76` 的锁版方案。
- [ ] 认可 Workspace State 为唯一权威、surface 为可重建投影的边界。
- [ ] 认可 origin-based echo suppression 作为 Alpha 阶段的同步冲突策略。
- [ ] 认可 Phase 1 文件计划与范围，再开始 Phase 1。

验收通过后，下一步是 [Phase 1 文件计划](06-risks-and-next-phase.md#3-phase-1-建议文件计划)。

## 8. 文档索引

- [01 协议与 Renderer 兼容性核验](01-protocol-compatibility.md)
- [02 PoC 与运行证据](02-poc-and-evidence.md)
- [03 架构方案](03-architecture.md)
- [04 Workspace State ↔ A2UI Surface 同步设计](04-state-sync.md)
- [05 依赖锁定清单](05-dependency-lock.md)
- [06 风险与下一阶段文件计划](06-risks-and-next-phase.md)
