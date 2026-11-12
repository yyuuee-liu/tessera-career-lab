# Phase 2B-UX · U1–U4 交付

> 状态：**U1–U4 完成，等待确认**。U5/U6 未开发。  
> 未改 A2UI v0.9、DeepSeek Provider、Mock/Live、Workspace State 与同步机制。

## 1. 本轮范围

| 阶段 | 交付 |
|---|---|
| U1 | UserProfile、5 步可跳过建档、My Profile 编辑/清空、独立持久化 |
| U2 | 首页首次/历史状态、自然语言主入口、无默认职业、新任务/新工作台 |
| U3 | Workspace 主 Agent 输入、意图预览、生成状态、快捷追问、调整任务 |
| U4 | TaskConversation、A2UI action 时间线、生成依据与上下文抽屉 |

U5（复杂 A2UI 组件、OverlapBoard）、U6（PreferenceEditor、决策表、移动专项）未开始。

## 2. 状态隔离

```text
UserProfile（tessera.career-lab.profile.v1）
  长期背景 / 目标 / 地点 / 默认偏好
        │ 只作为 Agent 默认上下文，不自动写任务
WorkspaceState（tessera.career-lab.workspace.v1）
  当前工作台的职业、比较、偏好、依据、准备、阶段
        │
TaskConversation（tessera.career-lab.task-conversation.v1）
  当前任务的用户消息、意图、A2UI action、生成结果
```

规则：

- 建档可跳过，不阻断探索；Profile 为空时 Agent 明确不假设用户背景。
- Profile 变化不静默覆盖 Workspace；清空 Profile 不影响 Workspace。
- 新任务：保留 Workspace，清空 TaskConversation，开始新对话。
- 新工作台：二次确认后清空 Workspace + TaskConversation，保留 Profile。
- 只有收到明确任务输入或重新生成时才再次调用 Agent。

## 3. 关键体验

### 首页

- 自然语言输入是主入口；Profile 是辅助卡片。
- 首次进入不预选职业、不设置目标职业；技术美术只出现在示例建议。
- 无 Profile / 无 Workspace、已建档、有历史任务分别展示不同状态。
- 有历史时同时提供“继续”“新任务”“新工作台”。

### 建档

5 步：当前阶段 → 教育/专业 → 已有背景 → 未来目标 → 地点与偏好。  
每步可跳过；“稍后完善”保存当前内容；My Profile 可逐组清空或整体清空。

### Agent

- Workspace 顶部全宽 Agent Composer，不再是右上角搜索框。
- 输入后先显示意图预览（阶段、预选职业、置信度），确认后进入生成。
- 生成中显示骨架，完成后显示 AgentMeta（Mock/Live、模型、延迟、token、修复）。
- 支持快捷追问、“调整任务”回填，以及“上下文与生成依据”抽屉。
- 抽屉展示用户消息、意图、A2UI action、生成结果、使用的 Profile 与 Workspace、来源。

## 4. 截图

| 文件 | 内容 |
|---|---|
| `evidence/screenshots/phase2bux/01-home-first-visit.png` | 首次首页：无默认职业，输入为主 |
| `02-onboarding.png` | 5 步建档 |
| `03-home-profile.png` | 已建档首页 |
| `04-my-profile.png` | My Profile |
| `05-workspace-agent-composer.png` | Workspace 主 Agent 输入 |
| `06-intent-preview.png` | 意图预览 |
| `07-workspace-surface.png` | 生成完成（Mock） |
| `08-task-context.png` | 对话、action、生成依据 |
| `09-new-task-vs-new-workspace.png` | 工作台抽屉中的两种操作 |
| `10-new-workspace.png` | 新工作台（Profile 保留） |
| `11-live-surface.png` | 真实 Live 结果 |
| `12-live-context.png` | 真实 Live 的生成依据 |
| `13-profile-cleared-workspace-kept.png` | 清空 Profile 后 Workspace 保留 |
| `14-onboarding-skipped.png` | 全部跳过建档 |
| `15-home-with-history.png` | 有历史记录的首页 |
| `16-task-context-reloaded.png` | 刷新后对话/状态恢复 |
| `17-mobile-workspace.png` | 390px 基础可用性（非 U6 专项） |

## 5. 测试

| 检查 | 结果 |
|---|---|
| `pnpm typecheck` | 6 个包通过 |
| `pnpm test` | **51 tests passed**（server 22 + workspace 17 + career 5 + profile 4 + understanding 3） |
| `pnpm build` | 成功 |
| `pnpm e2e:phase2bux` | **47 assertions passed**（含真实 Live、新任务/新工作台、Profile 隔离） |
| `pnpm e2e:phase2bux:recovery` | **12 assertions passed**（首页历史、刷新恢复） |
| `pnpm e2e:phase1` | Phase 1 回归通过 |
| `pnpm e2e:phase0` | Phase 0 回归通过 |

真实 Live（本轮 UI，带 Profile）：

- 模型：`deepseek-flash`
- viewType：`condition_decision`
- 延迟：21319 ms
- token：12240（prompt 6364 / completion 5876）
- 组件：47
- 修复：1（首次结构未通过，修复后成功）
- 生成内容明确使用 My Profile 的背景（视觉传达 / 品牌设计师 / Figma）与地点（上海 / 杭州）。

## 6. 已知限制

1. U5 未做组件预算，本次 Live 仍生成 40 个组件；下一步需要限制 section/组件数。
2. U6 未做 OverlapBoard、PreferenceEditor、DecisionConditionTable；Compare 仍使用现有矩阵。
3. 移动端只做了基础可用性与顶栏收敛，未做 U6 的 Compare 专项。
4. TaskConversation 仅保留当前任务最近 60 条事件；新任务清空。
5. Profile 目前是本机 localStorage，没有账号/云同步。

## 7. 下一步

确认 U1–U4 后进入 U5/U6：A2UI 预算、Compare 共同/差异板、决策偏好编辑与条件表、移动 Compare。
