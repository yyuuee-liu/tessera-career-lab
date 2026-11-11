# 04 · 全局 Workspace State 与 A2UI Surface 状态同步设计

> 问题：A2UI surface 有自己的 data model，应用有 Workspace State。两者都能改同一个业务值，如何避免互相覆盖？  
> 答案：**Workspace State 是唯一权威；surface 是带绑定的投影；桥只同步白名单路径，并用 origin 抑制回声。**

## 1. 状态分层

```text
┌─────────────────────────────────────────────────────────────┐
│ Workspace State（唯一权威，可持久化）                         │
│  selectedRoleIds / comparisonRoleIds / comparisonDimensions  │
│  preferences / constraints / savedFindings / preparationItems│
│  interviewAttempts / activeTask                              │
└───────────────▲──────────────────────────────┬──────────────┘
                │ 用户编辑（surface）             │ 投影（bindings）
                │ 写回 + origin                 │ 读取 + dataModel.set
┌───────────────┴──────────────────────────────▼──────────────┐
│ A2UI Surface Data Model（任务级、可丢弃）                     │
│  /role/*       只读事实投影                                   │
│  /preferences/region  可双向绑定                              │
│  /ui/status, /ui/compareCount   surface 本地状态              │
└─────────────────────────────────────────────────────────────┘
```

### 1.1 归属矩阵

| 数据 | 权威 | surface 可写 | 说明 |
| --- | --- | --- | --- |
| `selectedRoleIds` | Workspace | 否（通过 action） | action → reducer |
| `comparisonRoleIds` | Workspace | 否（通过 action） | action → reducer；最多 4 个 |
| `comparisonDimensions` | Workspace | 否（通过 action） | Phase 2 的 `change_dimension` |
| `preferences.region` | Workspace | **是**（TextField 双向） | 本 Phase 唯一双向绑定路径 |
| `preferences.workStyle` / `contentFocus` | Workspace | 预留 | Phase 3 PreferenceEditor |
| `constraints` | Workspace | 否（通过 action） | Phase 3 |
| `savedFindings` / `preparationItems` / `interviewAttempts` | Workspace | 否（通过 action） | Phase 3 |
| `activeTask` | Workspace | 否 | 路由 / intent router |
| `/role/*` | 职业数据层 | 否 | agent 消息投影；Phase 1 接数据层 |
| `/ui/status` | surface | 仅 surface | 不在 Workspace 中持久化 |
| `/ui/compareCount` | 服务端消息 | 否 | 派生展示值，不是权威 |
| `/workspace/comparisonRoleIds` | 服务端消息镜像 | 否 | 仅用于 PoC 可视化；权威仍是 store |

> 原则：**Workspace State 里不放组件 JSON；surface 里不放业务事实的权威副本。**

## 2. 绑定合同

`packages/workspace-state/src/surface-sync.ts`：

```ts
export interface SurfaceBinding {
  path: string;                                   // A2UI data model 的绝对 JSON Pointer
  read: (workspace: WorkspaceState) => unknown;   // 权威 → surface
  write: (workspace: WorkspaceState, value: unknown) => WorkspaceState; // surface → 权威
}

export interface StartSurfaceSyncOptions {
  store: WorkspaceStore;
  surfaceId: string;
  dataModel: SurfaceDataModel;                    // 只依赖 get/set/subscribe
  bindings: readonly SurfaceBinding[];
  onEvent?: (event: SyncEvent) => void;           // 证据 / 调试日志
}
```

Phase 0 只注册一个绑定：

```ts
{
  path: '/preferences/region',
  read: (ws) => ws.preferences.region,
  write: (ws, value) =>
    typeof value === 'string' && ws.preferences.region !== value
      ? { ...ws, preferences: { ...ws.preferences, region: value }, updatedAt: now() }
      : ws,
}
```

之所以把 `SurfaceDataModel` 定义成三方法接口，而不是直接依赖 `@a2ui/web_core` 的 `DataModel`：

- Node 单测可用 fake model，不需要浏览器 / Lit；
- 未来换 renderer 或换 transport 时，同步逻辑不跟死某个类；
- 明确桥只需要 `get` / `set` / `subscribe` 三种能力。

## 3. 同步算法

### 3.1 启动（seed）

