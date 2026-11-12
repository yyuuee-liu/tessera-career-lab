# Phase 2A · DeepSeek Live Agent 基础

> 状态：**实现完成，真实 DeepSeek Live 已调用成功**。未进入 Phase 2B。  
> 已确认保留 Phase 1 的单一 Career Workspace、四阶段流程和 Neo-Minimal Bento 视觉。

## 1. 已交付

| 能力 | 状态 |
|---|---|
| DeepSeek OpenAI-compatible Provider | ✅ |
| `POST /api/agent/task` | ✅ |
| 环境变量配置 / `.env.example` / `.env` 忽略 | ✅ |
| SurfaceDraft Zod / Catalog / ID / 父子 / 绑定 / action / 来源校验 | ✅ |
| A2UI v0.9 编译 + 官方 Renderer 二次校验 | ✅ |
| JSON/Schema 失败修复一次 | ✅ |
| 无效 JSON、非法组件、超时、网络错误测试 | ✅ |
| Mock / Live 切换 | ✅ |
| Live 失败保留 last-good + 明确错误 + 重试/切 Mock | ✅ |
| 结构化运行日志（模型、延迟、token、修复、错误） | ✅ |
| Stub SurfaceDraft 渲染证据页 | ✅ |
| 真实 Live 调用 | ✅ 已完成（本机 .env，未提交） |

## 2. 数据流

```text
用户任务
  → Agent Context（Workspace + 职业资料 + 来源 + 最近 action）
  → DeepSeek /chat/completions（JSON Output，非思考）
  → SurfaceDraft JSON
  → Zod + Catalog + 绑定/ID/action/source 校验
  → 失败：一次修复 → 再校验
  → A2UI v0.9 Compiler
  → MessageProcessor / 官方 A2uiSurface
  → A2UI action / 绑定 → Workspace State
```

## 2.1 真实 Live 结果

| 调用 | 模型 | 结果 | 延迟 | Token | 修复 |
|---|---|---|---|---|---|
| `pnpm phase2a:live`（Explore profile） | `deepseek-flash` | `ok` / `viewType=profile` / 50 components | 8298 ms | 2059 + 2631 = 4690 | 0 |
| `e2e:phase2a` UI Live call | `deepseek-flash` | `ok` / `viewType=profile` | 16944 ms | 11098 | 1 |
| `e2e:phase2a` direct Live | `deepseek-flash` | `ok` / `viewType=profile` | 11962 ms | 8703 | 1 |

- 三个调用均由服务端发起，Key 只在本地 `.env`（Git 忽略），未出现在页面、日志、响应或 dist。
- 有一次 Live 输出需要一次结构修复后通过；说明校验/修复链路生效，也说明 Prompt 还有收紧空间（Phase 2B）。
- `evidence/phase2a-live.json` 保留脱敏 meta、usage、latency 和 `draft`，不含 Key。

## 3. 配置

```bash
cp .env.example .env
# 在 .env 中设置
# DEEPSEEK_API_KEY=...
# DEEPSEEK_MODEL=deepseek-flash
# DEEPSEEK_BASE_URL=https://api.deepseek.com

pnpm dev:server   # 修改 .env 后需要重启
```

- Key 只在 Node 服务端；不进入 Vite 环境变量。
- 默认 Mock；只有用户切换 Live 才调用 DeepSeek。
- 无 Key 时 Live 明确返回 `LIVE_NOT_CONFIGURED`，不会冒充成功。
- `.env` 已被 Git 忽略；仓库只包含 `.env.example`。

### 真实 Live 冒烟

```bash
pnpm phase2a:live
```

无 Key 时退出码为 2，并写入 `evidence/phase2a-live.json` 的 `status: skipped`。有 Key 时写入真实 `meta`、usage、latency 和脱敏 `draft`；本次已执行成功。

## 4. 关键文件

