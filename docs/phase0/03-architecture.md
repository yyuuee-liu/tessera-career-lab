# 03 · 架构方案

> 本文件描述 Phase 0 已验证的架构，以及 Phase 1–3 要沿用的边界。  
> 原则：**App Shell 是确定性的；A2UI 只负责任务 surface；Workspace State 是唯一权威业务状态。**

## 1. 总体结构

```mermaid
flowchart LR
  U[用户] -->|输入 / 点击| SURF[A2UI Surface<br/>官方 React Renderer]
  SURF -->|ActionPayload| SHELL[App Shell<br/>确定性 React]
  SHELL -->|白名单 + 本地 reducer| WS[(Workspace State<br/>唯一权威)]
  WS -->|按绑定的 JSON Pointer| BRIDGE[Surface Sync Bridge]
  BRIDGE -->|DataModel.set| SURF
  SHELL -->|POST /api/action<br/>含 workspace 快照| AGENT[Mock Agent / 未来 LLM Proxy]
  AGENT -->|合法 A2UI 消息| SHELL
  SHELL -->|processMessages| MP[官方 MessageProcessor]
  MP -->|surface / components / data| SURF
  CAT[Catalog<br/>Basic + Tessera 自定义] --> MP
  CAT --> SURF
  WS -->|仅 Workspace State| LS[(localStorage)]
  AGENT --> WL[Action 白名单<br/>必填 context 校验]
  WL --> AGENT
```

### 1.1 分层职责

| 层 | 代码位置 | 职责 | 不负责 |
| --- | --- | --- | --- |
| App Shell | `apps/web/src/App.tsx`（Phase 1 拆到 `app/`） | 顶栏、导航、日志、模式标识、持久化、processor 生命周期 | 具体职业展示布局 |
| A2UI Host | `apps/web/src/App.tsx` 中的 processor/surface 逻辑 | 创建 `MessageProcessor`、订阅 surface、渲染 `A2uiSurface` | 业务事实 |
| Catalog | `apps/web/src/a2ui/catalog.tsx` | 注册 Basic Catalog + 自定义组件、Zod schema | 数据获取 |
| Sync Bridge | `packages/workspace-state/src/surface-sync.ts` | Workspace ↔ data model 双向绑定、回声抑制、路径白名单 | 语义分析 |
| Workspace State | `packages/workspace-state/src/store.ts` | 权威业务状态、revision、mutation origin、持久化钩子 | 组件树 / 布局 |
| Reducer | `packages/workspace-state/src/reducer.ts` | 确定性 UI action → Workspace State | LLM 任务 |
| Protocol | `packages/protocol/src/index.ts` | A2UI 消息类型 / builder、Workspace 类型、action 合同 | React / 网络 |
| Mock Agent | `apps/server/src/*` | 生成 A2UI 消息、action 校验、mock 业务结果 | 直接渲染 |
| 数据层（Phase 1） | 待建 `packages/career-data` | RoleRecord / RoleProfile / Source / Salary schema + 种子数据 | 组件渲染 |

## 2. 运行时对象生命周期

### 2.1 每个浏览器会话

1. `GET /api/session` → `{ sessionId, messages, workspace, mode }`
2. 创建 `createWorkspaceStore(workspace)`；从 `localStorage` 恢复（如果存在）。
3. 创建 **一个** `MessageProcessor([tesseraCatalog], actionHandler, { version: 'v0.9' })`。
4. `processor.processMessages(messages)`。
5. `A2uiSurface` 按 `processor.model.surfacesMap` 渲染。
6. 每个 surface 创建后挂载一个 `SurfaceSync`；surface 删除时 dispose。
7. Workspace State 变化 → 持久化到 `localStorage`。

### 2.2 为什么不持久化 surface

- Surface 是 agent 输出，可由同一个 task intent 重新生成。
- 持久化 surface 会产生“旧组件树 + 新 Workspace State”的错位，正是 PRD A09 要求避免的。
- 刷新时只恢复 Workspace State，再让 agent 重建 surface。

### 2.3 Processor 与 surface 的边界

- 一个 processor 可以管理多个 surface（Phase 2 的 Explore / Compare 可能同时存在）。
- 本 Phase 0 只创建一个 `explore-main` surface，但 `surfaces` 用数组渲染，未写死单个 surface。
- `ActionPayload.surfaceId` 会透传到服务端，服务端据此返回对应 surface 的 `updateDataModel`。

## 3. A2UI Catalog 扩展

