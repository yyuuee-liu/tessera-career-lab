# Tessera Career Lab

> Phase 0 — A2UI 协议 / 依赖 Spike。**不是完整 Alpha 应用**，四个产品模块尚未实现。

本仓库对应 `docs/PRD-v1.2_Alpha.md` 的 Phase 0：验证官方 A2UI React Renderer、锁定协议与依赖版本、跑通「合法 A2UI 消息 → React 组件 → data binding → action 回传」，并给出 Workspace State 与 A2UI Surface 的同步设计。

## 结论先行

| 项 | 结论 |
| --- | --- |
| A2UI 协议 | 锁定 **v0.9 线**：wire envelope 使用 `v0.9`；运行时接受 `v0.9.1` envelope 并归一化为 `v0.9`。不使用 v1.0。 |
| React Renderer | `@a2ui/react@0.15.0`（官方），只暴露 `v0_8` / `v0_9` 入口，README 明确 “v0.9 Native”。 |
| Core | `@a2ui/web_core@0.15.0`（官方），Basic Catalog 声明 `protocolVersion: 0.9`。 |
| v1.0 核验 | 浏览器实测：v1.0 basic surface 可被同一个 `A2uiSurface` 挂载；但 React 包没有 v1.0 入口，且 v1.0 schema 会拒绝 v0.9 字段（UAX #31 组件 id、`Text variant: h2`）。**不混用**。 |
| PoC 状态 | 组件渲染、data binding、action 回传、刷新恢复全部通过自动化验证。 |
| 依赖锁 | `pnpm-lock.yaml` + 精确版本，见 [依赖锁定](docs/phase0/05-dependency-lock.md)。 |

## 运行

环境：macOS，Node 24.15.0，pnpm 11.28.5（本仓库用 bundled pnpm 验证）。

```bash
cd tessera-career-lab
pnpm install --frozen-lockfile

# 终端 A：Mock Agent（端口 8787）
pnpm dev:server

# 终端 B：Vite 前端（端口 5173）
pnpm dev:web
```

打开 <http://127.0.0.1:5173>。顶部 `MOCK AGENT` 标识表示当前没有调用真实 LLM。

可选验证：

```bash
pnpm typecheck
pnpm test          # Workspace State 同步 / reducer 单元测试（9 个）
pnpm build         # Web 生产构建
pnpm e2e           # 需要两个 dev server 已启动；生成 evidence/phase0-e2e.json
```

`/probe-v1.html` 是**仅用于证据**的 v1.0 兼容性探针，不属于产品页面。

## 目录

```text
tessera-career-lab/
├── apps/
│   ├── server/                 # Express mock agent：生成 A2UI 消息、处理 action
│   └── web/                    # React + Vite + 官方 A2UI React Renderer
│       ├── probe-v1.html       # v1.0 兼容性探针（证据页）
│       └── src/
│           ├── a2ui/catalog.tsx    # Basic Catalog + 自定义 EvidenceChip
│           ├── lib/api.ts
│           └── App.tsx             # Shell、processor、同步桥、日志面板
├── packages/
│   ├── protocol/               # 无框架协议 / Workspace / action 合同
│   └── workspace-state/        # Zustand store、reducer、surface sync、测试
├── docs/
│   ├── PRD-v1.2_Alpha.md
│   └── phase0/                 # Phase 0 报告与设计
├── evidence/                   # 实际运行截图、日志、原始 JSON
└── scripts/e2e-phase0.mjs      # Playwright 验收脚本（使用本机 Chrome）
```

## 文档索引

- [Phase 0 总结报告](docs/phase0/README.md)
- [01 协议与 Renderer 兼容性核验](docs/phase0/01-protocol-compatibility.md)
- [02 PoC 与运行证据](docs/phase0/02-poc-and-evidence.md)
- [03 架构方案](docs/phase0/03-architecture.md)
- [04 Workspace State ↔ A2UI Surface 同步设计](docs/phase0/04-state-sync.md)
- [05 依赖锁定清单](docs/phase0/05-dependency-lock.md)
- [06 风险与下一阶段文件计划](docs/phase0/06-risks-and-next-phase.md)

## 范围声明

- 未实现 Explore / Compare / Decide / Prepare 的完整业务功能；当前只有一个 Explore 形状的 A2UI surface，用于链路验证。
- 职业内容是显式标注的 **Phase 0 占位 fixture**，不是已核实数据，也没有任何薪资数字。
- 没有招聘爬虫、没有 LLM API Key、没有多 Agent 调度、没有账号系统。
- 下一阶段（Phase 1）的建议文件清单见 [06 文档](docs/phase0/06-risks-and-next-phase.md)。