```text
start():
  subscribe(store)                         # 监听其他来源的 workspace 变化
  for binding in bindings:
    subscribe(dataModel, binding.path)     # 监听 surface 用户编辑
  pushWorkspaceToSurface(workspace)        # 用权威值覆盖初始 data model
```

seed 发生在 surface 创建、初始消息处理完之后。这样即使服务端在 `updateDataModel` 里给了默认值，**本地已恢复的 Workspace State 仍然优先**（刷新恢复就靠这一点）。

### 3.2 Workspace → Surface

```text
store.subscribe((state, prev) => {
  if (state.revision === prev.revision) return;
  if (state.lastMutation.origin === `surface:${surfaceId}`) return; // 回声
  pushing = true;
  for binding in bindings:
    if (!deepEqual(dataModel.get(path), binding.read(state.workspace)))
      dataModel.set(path, binding.read(state.workspace));
  pushing = false;
});
```

- 只写**发生变化的绑定路径**，不整树替换。
- `pushing` 防止 `dataModel.set` 同步触发的订阅回调再次写 store。
- `origin` 检查防止本 surface 的编辑被自己的 store 订阅写回去。

### 3.3 Surface → Workspace

```text
dataModel.subscribe(path, (value) => {
  if (disposed || pushing) return;
  if (value === undefined) return;        // 初始缺失，不擦除已有值
  if (deepEqual(binding.read(workspace), value)) return;

  store.mutate(ws => binding.write(ws, value), {
    origin: `surface:${surfaceId}`,
    reason: `surface:${path}`,
  });
});
```

- 只有 `bindings` 中列出的路径会进入 Workspace；`/ui/status` 等纯 surface 状态被忽略。
- 写入带 `origin` 和 `revision`，供其他 surface 与调试面板识别。
- 值相同不产生 mutation，避免无意义 revision。

### 3.4 为什么用 revision + origin，而不是“防抖/时间戳”

| 方案 | 问题 |
| --- | --- |
| 防抖 | 用户连续输入会延迟持久化，刷新可能丢字；也不能解决双向回声 |
| 时间戳 last-write-wins | 两个来源时钟不可靠，surface 的“旧值”可能覆盖新值 |
| **revision + origin** | 同步是同步执行的；谁写的、第几版一清二楚；本 surface 的回声可精确跳过 |

当前 store：

```ts
interface WorkspaceStoreState {
  workspace: WorkspaceState;
  revision: number;
  lastMutation: { origin: string; reason: string; at: string } | null;
}
```

### 3.5 冲突规则（Phase 0）

1. **Workspace 权威**：任何未绑定路径、任何服务端事实，都不允许 surface 直接写。
2. **单写者**：一个绑定路径在同一时刻只允许一个 surface 写；Phase 0 只有一个 surface，天然满足。
3. **本 surface 回声跳过**：origin 相同不反向推送。
4. **其他来源推送**：server / app-shell / 其他 surface 的 mutation 会推给本 surface。
5. **未绑定路径 local-only**：`/ui/*` 永远不进 Workspace。
6. **归一化不在桥里做**：`write` 必须保持值语义；如果未来要 trim / 大小写归一，放到 action/reducer 层，避免 data model 与 workspace 值不一致。

### 3.6 销毁

```ts
dispose():
  disposed = true
  unsubscribe store
  unsubscribe dataModel paths
```

surface 被删除时立即断开，防止旧 surface 在异步回调里写新状态。

## 4. 关键时序

### 4.1 用户输入

```mermaid
sequenceDiagram
  participant U as 用户
  participant TF as TextField (A2UI)
  participant DM as Surface DataModel
  participant B as Sync Bridge
  participant WS as Workspace Store
  participant LS as localStorage
  U->>TF: 输入「上海」
  TF->>DM: binder setValue('/preferences/region')
  DM-->>B: subscribe callback
  B->>WS: mutate(origin=surface:explore-main)
  WS-->>B: revision +1, lastMutation.origin=surface
  B-->>B: origin 相同，跳过回写
  WS->>LS: saveWorkspace()
  DM-->>TF: 同一路径的 Text 重新渲染
```

### 4.2 Action 回传

