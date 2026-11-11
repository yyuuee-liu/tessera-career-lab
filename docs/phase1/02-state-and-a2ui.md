# Phase 1 · Workspace State、A2UI Surface 与一致性

> 保留 Phase 0 的协议、Renderer、同步桥与测试。Phase 1 只扩展状态与任务边界，没有重写底层。

## 1. 职责边界

| 能力 | React Shell | A2UI Surface |
|---|---|---|
| 顶栏 / 工作台名称 / Mock 标识 | ✅ | — |
| 阶段进程条 | ✅ | — |
| 当前任务行 + 下一步建议 | ✅ | — |
| 自然语言输入 | ✅ | — |
| 工作台摘要抽屉 | ✅ | — |
| 搜索、分类、维度切换 | ✅（稳定控制） | — |
| 职业画像 | — | ✅ |
| 比较矩阵 | — | ✅ |
| 偏好编辑器 | — | ✅ |
| 决策分析 | — | ✅ |
| 准备清单 | — | ✅ |
| 空态 / 错误 fallback | ✅ | — |
| 业务状态权威 | Workspace State | 不持有 |

## 2. Workspace State v2

```ts
interface WorkspaceState {
  schemaVersion: 2;
  selectedRoleIds: string[];
  comparisonRoleIds: string[];
  comparisonDimensions: ComparisonDimension[];
  preferences: {
    region: string;
    workStyle: string;
    contentFocus: string;
    learningInvestment: string;
    incomeImportance: string;
    unknowns: string[];
  };
  constraints: { mustHave: string[]; avoid: string[] };
  savedFindings: SavedFinding[];
  preparationItems: PreparationItem[];
  interviewAttempts: InterviewAttempt[];
  activeStage: StageId;
  focusedRoleId: string | null;
  targetRoleId: string | null;
  activeTask: {
    module: StageId;
    intent: string;
    surfaceId: string | null;
    narrative: string;
    updatedAt: string;
  };
  stageMeta: Record<StageId, { builtFrom: string | null; lastVisitedAt: string | null }>;
  updatedAt: string;
}
```

- 从 Phase 0 `schemaVersion: 1` 迁移；保留 roles / comparison / preferences / saved findings / prep items。
- `stageMeta` 是派生缓存，不是业务事实；丢失后可由 surface 生成重建。
- 只持久化 Workspace State；不持久化 surface 组件树。

## 3. 阶段输入指纹

```ts
stageFingerprint(workspace, 'explore') = hash(focusedRoleId, selectedRoleIds)
stageFingerprint(workspace, 'compare') = hash(comparisonRoleIds, dimensions)
stageFingerprint(workspace, 'decide')  = hash(comparisonRoleIds, preferences, constraints)
stageFingerprint(workspace, 'prepare') = hash(targetRoleId, preferences, preparationItemIds)
```

- `getStageView` 返回 `empty / ready / stale`。
- `builtFrom` 在 A2UI surface 成功生成后写入；不改变任何用户产出。
- 偏好编辑不会自动重生成 Decide（避免输入框失焦/分析跳变）；显示 stale banner，用户显式更新。
- 比较集合变化时 Decide 也不静默替换正在阅读的分析；用户显式更新。
- 进入阶段（stage 变化）会重新生成当前阶段 surface，因此“回溯后进入下游”看到的是最新分析；仍在原阶段时看到 stale。

## 4. A2UI Surface 映射

| 阶段 | Surface ID | 生成内容 | 数据绑定 / Action |
|---|---|---|---|
| Explore | `stage-explore:<fingerprint>` | 职业画像、来源、行动按钮 | `add_to_compare`, `set_target_role`, `navigate_stage` |
| Compare | `stage-compare:<fingerprint>` | 角色列、维度行、未知项 | `remove_from_compare`, `navigate_stage` |
| Decide | `stage-decide:<fingerprint>` | 偏好表单、分析卡、保存按钮 | `/preferences/*` 双向绑定；`save_decision_note`, `navigate_stage` |
| Prepare | `stage-prepare:<fingerprint>` | 目标摘要、清单 | `/checklist/<id>/done` 双向绑定；`navigate_stage` |

- 所有阶段都由同一 `tesseraCatalog`（官方 Basic Catalog + 自定义 `EvidenceChip`）渲染。
- 一个阶段同一时刻只挂载一个主 surface；切换阶段 dispose 旧 processor。
- 消息非法或 renderer 处理失败 → 确定性 fallback，不白屏。

## 5. 数据绑定

复用 Phase 0 `startSurfaceSync`：

- Decide：`/preferences/region`、`/preferences/workStyle`、`/preferences/contentFocus`、`/preferences/learningInvestment`、`/preferences/incomeImportance` ↔ Workspace。
- Prepare：`/checklist/<itemId>/done` ↔ `preparationItems[].done`。
- 其余内容为只读投影；未绑定路径（如 surface 内部 UI 状态）不进入 Workspace。
- origin `surface:<surfaceId>` + revision 抑制回声，逻辑未重写。

## 6. Action 一致性

### 6.1 客户端

- `ActionQueue` 串行发送同一会话的 action，避免快速操作在网络上乱序。
- 本地 reducer 立即生效，UI 不等网络。
- 发送 action 时附带：
  - `actionId`（幂等键）
  - `baseRevision`（发起前 Workspace revision）
  - `surfaceEpoch`（当前 surface 代次）
  - action 前的 Workspace 快照

### 6.2 服务端

- `session.processedActions: Map<actionId, response>`：重复 actionId 返回缓存响应并标记 `deduplicated: true`。
- `serverRevision` 只在真正 changed 时递增；重复请求不增加。
- action 白名单 + required context 校验；未知 action 返回 422。
- mock agent 不生成事实数据，只执行确定性 reducer 与 surface 生成。

### 6.3 Surface 乱序

- 每次 surface 请求带 `surfaceEpoch`；响应 epoch 与当前不一致时丢弃。
- 旧请求在组件 cleanup 中标记 cancelled；旧响应不会调用 `A2uiSurface`。
- E2E 用 Playwright 人为延迟第一个 `/api/surface` 响应，验证后发请求获胜。

## 7. 失败与安全

| 场景 | 行为 |
|---|---|
| `/api/session` 失败 | 启动错误页 + 重试 |
| `/api/surface` 失败 / A2UI 校验失败 | stage fallback + 重试；Workspace 不变 |
| action 失败 | 本地状态保留，toast 提示；不静默回滚 |
| 重复 action | 服务端 dedupe；客户端 reducer 幂等 |
| 薪资数据 | 数据集没有 SalaryObservation；界面不生成数字 |
| Mock 标识 | 顶栏、首页、角色列表、来源 chip、分析卡均有 Mock/未核实提示 |
| 模型/agent 越权 | 组件名与 action 只能来自 Catalog / 白名单；不执行 HTML/JS |

## 8. 已知限制

- 单浏览器、单用户；无跨设备同步。
- 服务端 session 在内存，重启会新建 session；本地 Workspace 仍在。
- `ActionQueue` 串行会牺牲部分吞吐，Phase 1 以一致性优先。
- 没有多 surface 并发；Phase 2 再扩展。
- 无 Live LLM；Intent Router 为确定性 Mock。
