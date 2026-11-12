# R1 · 用户理解、主动澄清与可解释反馈

> 状态：**R1 完成，等待确认**。未进入 R2。  
> 保留 U1–U4、A2UI v0.9、Mock/Live、Workspace State、Profile 与四阶段结构。

## 1. 交付范围

| 能力 | 实现 |
|---|---|
| 独立 UserUnderstanding | `@tessera/user-understanding` + localStorage |
| 四种状态 | 已确认 / AI 推测 / 待确认 / 已否定 |
| 用户控制 | 确认、编辑、否定、删除、合并、转为待确认 |
| 冲突处理 | 识别与 Profile 目标冲突；可“以最新表述为准”或保留档案 |
| Clarify Gate | 关键未知触发，最多 2 问；每任务只问一轮；可跳过 |
| 推断来源 | Profile / 对话 / 操作 / AI 推测 / 用户 |
| 可解释反馈 | Why 面板、依据/假设/未知/敏感性、同意/部分/不同意 |
| 纠正进入下一轮 | 反馈写入 TaskConversation；确认/否定进入 Understanding；下一轮 Agent Context 使用 |
| 刷新持久化 | Profile、Understanding、Clarification、Feedback 均恢复 |

**未做：** R2 双模式、R3 阶段重构、任意组件预算、OverlapBoard/PreferenceEditor、移动专项。

## 2. 状态模型

```text
UserProfile（事实表单）
  └── My Profile 中的已确认事实；编辑/清空入口
UserUnderstanding（对用户的理解）
  ├── confirmed   用户确认，可用于分析
  ├── hypothesis  AI 从对话推测，不能冒充事实
  ├── open        待确认，会显著影响判断
  └── rejected    已否定，不进入 Agent Context
TaskClarification（当前任务）
  └── 每任务一轮、最多 2 个答案/跳过；答案可映射到任务偏好
TaskConversation（当前任务）
  └── 对话、A2UI action、生成、反馈；反馈进入下一轮 Context
```

- AI 推测只能以 `hypothesis` 写入，永不自动变成 `confirmed`。
- 用户确认新目标时，同维度旧推测自动转为 `rejected`。
- 已否定条目在服务端 `buildAgentContext` 中被过滤。
- 用户明确“以最新表述为准”时才更新 Profile 目标。

## 3. Clarify Gate

触发条件（同时满足才问）：

- 任务含“转行/方向/不确定/适合/该选”等不确定性；
- 缺少目标方向，或缺少决策优先级；
- 当前任务尚未问过；
- 最多 2 问。

不触发：

- “了解技术美术”这类清晰任务；
- 已确认 Profile/Understanding 或当前任务偏好已覆盖的信息；
- 已跳过的任务不会重复问。

交互：

- 单选、多选、滑块、短文本按需使用；
- 每题显示“为什么问 + 影响什么”；
- “先按现有信息分析”即可跳过；
- 答案默认只写当前任务；优先级映射到 Workspace 偏好（内容/收入/稳定性/成长/地点、时间预算→学习投入），不自动写 Profile；
- 只有用户后续在 Understanding/Profile 显式确认才进入长期资料。

## 4. 可解释与反馈

每个 Surface 下增加可展开的 **“为什么这样建议 · 使用了哪些信息”**：

- Agent notes
- 使用的 Profile
- 使用的 Understanding（含推测/确认）
- 假设
- 仍未知
- 什么条件会改变结论
- LIVE/MOCK、模型、延迟、token

反馈：

- 同意 / 部分同意 / 不同意 + 可选原因
- 写入 TaskConversation，下一轮进入 `AgentTaskRequest.feedback`
- 用户可在 Understanding 中进一步修正/否定，避免只停留在聊天记录

## 5. 真实验证案例：UX → AI 产品经理

1. Live 从“我更喜欢创意和 UX 设计，但收入也重要”中提出 2 条推测：
   - “创意与 UX 设计的兴趣可能强于纯技术实现”
   - “收入重要但不是唯一因素”
2. 用户提交“部分同意：不想继续 UX，希望转 AI 产品；收入重要但不是唯一。”
3. 用户否定 UX 推测，新增“希望转 AI 产品经理”，并在冲突提示中选择“以最新表述为准”。
4. 下一次真实 Live 输出实质变化：
   - 已确认目标：希望转 AI 产品经理；
   - 技术美术从“主路径”变为“相邻能力/备选”；
   - 仍给出 TA 路线的准备项，但不再作为默认目标；
   - 不把已否定的 UX 偏好作为已确认事实。
5. 刷新后确认目标、已否定推测、Profile 和反馈均保留。

真实 Live 数据：

| 阶段 | 延迟 | Token | 组件 | 修复 |
|---|---|---|---|---|
| 第一次分析（UX 推测） | 25326 ms | 15072 | 59 | 1 |
| 纠正后分析 | 19337 ms | 14260 | 42 | 1 |
| 刷新重生成 | 11316 ms | 5795 | 44 | 0 |

## 6. 截图

| 文件 | 内容 |
|---|---|
| `evidence/screenshots/r1/01-clarify-gate.png` | 1–2 个关键澄清问题 |
| `02-clarify-context.png` | 回答进入任务上下文 |
| `03-clarify-skipped.png` | 跳过并按假设分析 |
| `04-live-suggestions.png` | 真实 Live 提出 AI 推测 |
| `05-why-feedback.png` | 生成依据 + 反馈 |
| `06-understanding-conflict.png` | 与 Profile 目标冲突 |
| `07-understanding-corrected.png` | 否定 UX、确认 AI PM 后的理解 |
| `08-live-corrected.png` | 纠正后的真实 Live 判断 |
| `09-understanding-reloaded.png` | 刷新后的 Understanding |

## 7. 测试

| 检查 | 结果 |
|---|---|
| `pnpm typecheck` | 7 个包通过 |
| `pnpm test` | **51 tests passed**（server 22 + workspace 17 + career 5 + profile 4 + understanding 3） |
| `pnpm build` | 成功 |
| `pnpm e2e:r1` | **37 assertions passed**（含 2 次真实 Live） |
| `pnpm e2e:phase2bux` | U1–U4 回归通过（47 assertions） |
| `pnpm e2e:phase1` | 通过 |
| `pnpm e2e:phase0` | 通过 |

## 8. 已知限制

1. Clarify 问题来自确定性的高影响问题库，不是模型自由生成；这保证不重复、不问卷化，后续可在 R2 做个性化措辞。
2. 真实 Live 输出仍有 42–59 个组件，组件预算属于 R2/R3。
3. Feedback 目前进入下一轮 Context，但不会自动生成 Understanding 条目；用户需在理解面板确认/否定。
4. 合并重复条目已有 UI 与单测，但自动相似度合并尚未实现。
5. R1 只做 Explainability，不包含 R2 的可视化/AI 解读双模式。
