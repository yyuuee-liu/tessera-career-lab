# 运行证据

## China Data Step 1–2

| 路径 | 内容 |
|---|---|
| `screenshots/china/01-source-registry.png` | 深圳/国家来源与代理映射 |
| `screenshots/china/02-jd-review.png` | JD 抽取后确认/纠错 |
| `screenshots/china/03-jd-saved.png` | 保存并刷新恢复 |
| `china/live-jd-extraction.json` | 一次真实 Live 结构化抽取 |
| `jd-import-e2e.json` | JD E2E（20 assertions） |
| `logs/e2e-jd-import.log` | JD E2E 输出 |
| `logs/typecheck-china-data.log` / `test-china-data.log` / `build-china-data.log` | 全量检查 |

## UI Refinement（历史）

| 路径 | 内容 |
|---|---|
| `screenshots/ux/00-before-home-1440.png` | 修复前首页（R2 提交） |
| `screenshots/ux/00-before-explore-1440.png` | 修复前 Explore |
| `screenshots/ux/00-before-compare-1440.png` | 修复前 Compare（R2） |
| `screenshots/ux/00-before-compare-board.png` | Compare 板改造前 |
| `screenshots/ux/01-home-1440.png` | 1440 首页 1296 shell |
| `screenshots/ux/02-home-1920.png` | 1920 首页 1320 居中 |
| `screenshots/ux/03-explore-1440.png` | 修复后 Workspace（1296） |
| `screenshots/ux/03b-explore-narrative-1440.png` | AI 解读 760px 上限 |
| `screenshots/ux/card-01-default.png` | 卡片默认 |
| `screenshots/ux/card-02-hover.png` | 卡片 Hover |
| `screenshots/ux/card-03-favorite.png` | 已收藏 |
| `screenshots/ux/card-04-compare.png` | 已比较 |
| `screenshots/ux/card-05-target.png` | 已设为目标 |
| `screenshots/ux/card-06-combined.png` | 收藏+比较+目标组合 |
| `screenshots/ux/04-explore-batch-selection.png` | 批量候选 + 开始比较 |
| `screenshots/ux/05-compare.png` | Compare 1296 + 对比板/矩阵/雷达 |
| `screenshots/ux/05a-compare-common-diff.png` | 共性与差异板 |
| `screenshots/ux/05b-compare-matrix.png` | 多维比较矩阵 |
| `screenshots/ux/06-compare-add-picker.png` | 原位添加抽屉 |
| `screenshots/ux/07-compare-after-add.png` | 原位添加后 |
| `screenshots/ux/08-compare-replaced.png` | 替换后保留维度 |
| `screenshots/ux/13-radar-mobile-390.png` | 雷达 390 移动端 |
| `screenshots/ux/10-workspace-1920.png` | 1920 Workspace |
| `screenshots/ux/11-compare-1920.png` | 1920 Compare |
| `screenshots/ux/12-profile-1920.png` | 1920 My Profile |
| `ux-stabilization.json` | UX E2E（67 assertions，雷达已禁用的当前状态） |
| `logs/e2e-ux-stabilization.log` | UX E2E 输出 |
| `logs/typecheck-ui-refinement.log` / `test-ui-refinement.log` / `build-ui-refinement.log` | 全量检查 |
| `logs/e2e-phase1-ui-refinement.log` / `e2e-phase0-ui-refinement.log` | Phase 1 / Phase 0 回归 |
| `logs/e2e-phase2bux-ui-refinement.log` / `e2e-phase2bux-recovery-ui-refinement.log` | U1–U4 / 恢复回归 |
| `logs/e2e-r1-ui-refinement.log` / `e2e-r2-ui-refinement.log` | R1 / R2 回归 |

## R2（AnalysisResult / 双模式）

| 路径 | 内容 |
|---|---|
| `screenshots/r2/01-explore-visual.png` | Explore 可视化 |
| `screenshots/r2/02-explore-narrative.png` | 同一分析 AI 解读 |
| `screenshots/r2/03-short-answer.png` | 短追问直接回答，保留 Surface |
| `screenshots/r2/04-compare-visual.png` | Compare 可视化 |
| `screenshots/r2/05-compare-narrative.png` | Compare AI 解读 |
| `r2-e2e.json` | R2 E2E（17 assertions，3 次 Live） |
| `r2-live-runs.json` | R2 Live 延迟/token/组件/预算 |
| `logs/e2e-r2.log` | R2 E2E 输出 |
| `logs/typecheck-r2.log` / `test-r2.log` / `build-r2.log` | 全量检查 |