```mermaid
sequenceDiagram
  participant U as 用户
  participant BTN as Button (A2UI)
  participant P as MessageProcessor
  participant S as App Shell
  participant WS as Workspace Store
  participant A as Mock Agent
  U->>BTN: 点击「加入比较」
  BTN->>P: action event（context 路径已解析）
  P->>S: ActionPayload
  S->>WS: 本地 reducer（乐观更新）
  S->>A: POST /api/action（含 action 前 workspace 快照）
  A-->>S: 3 条 updateDataModel
  S->>P: processMessages()
  P->>BTN: 更新 /ui/status 等
```

注意发送的是 **action 前**快照。若发送更新后的快照，服务端会二次应用同一个 action，出现“already compared”而不是“已加入”。

### 4.3 服务端修改 Workspace

Phase 0 的服务端只返回 A2UI 消息，不直接改客户端 Workspace；客户端 workspace 由本地 reducer 更新。未来 Live Agent 若要改 `savedFindings` / `preparationItems`：

1. 服务端返回受 schema 校验的 `WorkspacePatch`（而不是整份 workspace）；
2. App Shell 以 `origin: 'server'` 应用 patch；
3. 同步桥看到 origin 不同，推送到绑定的 surface；
4. 客户端不把 patch 当作覆盖本地未提交编辑的依据，需要版本号 / 冲突提示。

### 4.4 刷新

```mermaid
sequenceDiagram
  participant B as Browser
  participant LS as localStorage
  participant A as Mock Agent
  participant P as MessageProcessor
  B->>LS: loadWorkspace()
  B->>A: GET /api/session
  A-->>B: 初始 A2UI 消息
  B->>P: processMessages()
  P-->>B: surface 创建
  B->>P: startSurfaceSync().start()
  P-->>B: dataModel.set('/preferences/region', '上海')
```

surface 的任何旧 data model 都不会持久化，因此不存在“旧 surface 覆盖新 workspace”。

## 5. 单元测试（本次实际运行）

`packages/workspace-state/test/surface-sync.test.ts`，9 个用例全部通过：

| 用例 | 验证点 |
| --- | --- |
| seeds a bound surface path | 启动时 workspace → data model |
| writes surface edits into workspace | surface → workspace，origin 正确 |
| pushes workspace changes from another origin | server/其他来源 → surface |
| does not echo a surface edit | 本 surface 编辑不会再次 set |
| ignores unbound surface paths | `/ui/status` 不进 workspace |
| stops syncing after dispose | 销毁后双向都停止 |
| adds role to comparison once | reducer 幂等 |
| rejects unknown preference key | 白名单字段 |
| leaves server-owned actions untouched | 语义任务不在本地伪造 |

## 6. 多 surface 扩展（Phase 2+）

Phase 0 只有一个 surface，但桥已按 `surfaceId` 记账。扩展到多 surface 时需要补：

1. **路径所有权表**：`/preferences/*` 只允许一个编辑器 surface 写；`/compare/*` 只允许 Compare surface 写。
2. **动作优先**：跨 surface 的业务变更一律走 action，不直接写 data model，避免两个 surface 同时写同一路径。
3. **版本号**：`WorkspaceState.revision` 提升为全局 `workspaceVersion`，action/patch 带 `baseVersion`；服务端拒绝过期 patch。
4. **冲突 UI**：同一路径被两个来源修改时，App Shell 显示“采用哪个值”，而不是静默覆盖。
5. **surface 生命周期**：路由切换时 dispose 旧 surface 的同步句柄；新 surface seed 最新 Workspace。
6. **历史撤销**：reducer 产生可逆 command（而不是直接覆盖），Phase 4 再考虑 undo。

## 7. 已知限制

- `lastMutation.origin` 是单值；快速连续 mutation 时只保留最后一个。Phase 0 单浏览器单用户可接受，多 surface 需改为 mutation log / 版本号。
- `JSON.stringify` 用于 store 的相等判断，键顺序敏感；绑定值都是原始类型时无影响。Phase 1 可换结构化比较。
- 若 `binding.write` 对值做归一化，可能出现 data model 与 workspace 不一致；Phase 0 明确不做归一化。
- 服务端 workspace 快照是“对齐用途”，不是可信同步协议；Phase 3 需改为增量 patch + schema 校验。
- 没有处理 `storage` 事件的多标签页同步；Phase 1 的“单浏览器本地会话”不要求跨标签页。