```text
apps/server/src/phase2/
├── env.ts          # env + 预算 + 超时
├── deepseek.ts     # Provider / 请求体 / 错误映射
├── context.ts      # Workspace + 职业数据上下文
├── prompts.ts      # Catalog contract + JSON 示例 + repair prompt
├── draft.ts        # SurfaceDraft schema + 结构/绑定/action/source 校验
├── catalog.ts      # 服务端 Catalog + MessageProcessor 校验
├── compiler.ts     # Draft → A2UI v0.9
├── agent.ts        # Mock/Live、一次修复、元数据、日志
├── logger.ts       # 结构化 run log
└── preview.ts      # 仅用于 Stub 渲染证据

apps/web/src/product/
├── StageSurface.tsx   # Mock/Live、last-good、错误、AgentMeta
├── shell.tsx          # Mock/Live 切换
└── workspace-context.tsx
```

## 5. 测试结果

| 检查 | 结果 |
|---|---|
| `pnpm typecheck` | 5 个包通过 |
| `pnpm test` | **48 tests passed**（user-understanding 3 + user-profile 4 + career-data 5 + workspace-state 17 + server 19） |
| `pnpm build` | 成功；无 `DEEPSEEK_API_KEY` 进入 dist |
| `pnpm e2e:phase2a` | **21 assertions passed**（真实 Live 分支） |
| `pnpm e2e:phase1` | Phase 1 回归通过（43 assertions） |
| `pnpm e2e:phase0` | Phase 0 回归通过 |

Phase 2A 服务端测试覆盖：

- 合法 Draft → 编译 → 官方 Catalog 校验；
- 未知组件 / 未知 action / 不存在绑定 / 未知 source；
- 重复 ID、危险 HTML、薪资数字断言；
- 非法 JSON 修复成功；
- 非法组件修复成功；
- 修复仍失败 → `REPAIR_FAILED`；
- 超时 / 网络错误映射；
- 无 Key → `LIVE_NOT_CONFIGURED`；
- 响应不包含 API Key；Mock 不调用 provider；
- Provider 请求体：URL、Bearer 头、模型、`thinking: disabled`、`response_format: json_object`、`max_tokens`、`temperature`。

## 6. 证据

| 文件 | 内容 |
|---|---|
| `evidence/screenshots/phase2a/01-stub-surfacedraft-render.png` | Stub Draft → 官方 Renderer 最小渲染 |
| `evidence/screenshots/phase2a/02-mock-default.png` | 默认 Mock |
| `evidence/screenshots/phase2a/03-live-surface.png` | 真实 Live Surface 渲染 |
| `evidence/screenshots/phase2a/04-live-not-configured.png` | 无 Key 错误 + last-good（无 Key 分支历史证据） |
| `evidence/screenshots/phase2a/05-mock-restored.png` | 切回 Mock（无 Key 分支历史证据） |
| `evidence/phase2a-e2e.json` | 21 条断言、运行日志 |
| `evidence/phase2a-live.json` | 真实 Live meta/usage/latency/draft（脱敏） |
| `evidence/phase2a-stub-surface.json` | Stub Draft + 3 条 A2UI 消息 |
| `evidence/phase2a-agent-runs.json` | 结构化 run logs |
| `evidence/logs/{typecheck,test,build,e2e}-phase2a.log` | 运行输出 |

## 7. 当前限制

1. Live 已真实调用；但有一次输出需要一次修复，说明 Prompt/结构约束仍需在 2B 收紧。
2. Live Surface 目前包含 50 个组件，阅读密度偏高；Phase 2B 的 Compare 视图需要更明确的结构约束。
3. 一次修复只针对 JSON/Schema/结构错误；超时和网络错误不自动修复，由用户重试。
4. 模型尚未真实生成 Compare 结构性差异；Phase 2B 才做共同点/差异与 OverlapBoard。
5. `preview` 使用 Stub Draft，只证明编译/渲染链路，不是 Live 模型输出。
6. 本机 `.env` 保存了真实 Key，已 Git 忽略；不会进入提交、截图或日志。

## 8. 下一步（Phase 2B）

1. 继续用真实 Key 跑开放式 prompt，审计结构差异与来源。
2. Compare 共同点/差异视图、OverlapBoard。
3. 修复循环的 prompt 质量与 token 预算调优。
4. 若 Live 输出经常违反 Catalog，增加 few-shot 与更严格的结构约束。