```ts
// apps/web/src/a2ui/catalog.tsx
const EvidenceChipApi = {
  name: 'EvidenceChip',
  schema: z.object({
    label: CommonSchemas.DynamicString,
    sourceId: CommonSchemas.DynamicString,
    status: z.enum(['verified', 'unverified']).default('unverified'),
  }),
  allowedParents: ['Column', 'Row', 'Card', 'List'],
};

export const EvidenceChip = createComponentImplementation(EvidenceChipApi, ({ props }) => (
  <span className={`evidence-chip evidence-chip--${props.status}`}>
    <span className="evidence-chip__dot" />
    <span>{props.label}</span>
    <span>{props.status === 'verified' ? '已核实' : '未核实'}</span>
  </span>
));

export const tesseraCatalog = baseCatalog.derive({
  catalogId: TESSERA_CATALOG_ID,
  components: [...baseCatalog.components.values(), EvidenceChip],
});
```

已验证：

- 自定义组件与 Basic Catalog **同一个 Catalog**，服务端只发送 `{ component: 'EvidenceChip', ... }`。
- `label` / `sourceId` 使用 `CommonSchemas.DynamicString`，因此可绑定 data model 路径。
- `status` 是字面量 enum，不允许模型自由生成任意状态。
- 自定义组件通过 `createComponentImplementation` 获得泛型 binder 的类型安全 props。

Phase 2 计划扩展（不在本阶段实现）：

| 组件 | 用途 | 关键 props |
| --- | --- | --- |
| `CareerProfileCard` | Explore 深度档案 | roleId, name, responsibilities[], skills[], evidence[] |
| `ComparisonMatrix` | Compare 矩阵 / 交集差异 | roles[], dimensions[], cells |
| `PreferenceEditor` | Decide 偏好与硬约束 | preferences, constraints, onChange action |
| `InterviewQuestionCard` | Prepare 单轮问答 | question, answer, feedback[], submit action |

这些组件必须先定义 Zod schema、注册进 Catalog、加 renderer 实现，再让 agent 使用；不能由模型输出任意 React/HTML。

## 4. 消息与 action 合同

### 4.1 服务端 → 客户端

仅三类 A2UI 消息（Phase 0）：

```ts
{ version: 'v0.9', createSurface: { surfaceId, catalogId, sendDataModel, theme? } }
{ version: 'v0.9', updateComponents: { surfaceId, components } }
{ version: 'v0.9', updateDataModel: { surfaceId, path, value } }
```

所有消息由 `packages/protocol` 的 builder 生成，避免手写字段漂移。

### 4.2 客户端 → 服务端

A2UI 的 `ActionPayload`（name / surfaceId / sourceComponentId / timestamp / context）由 App Shell 包装为：

```ts
interface A2uiActionRequest {
  sessionId: string;
  surfaceId: string;
  name: ActionName;              // 白名单联合类型
  sourceComponentId: string;
  context: Record<string, unknown>;
  timestamp: string;
  workspace?: WorkspaceState;    // v0.9 ActionPayload 不带 data model，shell 显式附带
}
```

服务端校验：

1. envelope 形状（Zod）；
2. action name 在 `ACTION_WHITELIST`；
3. action 是否在 Phase 0 实现；
4. 必填 context（如 `roleId`）；
5. workspace 快照结构（`isWorkspaceState`）。

> v0.9 的 `sendDataModel` 目前不会自动把整个 data model 塞进 ActionPayload（实测 ActionPayload 只有 context），所以在 Phase 0 由 shell 显式附上 Workspace State 快照。Phase 3 若切换 transport，应改成服务端可信的增量 patch + 版本号。

### 4.3 Action 白名单

`packages/protocol`：

```ts
select_role, add_to_compare, remove_from_compare,
change_dimension, update_preference, generate_plan, submit_interview_answer
```

Phase 0 实现前四个 + `update_preference`；后两个明确返回 `ACTION_NOT_IMPLEMENTED`。服务端不会因为模型/客户端发来未知 action 就执行任意逻辑。

## 4.4 LLM 服务端方案（Phase 2 实施，本阶段只锁定边界）

Phase 0 不接真实模型，但服务端方案已经确定，避免 Phase 2 把 API Key 泄漏到浏览器：

```text
Browser
  └─ POST /api/agent/task
       { sessionId, intent, workspace, surfaceId, mode }
          ↓
Node / Express（唯一持有 API Key 的进程）
  ├─ Intent Router（规则或 LLM）
  ├─ Career Knowledge Service（Phase 1 的只读仓库）
  ├─ LLM Provider Adapter（OpenAI/Anthropic/...，可替换）
  ├─ A2UI 输出编译器（模型输出 → createSurface/updateComponents/updateDataModel）
  ├─ 事实校验（sourceIds 必须存在；金额/薪资必须有 SalaryObservation）
  ├─ Catalog / Zod schema 校验（组件名、属性、action 白名单）
  └─ 失败回退（安全 surface + 可见错误，不返回半截消息）
          ↓
Browser MessageProcessor → A2uiSurface
```

约束：