## R1（用户理解 / 澄清 / 反馈）

| 路径 | 内容 |
|---|---|
| `screenshots/r1/01-clarify-gate.png` | Clarify Gate |
| `screenshots/r1/02-clarify-context.png` | 回答进入上下文 |
| `screenshots/r1/03-clarify-skipped.png` | 跳过并按假设分析 |
| `screenshots/r1/04-live-suggestions.png` | 真实 Live 推测 |
| `screenshots/r1/05-why-feedback.png` | 生成依据与反馈 |
| `screenshots/r1/06-understanding-conflict.png` | Profile 冲突 |
| `screenshots/r1/07-understanding-corrected.png` | 否定 UX、确认 AI PM |
| `screenshots/r1/08-live-corrected.png` | 纠正后的 Live |
| `screenshots/r1/09-understanding-reloaded.png` | 刷新后理解 |
| `r1-e2e.json` | R1 E2E（37 assertions） |
| `r1-live-runs.json` | R1 真实 Live 运行指标 |
| `r1-clarify-state.json` | 澄清答案写入 Workspace 偏好的验证 |
| `logs/e2e-r1.log` | R1 E2E 输出 |
| `logs/typecheck-r1.log` | 类型检查 |
| `logs/test-r1.log` | 48 个单测输出（R1 时） |
| `logs/build-r1.log` | 构建输出 |

## Phase 2B-UX（U1–U4）

| 路径 | 内容 |
|---|---|
| `screenshots/phase2bux/01-home-first-visit.png` | 首次首页，无默认职业 |
| `screenshots/phase2bux/02-onboarding.png` | 5 步建档 |
| `screenshots/phase2bux/03-home-profile.png` | 已建档首页 |
| `screenshots/phase2bux/04-my-profile.png` | My Profile |
| `screenshots/phase2bux/05-workspace-agent-composer.png` | Workspace 主 Agent 输入 |
| `screenshots/phase2bux/06-intent-preview.png` | 意图预览 |
| `screenshots/phase2bux/07-workspace-surface.png` | 生成完成 |
| `screenshots/phase2bux/08-task-context.png` | 对话 / action / 生成依据 |
| `screenshots/phase2bux/09-new-task-vs-new-workspace.png` | 新任务 vs 新工作台 |
| `screenshots/phase2bux/10-new-workspace.png` | 新工作台后 Profile 保留 |
| `screenshots/phase2bux/11-live-surface.png` | 真实 Live 结果 |
| `screenshots/phase2bux/12-live-context.png` | 真实 Live 生成依据 |
| `screenshots/phase2bux/13-profile-cleared-workspace-kept.png` | Profile 清空、Workspace 保留 |
| `screenshots/phase2bux/14-onboarding-skipped.png` | 全部跳过建档 |
| `screenshots/phase2bux/15-home-with-history.png` | 有历史首页 |
| `screenshots/phase2bux/16-task-context-reloaded.png` | 刷新恢复 |
| `screenshots/phase2bux/17-mobile-workspace.png` | 390px 基础可用性 |
| `phase2bux-e2e.json` | U1–U4 E2E（47 assertions） |
| `phase2bux-recovery.json` | 历史首页与刷新恢复（12 assertions） |
| `phase2bux-agent-runs.json` | 真实 Live 结构化日志 |
| `logs/typecheck-phase2bux.log` | 类型检查 |
| `logs/test-phase2bux.log` | 44 个单测输出（R1 前基线） |
| `logs/build-phase2bux.log` | 构建输出 |
| `logs/e2e-phase2bux.log` | U1–U4 E2E 输出 |
| `logs/e2e-phase2bux-recovery.log` | 首页历史 + 刷新恢复输出 |
| `logs/e2e-phase1-phase2bux.log` | Phase 1 回归 |
| `logs/e2e-phase0-phase2bux.log` | Phase 0 回归 |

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
