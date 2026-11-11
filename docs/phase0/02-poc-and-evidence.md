# 02 · 最小 A2UI PoC 与运行证据

> 目标：用**官方** A2UI React Renderer 跑通一条完整链路，不做产品功能。  
> 结论：组件渲染、数据绑定、action 回传、刷新恢复全部通过。

## 1. 运行环境

| 项 | 值 |
| --- | --- |
| OS | macOS |
| Node | `v24.15.0` |
| pnpm | `11.28.5` |
| 浏览器 | Chrome `157.0.8103.40`（Playwright Core 驱动本机 Chrome，不下载 Chromium） |
| 服务端 | Express `5.3.0`，`127.0.0.1:8787` |
| 前端 | Vite `7.3.8`，`127.0.0.1:5173/phase0` |
| A2UI | `@a2ui/react@0.15.0` + `@a2ui/web_core@0.15.0` |
| 模式 | **Mock Agent**（显式徽标；无 LLM、无 API Key） |

启动：

```bash
cd tessera-career-lab
pnpm install --frozen-lockfile
pnpm dev:server   # 终端 A
pnpm dev:web      # 终端 B
```

## 2. PoC 覆盖的链路

```text
Mock Agent（Express）
  └─ 生成合法 A2UI 消息
       ├─ createSurface
       ├─ updateComponents（Basic Catalog + EvidenceChip）
       └─ updateDataModel（/role、/preferences、/ui）
            ↓ HTTP
浏览器
  ├─ MessageProcessor（官方 web_core）
  ├─ A2uiSurface（官方 React renderer）
  ├─ A2UI DataModel ←→ Workspace State 同步桥
  └─ Button action → ActionPayload → App Shell
            ↓ POST /api/action
Mock Agent
  └─ 校验 action 白名单 / 必填 context
       ├─ 应用确定性 reducer
       └─ 返回 updateDataModel 消息
```

### 2.1 组件渲染

初始 surface 由以下组件构成（全部通过官方 `A2uiSurface` 渲染）：

- Basic Catalog：`Column`、`Row`、`Card`、`Text`、`TextField`、`Button`
- 自定义：`EvidenceChip`（Zod schema + `createComponentImplementation`）
- 同一个 Catalog：`basicCatalog.derive({ catalogId: TESSERA_CATALOG_ID, components: [EvidenceChip] })`

```json
{
  "version": "v0.9",
  "updateComponents": {
    "surfaceId": "explore-main",
    "components": [
      { "id": "root", "component": "Column", "children": ["banner", "profile-card", "..."] },
      { "id": "role-title", "component": "Text", "text": { "path": "/role/displayName" }, "variant": "h2" },
      { "id": "pref-region-field", "component": "TextField", "label": "关注地区",
        "value": { "path": "/preferences/region" }, "variant": "shortText" },
      { "id": "compare-button", "component": "Button", "variant": "primary",
        "child": "compare-button-label",
        "action": { "event": { "name": "add_to_compare", "context": {
          "roleId": { "path": "/role/id" },
          "roleName": { "path": "/role/displayName" }
        } } } },
      { "id": "evidence-chip", "component": "EvidenceChip",
        "label": { "path": "/role/sourceLabel" }, "sourceId": { "path": "/role/sourceId" },
        "status": "unverified" }
    ]
  }
}
```

完整消息：`evidence/protocol/session-response.json`。

### 2.2 数据绑定（surface → Workspace State）

- `TextField` 的 `value` 绑定 `/preferences/region`。
- 用户在输入框键入「上海」后：
  1. 官方 Basic Catalog 的 binder 更新 surface `DataModel`；
  2. `startSurfaceSync` 订阅 `/preferences/region`，检测到值变化；
  3. 以 origin `surface:explore-main` 写入 Workspace State；
  4. 另一个绑定同一路径的 `Text` 立即显示「上海」；
  5. store 订阅把 Workspace State 写入 `localStorage`（key `tessera.career-lab.workspace.v1`）。

E2E 校验：

```text
input.fill('上海')
→ .surface-frame 文本包含「上海」
→ localStorage.preferences.region === '上海'
```

截图：`evidence/screenshots/02-data-binding.png`。

### 2.3 Action 回传（surface → agent → surface）

点击「加入比较」后：

**A2UI 实际发出的 `ActionPayload`**（服务端日志原文，已解析路径绑定）：

```json
{
  "sessionId": "7d4c86d1-...",
  "surfaceId": "explore-main",
  "name": "add_to_compare",
  "sourceComponentId": "compare-button",
  "context": {
    "roleId": "role-technical-artist-demo",
    "roleName": "技术美术（Phase 0 示例）"
  },
  "timestamp": "2026-11-11T08:08:57.678Z",
  "workspace": { "...": "客户端权威 Workspace State 快照" }
}
```

注意：`roleId` / `roleName` 不是前端手写字符串，而是 A2UI action context 中的 `{path: ...}` 由官方 binder 解析出来的值。

**Mock Agent 返回的 3 条消息**（`evidence/protocol/action-response.json`）：

