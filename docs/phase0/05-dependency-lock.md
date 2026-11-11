# 05 · 依赖锁定清单

> 锁版原则：**A2UI 相关的直接依赖全部精确版本（不带 `^`/`~`），以 `pnpm-lock.yaml` 为准；任何升级必须重跑 Phase 0 E2E 与 v1.0 探针。**

## 1. 直接依赖

| 包 | 锁定版本 | 位置 | 用途 |
| --- | --- | --- | --- |
| `@a2ui/react` | `0.15.0` | `apps/web` | 官方 React Renderer（`A2uiSurface`、`createComponentImplementation`） |
| `@a2ui/web_core` | `0.15.0` | `apps/web` | 官方 Core（`MessageProcessor`、Basic Catalog、Catalog/Zod） |
| `react` | `19.3.1` | `apps/web` | UI |
| `react-dom` | `19.3.1` | `apps/web` | DOM renderer |
| `zod` | `3.25.76` | `apps/web` / `apps/server` | runtime schema；Renderer peer 要求 `^3.25.76` |
| `zustand` | `5.1.0` | `packages/workspace-state` | Workspace store（vanilla，可 Node 测试） |
| `express` | `5.3.0` | `apps/server` | Mock Agent |
| `vite` | `7.3.8` | `apps/web` | dev / build |
| `@vitejs/plugin-react` | `5.2.0` | `apps/web` | React 插件 |
| `typescript` | `5.9.3` | root | 类型检查 |
| `vitest` | `4.1.12` | `packages/workspace-state` | 单测 |
| `tsx` | `4.23.15` | `apps/server` | 直接运行 TS |
| `playwright-core` | `1.65.0` | root | E2E（使用本机 Chrome，不下载浏览器） |
| `concurrently` | `9.2.1` | root | 并行 dev server |

`@types/react@19.3.0`、`@types/react-dom@19.3.0`、`@types/node@24.19.2`、`@types/express@5.0.6` 为类型依赖。

## 2. A2UI 包的完整性信息

来自 npm registry（原始 JSON 存于 `evidence/npm/`）：

| 包 | 发布日 | integrity | shasum |
| --- | --- | --- | --- |
| `@a2ui/react@0.15.0` | 2026-11-02T02:43:37.733Z | `sha512-SkbdIMoRgtYNGh+nSEvK8YHDSAgS8LVFggDMCYdDqrUAWMLb2PS1unYOL8lfkXjskYK/+VoD7sa6X+I2F+F62w==` | `d959b0e52861a3ea42b499a1e7eb7442bfbd445f` |
| `@a2ui/web_core@0.15.0` | 2026-11-02T02:44:15.018Z | `sha512-S3k9rAJ9O55z5TlDeWy22ly3yQnDLO+XBWihlL5JQSuyxaCUmd7jgFnxO4eq/Bn6dSgdBF0WG8cve/euMoz8SA==` | `5022947ca23d5d685366c3b66022f2cd12a07599` |

## 3. 关键传递依赖

| 包 | 版本 | 来源 |
| --- | --- | --- |
| `@a2ui/markdown-it` | `0.2.2` | `@a2ui/react` |
| `markdown-it` | `14.3.3` | `@a2ui/react` |
| `clsx` | `2.1.1` | `@a2ui/react` |
| `lit` | `3.3.3` | `@a2ui/web_core` |
| `@lit/context` | `1.1.6` | `@a2ui/web_core` |
| `@preact/signals-core` | `1.14.5` | `@a2ui/web_core` |
| `zod-to-json-schema` | `3.25.2` | `@a2ui/web_core` |
| `redos-detector` | `6.1.4` | `@a2ui/web_core` |
| `rollup` | `4.68.2` | Vite |
| `esbuild` | `0.28.2` | Vite / tsx |
| `scheduler` | `0.28.0` | react-dom |

完整树：`pnpm list --depth 1`；精确 resolution：`pnpm-lock.yaml`。

## 4. 为什么不是“最新”

| 候选 | 未采用原因 |
| --- | --- |
| `@a2ui/react` 新于 `0.15.0` | 2026-11-11 时 `0.15.0` 为 latest；锁版以已实测为准，不追新 |
| A2UI v1.0 | React 包无 `v1_0` 入口；v1.0 schema 与 v0.9 字段不兼容（见 [协议核验](01-protocol-compatibility.md)） |
| `zod@4` | `@a2ui/react` peer 要求 `^3.25.76`；zod 4 的 API/类型不保证兼容 |
| `typescript@7` | 本仓库用 TS 5.9.3 验证通过；TS 7 是不同实现，不在 Phase 0 引入未知变量 |
| `vite@8` | `7.3.8` 与 `@vitejs/plugin-react@5.2.0` 已通过 build；升级无收益 |
| `playwright` 完整包 | `playwright-core` + 本机 Chrome 足够，避免下载 Chromium |
| 其他 Agent 框架 | PRD 明确禁止无理由引入多 Agent 框架 |

## 5. 安装与锁定

```bash
# 必须使用 lockfile
pnpm install --frozen-lockfile

# 确认实际安装版本
pnpm list @a2ui/react @a2ui/web_core react zod --depth 0
pnpm why @a2ui/web_core
```

`pnpm-workspace.yaml`：

```yaml
packages:
  - apps/*
  - packages/*
allowBuilds:
  esbuild: true
```

> 说明：pnpm 11 默认阻止依赖 postinstall。`esbuild` 是 Vite/tsx 的构建依赖，已显式允许；其余依赖没有运行安装脚本。该配置不扩大运行时权限。

## 6. 升级规则（Phase 1 起继续适用）

1. 不允许 `^`/`~` 漂移 A2UI 包；只能显式改版本并提交 lockfile。
2. 升级 `@a2ui/react` / `@a2ui/web_core` 前：
   - 重跑 `pnpm typecheck`、`pnpm test`、`pnpm build`、`pnpm e2e:phase0`；
   - 重跑 `/probe-v1.html`，记录 v1.0 行为是否变化；
   - 检查 `exports` 是否新增 `./v1_0`；
   - 检查 Basic Catalog `protocolVersion` 是否变化。
3. 升级 zod：必须在 `@a2ui/react` peer 范围内；否则会出现运行时 schema 不兼容。
4. 升级 React：peer 允许 `^18 || ^19`；升级后重点回归 TextField 双向绑定与 `A2uiSurface` 卸载。
5. 任何 A2UI 相关变更都要更新本文件与 `evidence/`。

## 7. 复现性检查清单

- [ ] `pnpm install --frozen-lockfile` 成功
- [ ] `pnpm list @a2ui/react @a2ui/web_core --depth 0` 显示 `0.15.0`
- [ ] `pnpm why zod` 只解析到 `3.25.76`
- [ ] `pnpm e2e:phase0` 输出 `E2E PASSED`
- [ ] `evidence/phase0-e2e.json` 的 `toolchain` 与上表一致
