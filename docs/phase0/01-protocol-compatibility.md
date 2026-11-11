# 01 · A2UI React Renderer 与协议版本兼容性核验

> 核验日期：2026-11-11  
> 核验对象：`@a2ui/react@0.15.0`、`@a2ui/web_core@0.15.0`、官方 Basic Catalog、A2UI v0.9.1 / v1.0 规范  
> 结论：**锁 v0.9 线，不用 v1.0。**

## 1. 官方资料与实际包是否一致

先看官方入口：

- 仓库：<https://github.com/a2ui-project/a2ui>
- Renderer 兼容说明（现重定向到 SDK 页）：<https://a2ui.org/concepts/sdks/#renderer-sdk>
- Catalog 概念：<https://a2ui.org/concepts/catalogs/>

官方 SDK 页声称 React Renderer 支持 `v0.8`、`v0.9.1`、`v1.0`。但**包的公开 API 与 README 并不支持这个说法用于新项目**：

### 1.1 `@a2ui/react@0.15.0` 的包事实

从 npm 元数据解包检查（`evidence/npm/a2ui-react-0.15.0.json`）：

```json
"exports": {
  ".":       { "import": "./index.js" },
  "./v0_8":  { "import": "./v0_8/index.js" },
  "./v0_9":  { "import": "./v0_9/index.js" },
  "./styles": { "import": "./styles/index.js" }
}
```

- **没有 `./v1_0` 入口。**
- 主入口的 TypeScript 声明只重新导出 `v0_9` 类型（`index.d.ts` → `./v0_9`）。
- README 原文：
  - “**v0.9 Native**: Built specifically for the A2UI v0.9 protocol…”
  - “For new projects, it is recommended to use the **v0.9** protocol.”
- peer 依赖：`react ^18 || ^19`、`zod ^3.25.76`。
- 依赖：`@a2ui/web_core ^0.15.0`、`@a2ui/markdown-it ^0.2.2`。

### 1.2 `@a2ui/web_core@0.15.0` 的包事实

- 导出 `./v0_8`、`./v0_9`、`./v1_0`。
- 因此 **Core 支持 v1.0 消息处理**，但这不等于 React Renderer 提供 v1.0 的正式渲染 API。
- 随包 Basic Catalog 的运行时值：

```text
basicCatalog.id                = https://a2ui.org/specification/v0_9/catalogs/basic/catalog.json
basicCatalog.protocolVersion   = 0.9
```

- 其 `createSurface` schema 同时接受 envelope `v0.9` 与 `v0.9.1`，并把 surface 的 `protocolVersion` 归一化为 `v0.9`（实测）。

## 2. 实测：v0.9 / v0.9.1 envelope

用 `MessageProcessor` + `basicCatalog` 发送两条消息（createSurface + updateComponents），分别使用 `v0.9` 与 `v0.9.1`：

```text
v0.9    surface: true  protocol: v0.9  errors: []
v0.9.1  surface: true  protocol: v0.9  errors: []
```

结论：

- v0.9 线内部，`v0.9` 与 `v0.9.1` envelope 都可被当前 renderer 接受。
- 运行时把 surface 协议归一化为 `v0.9`，因此**不要在同一个 surface 里混写 `v0.9` / `v0.9.1` / `1.0`**。
- 本项目统一使用 `v0.9` envelope（与官方 README 示例、Basic Catalog 一致），文档中称其为“v0.9 线 / v0.9.1 规范兼容”。

## 3. 实测：v1.0 到底能不能跑

为了避免“看文档下结论”，仓库里保留了独立探针页 `/probe-v1.html`（代码 `apps/web/src/probe-v1.tsx`），它做两件事：

### 3.1 用 v1.0 Basic Catalog 创建并渲染一个 surface

```json
{
  "version": "1.0",
  "createSurface": {
    "surfaceId": "probe-v1",
    "catalogId": "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json",
    "components": [
      { "id": "root", "component": "Column", "children": ["probeTitle", "probeBody"] },
      { "id": "probeTitle", "component": "Text", "text": "A2UI v1.0 basic surface", "variant": "body" }
    ],
    "dataModel": {}
  }
}
```

浏览器结果（`evidence/screenshots/05-v1-probe.png`，`evidence/phase0-e2e.json` → `probe`）：

```json
{
  "status": "rendered",
  "surfaceProtocolVersion": "1.0",
  "rootComponentId": "root",
  "errors": []
}
```

**v1.0 basic surface 确实被同一个 `A2uiSurface` 挂载并渲染出文本。** 这说明 React 渲染层与 Core 的 v1.0 处理能力有部分重叠，不能简单说“完全不支持”。

### 3.2 但 v0.9 字段会被 v1.0 schema 拒绝