```json
[
  { "version": "v0.9", "updateDataModel": {
      "surfaceId": "explore-main", "path": "/ui/status",
      "value": "已加入比较：技术美术（Phase 0 示例）。比较集合现有 1 个职业。" } },
  { "version": "v0.9", "updateDataModel": {
      "surfaceId": "explore-main", "path": "/ui/compareCount", "value": 1 } },
  { "version": "v0.9", "updateDataModel": {
      "surfaceId": "explore-main", "path": "/workspace/comparisonRoleIds",
      "value": ["role-technical-artist-demo"] } }
]
```

界面结果：

- 状态文本更新为「已加入比较…」；
- 顶部 Workspace 摘要「比较集合 1 / 4」「已关注 1」；
- 日志面板出现 `ACTION`、3 条 `INBOUND updateDataModel`、`INFO Agent 已确认 add_to_compare`。

截图：`evidence/screenshots/03-action-roundtrip.png`。

### 2.4 刷新恢复

刷新浏览器后：

- 重新请求 `/api/session`，重建 surface；
- 从 `localStorage` 恢复 Workspace State（上海、1 个比较职业）；
- 同步桥在 surface 创建后把 `/preferences/region` 重新种子化到输入框；
- 界面顶部显示「已从本地恢复工作空间」。

E2E 校验：刷新后 `input.value === '上海'` 且摘要为 `1 / 4`。

截图：`evidence/screenshots/04-after-reload.png`。

> 设计上没有持久化 surface / 组件 JSON。刷新时 surface 由最新 agent 消息重建，避免旧 surface 覆盖新 Workspace State（对应 PRD A09 的早期风险）。

## 3. 截图

### 3.1 初始渲染

![初始渲染](../../evidence/screenshots/01-initial-render.png)

### 3.2 数据绑定

![数据绑定](../../evidence/screenshots/02-data-binding.png)

### 3.3 Action 回传

![Action 回传](../../evidence/screenshots/03-action-roundtrip.png)

### 3.4 刷新恢复

![刷新恢复](../../evidence/screenshots/04-after-reload.png)

### 3.5 v1.0 探针

![v1.0 探针](../../evidence/screenshots/05-v1-probe.png)

## 4. 自动化验收脚本

`scripts/e2e-phase0.mjs` 使用 Playwright Core 驱动本机 Chrome，执行：

1. 打开首页，断言 surface 渲染、`EvidenceChip` 存在、`TextField` 存在；
2. 输入「上海」，断言 linked Text 与 localStorage 更新；
3. 点击「加入比较」，断言状态文本、Workspace 计数、inspector 日志、服务端 action 日志；
4. 刷新，断言 Workspace State 恢复且输入框重新种子化；
5. 打开 `/probe-v1.html`，断言 v1.0 surface 渲染、两种 v0.9 字段被拒绝；
6. 断言无 page error / console error；
7. 写入 `evidence/phase0-e2e.json`，失败时 exit 1。

运行结果：

```text
✓ A2UI surface rendered
✓ Data model two-way binding
✓ Action round-trip
✓ Reload restore
✓ v1.0 compatibility probe
E2E PASSED
```

## 5. 单元测试（状态同步与 reducer）

```text
packages/workspace-state/test/surface-sync.test.ts
  ✓ seeds a bound surface path from the workspace
  ✓ writes surface edits into the workspace with the surface origin
  ✓ pushes workspace changes made by another origin into the surface
  ✓ does not echo a surface edit back into the same surface
  ✓ ignores unbound surface paths
  ✓ stops syncing after dispose
  ✓ adds a role to the comparison set once
  ✓ rejects an unknown preference key
  ✓ leaves server-owned actions untouched

Tests  9 passed (9)
```

## 6. 开发过程中实际遇到的失败与修复

这些不是“理论风险”，是本次运行中真实出现的：

| 现象 | 原因 | 修复 |
| --- | --- | --- |
| v1.0 探针首次校验失败：`probe-title` 不是合法 UAX #31 id | 直接把 v0.9 的连字符 id 用于 v1.0 | 保留为兼容性证据；v1.0 探针改用 `probeTitle` |
| v1.0 探针再次失败：`variant: h2` 非法 | v0.9 与 v1.0 的 Text variant 集合不同 | 保留为兼容性证据；探针改用 `body` |
| 首次点击「加入比较」返回 `未产生变化：already compared` | 客户端先乐观更新，又把**更新后的** workspace 快照发给服务端，服务端二次应用 | 发送 action 前的 workspace 快照，服务端只应用一次 |
| 首屏 favicon 404 污染 console error | 没有 favicon | 加入 inline SVG favicon，E2E 断言 console error 为 0 |

## 7. 已知限制（Phase 0 范围）

- 只有 1 个 Explore 形状的 surface；没有 Compare/Decide/Prepare surface。
- 职业内容是显式占位 fixture，不是真实职业研究，也没有薪资数字。
- Mock Agent 没有 LLM；`Live` 模式未实现。
- action 只实现 `select_role` / `add_to_compare` / `remove_from_compare` / `update_preference`；`change_dimension` / `generate_plan` / `submit_interview_answer` 在白名单中但返回 `ACTION_NOT_IMPLEMENTED`。
- 服务端 workspace 与客户端是“快照对齐”，不是真正的多端协作同步；单浏览器单会话场景足够。
- 没有组件级错误边界；A2UI processing error 会显示在日志，surface 可能局部空白。Phase 4 补。
