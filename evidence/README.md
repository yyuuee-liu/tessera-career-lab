# 运行证据

## Phase 2A（DeepSeek Live 基础）

| 路径 | 内容 |
|---|---|
| `screenshots/phase2a/01-stub-surfacedraft-render.png` | Stub SurfaceDraft → 官方 Renderer |
| `screenshots/phase2a/02-mock-default.png` | 默认 Mock |
| `screenshots/phase2a/03-live-surface.png` | 真实 Live Surface |
| `screenshots/phase2a/04-live-not-configured.png` | 无 Key + last-good（历史错误分支） |
| `screenshots/phase2a/05-mock-restored.png` | 切回 Mock（历史错误分支） |
| `phase2a-e2e.json` | Phase 2A E2E（21 assertions，真实 Live） |
| `phase2a-live.json` | 真实 Live meta/usage/latency/draft（脱敏） |
| `phase2a-stub-surface.json` | Stub Draft + A2UI 消息 |
| `phase2a-agent-runs.json` | 结构化 run logs |
| `logs/typecheck-phase2a.log` | 类型检查 |
| `logs/test-phase2a.log` | 39 个单测输出 |
| `logs/build-phase2a.log` | 构建输出 |
| `logs/e2e-phase2a.log` | Phase 2A E2E 输出 |
| `logs/e2e-phase1-phase2a.log` | Phase 1 回归 |
| `logs/e2e-phase0-phase2a.log` | Phase 0 回归 |

## Phase 1（Career Workspace）

| 路径 | 内容 |
|---|---|
| `screenshots/phase1/01-home.png` | Bento 首页 |
| `screenshots/phase1/02-explore.png` | 职业搜索 + A2UI 档案 |
| `screenshots/phase1/03-compare.png` | 比较矩阵 |
| `screenshots/phase1/04-decide.png` | 偏好 + 分析 + 已保存依据 |
| `screenshots/phase1/05-prepare.png` | 准备清单 |
| `screenshots/phase1/06-workbench.png` | 工作台摘要抽屉 |
| `screenshots/phase1/07-after-reload.png` | 刷新恢复 |
| `screenshots/phase1/08-backtrack.png` | 回溯修改 / stale |
| `screenshots/phase1/09-mobile-home.png` | 390px 首页 |
| `screenshots/phase1/10-mobile-workspace.png` | 390px Workspace |
| `phase1-e2e.json` | 43 条断言、截图、重复 action 结果 |
| `logs/e2e-phase1.log` | Phase 1 E2E 输出 |
| `logs/test-phase1.log` | 22 个单测输出 |
| `logs/build-phase1.log` | 生产构建输出 |
| `logs/typecheck-phase1.log` | 全包类型检查 |
| `protocol/phase1-surfaces.json` | 四个阶段的真实 A2UI 消息 |
| `protocol/phase1-duplicate-action.json` | 同 actionId 两次请求的响应 |

## Phase 0（回归）

| 路径 | 内容 |
|---|---|
| `screenshots/01-initial-render.png` … `05-v1-probe.png` | Phase 0 证据 |
| `phase0-e2e.json` | Phase 0 E2E |
| `logs/e2e.log` | Phase 0 E2E 输出 |
| `logs/server.log` | mock agent HTTP / A2UI / action 日志 |
| `protocol/session-response.json` | Phase 0 初始消息 |
| `protocol/action-request.json` / `action-response.json` | Phase 0 action 往返 |
| `npm/*.json` | A2UI 包元数据与 integrity |

## 复现

```bash
pnpm dev:server > /tmp/server.log 2>&1
pnpm dev:web > /tmp/web.log 2>&1

pnpm e2e:phase0
pnpm e2e:phase1
```

E2E 使用本机 Chrome，可用 `CHROME_PATH` / `BASE_URL` 覆盖。

## 注意

- 截图中的职业内容是显式标注的 Mock 示例，不是真实职业数据，也没有薪资数字。
- 日志保留多轮运行记录；`phase1-e2e.json` 和 `phase0-e2e.json` 记录各自实际断言。
- 时间戳为 UTC；界面显示 Asia/Shanghai。
