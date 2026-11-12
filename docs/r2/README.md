# R2 · AnalysisResult 与 AI 解读 / 可视化双模式

> 状态：**R2 完成，等待确认**。未进入 R3a。  
> R1 的 Understanding、Clarify Gate、纠正与反馈保留；未做底层重构。

## 1. AnalysisResult 合同

```ts
interface AnalysisResult {
  runId, taskId, stage,
  responseType: 'visual' | 'answer',
  title,
  conclusion,
  narrative: { summary, sections[], nextSteps[] },
  facts: [{ statement, sourceIds[] }],
  sourceIds,
  basis: {
    usedProfile, usedUnderstanding,
    assumptions, unknowns, sensitivity
  },
  visual?: SurfaceDraft,
  understandingSuggestions?,
  meta: AgentRunMeta,
  budgetExceeded?
}
```

- 同一模型调用同时产出结论、自然语言、事实/来源、假设与（可选）A2UI 结构。
- `visual` 经原有 Zod/Catalog/编译校验；`answer` 不编译 Surface。
- 双视图使用同一对象，不重新请求模型。
- `AgentRunMeta` 增加 `responseType`、`componentCount`、`componentBudget`、`budgetExceeded`。

## 2. 回应形式选择

| 任务 | 默认形式 | 行为 |
|---|---|---|
| 简短澄清、直接追问、单点事实 | `answer` | 只显示自然语言答案，保留已有可视化 |
| Explore/Compare/Decide/Prepare 复杂任务 | `visual` | 生成 A2UI + AI 解读 |
| 用户明确要求可视化/图表/界面 | `visual` | 进入可视化 |
| 用户明确要求“先文字回答” | `answer` | 直接回答 |

- 短回答仍是一次模型调用，但 **不生成/替换完整 Surface**。
- 当前存在可视化时，短回答显示在可视化上方，原 Surface 保留。
- 回答视图提供“用可视化查看”；无可视化时回填 `请用可视化呈现：…` 到 Agent 输入。

## 3. 双模式交互

- Surface 顶部：`可视化分析 / AI 解读` Tab。
- 切换仅改本地 `viewMode`，不触发 effect、不调用 `/api/agent/task`。
- 两种视图共享：标题、结论、事实、sourceIds、basis、meta。
- 切换保留 A2UI 交互、Workspace 状态、Understanding、反馈。
- AI 解读包含：结论 → 摘要 → 分节 → 事实/来源 → 下一步。
- “为什么这样建议”直接读取同一 `basis`，不展示隐藏推理链。

## 4. 信息密度与预算

| 阶段 | 组件预算 |
|---|---|
| Explore | 28 |
| Compare | 34 |
| Decide | 30 |
| Prepare | 24 |

- Prompt 要求“结论 → 关键依据 → 详细内容 → 下一步”，禁止重复摘要卡。
- 首次超预算触发一次修复；修复后仍超预算时**保留内容并显式标注**，不通过删除关键证据硬压上限。
- 当前 Live 结果：

| 任务 | responseType | 延迟 | Token | 组件 / 预算 | 修复 |
|---|---|---|---|---|---|
| Explore：技术美术是否值得继续 | visual | 10809 ms | 5763 | 27 / 28 | 0 |
| 短追问：最需要补的一项技能 | answer | 3655 ms | 4456 | 0 | 0 |
| Compare：技术美术 vs 游戏策划 | visual | 9987 ms | 6711 | 32 / 34 | 0 |

对比 R1 实测：

- R1 Explore/纠正视图：59 / 42 组件，25326 / 19337 ms，15072 / 14260 tokens。
- R2 Explore：27 组件，10809 ms，5763 tokens。
- R2 Compare：32 组件，9987 ms，6711 tokens。

任务与输出结构不完全相同，但组件与冗余明显下降。

## 5. 截图

| 文件 | 内容 |
|---|---|
| `evidence/screenshots/r2/01-explore-visual.png` | 单次 Live 的 Explore 可视化 |
| `02-explore-narrative.png` | 同一分析的 AI 解读 |
| `03-short-answer.png` | 短追问直接回答，保留已有可视化 |
| `04-compare-visual.png` | Compare 可视化 |
| `05-compare-narrative.png` | 同一 Compare 的 AI 解读 |
| `evidence/screenshots/r1/08-live-corrected.png` | 用户明确要求可视化后的纠正结果 |

## 6. 测试

| 检查 | 结果 |
|---|---|
| `pnpm typecheck` | 7 个包通过 |
| `pnpm test` | **51 passed**（server 22 + workspace 17 + career 5 + profile 4 + understanding 3） |
| `pnpm build` | 成功 |
| `pnpm e2e:r2` | **17 assertions passed**，3 次真实 Live，切换零额外调用 |
| `pnpm e2e:r1` | 37 assertions passed（R1 回归） |
| `pnpm e2e:phase2bux` | 47 assertions passed |
| `pnpm e2e:phase1` / `phase0` | 通过 |

R2 E2E 验证：

- Explore 可视化 + AI 解读，切换时 `/api/agent/task` 请求数不变。
- 短追问 responseType=answer，Surface 数量不变。
- Compare 可视化 + AI 解读，两视图都包含技术美术/游戏策划。
- 组件数与预算暴露在 AgentMeta。
- 无 page/console error。

## 7. 已知限制

1. responseType 由模型按 Prompt 选择，没有独立分类器；个别边界任务可能选择不理想。
2. 短回答仍会调用一次模型，只是不生成完整 Surface。
3. 预算修复一次后若仍超，采用“保留并标注”的软策略；R3 再做结构化组件裁剪。
4. Mock 仍是固定可视化 Surface，没有 Mock answer 分支。
5. Compare 视觉仍是两张角色卡；OverlapBoard/雷达/证据面板属于 R3a。
6. 双模式不缓存跨刷新；刷新会重新请求模型。