- API Key 只存在服务端环境变量；浏览器只拿到 `/api/*` 结果。
- 模型**只输出 Catalog 允许的组件和 action**；服务端编译 + 校验后再发送，客户端仍由官方 renderer 二次校验。
- `Mock` / `Live` 是服务端显式模式：响应带 `mode`，前端显示徽标；Mock 不得伪装成真实模型行为。
- 失败时返回结构化错误 + 安全回退 surface，不把模型原始文本直接当 A2UI 消息。
- 流式传输可后续加 SSE；Phase 2 先用请求/响应也能验证 schema 与回退。

## 5. 四模块如何接入（Phase 1–3 蓝图）

```text
App Shell
├── /explore      → ExplorePage      → 一个或多个 A2UI surface
├── /compare      → ComparePage      → 比较矩阵 surface
├── /decide       → DecidePage       → 偏好 / 权衡 surface
└── /prepare      → PreparePage      → 清单 / 面试 surface
```

- 路由：React Router；URL 可恢复当前模块。
- 顶部全局输入：解析 `TaskIntent`（explore/compare/decide/prepare + operands），再决定跳到哪个模块、要执行什么。
- 每个模块共享同一个 WorkspaceStore；surface 只是各模块的 projection。
- 历史/会话：Phase 1 只做单浏览器 localStorage；`重置工作空间` 清空 store + session。
- 证据面板：App Shell 的确定性 UI，不从 surface 读取职业来源；来源数据来自 `WorkspaceState` / 数据层。

## 6. 当前目录（Phase 0 实际）

```text
apps/
  server/src/
    index.ts        # Express 路由 / 日志
    actions.ts      # 白名单执行 / 错误码
    session.ts      # 内存 session
    surfaces.ts     # Explore surface 的 A2UI 消息
    data.ts         # 显式占位 fixture
  web/src/
    main.tsx        # injectStyles / injectBasicCatalogStyles
    App.tsx         # shell + processor + sync + inspector
    a2ui/catalog.tsx
    lib/api.ts
    probe-v1.tsx    # 证据页
    styles.css
packages/
  protocol/src/index.ts
  workspace-state/src/{store,reducer,surface-sync,persistence}.ts
  workspace-state/test/surface-sync.test.ts
scripts/e2e-phase0.mjs
```

## 7. 关键架构决策（ADR 摘要）

| # | 决策 | 理由 | 代价 |
| --- | --- | --- | --- |
| A1 | 锁 A2UI v0.9 线 | 官方 React README 明确 v0.9；v1.0 无 React 入口且字段不兼容 | 不能用 v1.0 新特性 |
| A2 | Workspace State 唯一权威 | 避免 surface 生命周期决定业务状态 | 需要同步桥与 origin 记账 |
| A3 | 只持久化 Workspace State | 刷新不产生旧 surface 覆盖新状态 | 刷新要重新请求消息 |
| A4 | 自定义组件走官方 Catalog | 模型只能使用注册组件，不能生成 HTML/JS | 新组件要写 schema + renderer |
| A5 | HTTP action（Phase 0） | 最小 PoC，易调试、易留证 | 非流式；Phase 2 可换 SSE |
| A6 | 服务端只做 mock + 校验 | 先证明协议，不假装 LLM 能力 | Phase 2 才接真实模型 |
| A7 | 发送 action 前 workspace 快照 | v0.9 ActionPayload 不带 data model | 快照可能过大；Phase 3 改增量 |

## 8. 安全边界

- **组件白名单**：`MessageProcessor` + `Catalog` 只接受已注册组件；未知组件/属性会被 schema 拒绝。
- **不执行模型生成的 HTML/JS**：所有输出都是 React / Web Component 属性，不 `dangerouslySetInnerHTML`。
- **Action 白名单 + context 校验**：服务端不会执行任意 action。
- **数据不可信**：`@a2ui/react` README 明确把 agent 消息视为 untrusted input；Phase 1 需加 CSP、Markdown 清洗、组件树大小限制。
- **API Key 不下发浏览器**：Phase 2 的 LLM 调用只放服务端代理；本阶段无 Key。
- **不抓取受限网站**：Phase 0 没有任何爬虫。

## 9. 失败与降级路径

| 失败 | 当前行为 | 后续 |
| --- | --- | --- |
| `/api/session` 失败 | 启动页显示错误 + 重试按钮 | Phase 4 增加重试/离线缓存 |
| A2UI 消息非法 | `reportErrorsOnly` + errorHandler → inspector 红色日志；surface 可能空白 | Phase 2 加 schema 校验回退与安全 surface |
| action 网络失败 | 本地 reducer 已生效，日志报错，Workspace 不丢 | Phase 3 加重试队列 |
| action 被服务端拒绝 | 本地状态保留，日志显示 `ACTION_NOT_IMPLEMENTED` / `MISSING_CONTEXT` | Phase 2 补完整 action |
| 未知组件 | catalog 校验拒绝 | Phase 2 在服务端先做 schema 校验，避免发送 |