探针把两组“v0.9 风格”的 payload 喂给 v1.0 surface，均被拒绝：

| 混用字段 | v1.0 实际错误 |
| --- | --- |
| 组件 id `probe-title`（含连字符） | `Component id 'probe-title' must be a valid UAX #31 identifier` |
| `Text` 的 `variant: "h2"` | `variant: Invalid enum value. Expected caption \| body, received 'h2'` |

这说明：

- v1.0 对组件 id 采用 UAX #31 标识符规则；v0.9 允许的 `profile-card` / `compare-button` 等 id 在 v1.0 会直接校验失败。
- v1.0 的 `Text` variant 集合与 v0.9 不同（v0.9 有 h1–h5，v1.0 当前只有 caption/body）。
- 把 v0.9 的组件 JSON 改一个 `version` 字段丢给 v1.0，是**非法混用**。

### 3.3 v1.0 不能作为 Alpha 锁版的原因

1. `@a2ui/react` 没有 `v1_0` 入口，也没有 v1.0 的自定义 Catalog / renderer 文档；当前能渲染是“共用 `A2uiSurface` 的偶然重叠”，不是官方承诺的 React v1.0 API。
2. 自定义领域组件需要 v1.0 的 Catalog 注册与 schema 规则；我们尚未验证 v1.0 下自定义组件、action、函数 RPC 的完整链路。
3. v1.0 与 v0.9 的字段语义不同（id、variant、data model、action 等），切换会重写全部 fixture 与 Catalog，Phase 0 没有这个预算。
4. PRD 明确要求“锁定互相兼容的协议与依赖版本，不混用字段”。v0.9 线已有官方 README 的明确支持与可工作的 Basic Catalog，风险最低。

**决定：Alpha Phase 0–2 锁 v0.9 线。v1.0 作为 Phase 4 之后的技术预研，不进入产品代码。**

## 4. 锁版矩阵

| 层 | 锁定值 | 证据 |
| --- | --- | --- |
| Wire envelope | `v0.9` | 所有 `createSurface` / `updateComponents` / `updateDataModel` 消息；`evidence/protocol/*.json` |
| 规范线 | v0.9.1（v0.9 线） | 官方 SDK 页；Basic Catalog `protocolVersion: 0.9`；v0.9.1 envelope 实测接受 |
| React Renderer | `@a2ui/react@0.15.0`，入口 `@a2ui/react/v0_9` | npm exports / README / 实际渲染 |
| Core | `@a2ui/web_core@0.15.0`，入口 `@a2ui/web_core/v0_9` | npm exports / MessageProcessor 实际运行 |
| Basic Catalog | `@a2ui/web_core/v0_9/basic_catalog` | 实际组件渲染（Text/Card/Button/TextField/Column/Row） |
| 自定义 Catalog | `TESSERA_CATALOG_ID = https://tessera.local/catalogs/career/v1.json` | `basicCatalog.derive(...)`，客户端与服务端共用 ID |
| Schema 校验 | `zod@3.25.76` | Renderer peer 要求 `^3.25.76`；不可用 zod 4 |
| React | `19.3.1` | peer `^18 || ^19`；实际运行 |

## 5. 代码层面如何保证“不混用”

- `packages/protocol/src/index.ts` 只有一个 `A2UI_WIRE_VERSION = 'v0.9'`，所有消息 builder 共享。
- 自定义 Catalog 通过 `basicCatalog.derive({ catalogId: TESSERA_CATALOG_ID, components: [...] })` 构建，版本继承 Basic Catalog 的 `0.9`。
- 浏览器只从 `@a2ui/react/v0_9`、`@a2ui/web_core/v0_9` 导入；没有引用 `v1_0`。
- v1.0 探针页单独存在，**不进入应用路由与生产构建入口**（Vite 生产构建只打包 `index.html`）。
- `evidence/protocol/action-request.json` 可核对：action envelope 不含任何 v1.0 字段。

## 6. 复现方式

```bash
# 1. 查看包入口
node -e "console.log(require('./apps/web/node_modules/@a2ui/react/package.json').exports)"

# 2. 启动两个 dev server
pnpm dev:server
pnpm dev:web

# 3. 打开 v1.0 探针
open http://127.0.0.1:5173/probe-v1.html

# 4. 或跑完整 E2E（含探针）
pnpm e2e:phase0
```

## 7. 残余不确定性

- 官方文档声称 React 支持 v1.0，与包 README / exports 不一致。我们以**实际包 API + 运行结果**为准。
- v0.9.1 与 v0.9 的差异没有逐条穷举；本项目只使用两者共同接受的 envelope 与 Basic Catalog 字段。
- A2UI 仍是 pre-1.0 项目，`0.15.0` 可能继续演进；升级前必须重跑 `pnpm e2e` 与 `/probe-v1.html`。
