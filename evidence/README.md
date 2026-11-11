# Phase 0 运行证据

本目录只保留可复现的原始证据，不放手工编造的结果。

| 路径 | 内容 | 生成方式 |
| --- | --- | --- |
| `screenshots/01-initial-render.png` | 初始 A2UI surface（Basic Catalog + EvidenceChip） | `scripts/e2e-phase0.mjs` |
| `screenshots/02-data-binding.png` | TextField → data model → Workspace State | 同上 |
| `screenshots/03-action-roundtrip.png` | Button action → mock agent → updateDataModel | 同上 |
| `screenshots/04-after-reload.png` | 刷新后 Workspace State 恢复 | 同上 |
| `screenshots/05-v1-probe.png` | v1.0 兼容性探针 | 同上 |
| `phase0-e2e.json` | E2E 断言、toolchain、探针结果、服务端 action 日志 | `pnpm e2e` |
| `protocol/session-response.json` | 初始 session + 3 条 A2UI 消息 | `GET /api/session` |
| `protocol/action-request.json` | 带 workspace 快照的 action envelope | `POST /api/action` |
| `protocol/action-response.json` | 3 条 `updateDataModel` + 更新后的 workspace | 同上 |
| `logs/server.log` | mock agent 的入站/出站 JSON 与 HTTP 日志 | `pnpm dev:server` 标准输出 |
| `logs/web.log` | Vite dev server 启动日志 | `pnpm dev:web` 标准输出 |
| `logs/install.log` | `pnpm install --frozen-lockfile` 输出 | 验收命令 |
| `logs/typecheck.log` | 四个 workspace 的类型检查输出 | `pnpm typecheck` |
| `logs/test.log` | 9 个同步/reducer 单测输出 | `pnpm test` |
| `logs/build.log` | Web 生产构建输出（746 kB / gzip 216 kB） | `pnpm build` |
| `logs/e2e.log` | E2E 通过输出与 toolchain | `pnpm e2e` |
| `npm/a2ui-react-0.15.0.json` | npm registry 原始元数据（含 integrity） | `curl https://registry.npmjs.org/@a2ui/react` |
| `npm/a2ui-web_core-0.15.0.json` | 同上 | `curl https://registry.npmjs.org/@a2ui/web_core` |

## 复现

```bash
# 终端 A
pnpm dev:server > evidence/logs/server.log 2>&1
# 终端 B
pnpm dev:web > evidence/logs/web.log 2>&1

pnpm e2e
```

E2E 使用本机 Chrome，可用 `CHROME_PATH` 覆盖路径；应用地址可用 `BASE_URL` 覆盖。

## 注意

- 截图中的职业内容是显式标注的 Phase 0 占位 fixture，不是已核实职业数据，也没有薪资数字。
- `logs/server.log` 会保留多轮调试/验收的 session；`phase0-e2e.json` 中记录了本次验收实际使用的 `sessionId`。
- 证据中的时间戳为 UTC（例如 `08:08:57Z`），界面显示为本地时间（Asia/Shanghai）。
