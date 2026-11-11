# 06 · 风险与下一阶段文件计划

> 当前状态：Phase 0 完成，等待人工验收。**不自动进入 Phase 1。**

## 1. 风险清单

### 1.1 高优先级

| # | 风险 | 影响 | 缓解 |
| --- | --- | --- | --- |
| R1 | A2UI 仍是 pre-1.0，`0.15.0` API 可能变化 | Renderer / Core 升级后 PoC 失效 | 精确锁版；升级前重跑 E2E + v1.0 探针；不追 latest |
| R2 | v1.0 支持“半可用”（能渲染 basic surface，但 schema 不兼容且无 React 入口） | 误以为可以平滑升级，混用字段导致运行时拒绝 | 明确锁 v0.9；v1.0 仅探针；禁止在应用代码出现 `version: '1.0'` |
| R3 | 自定义 Catalog 与 mock agent 的组件名/schema 漂移 | 服务端发出客户端不认识的组件，surface 空白 | 共享 `TESSERA_CATALOG_ID`；Phase 1 把 Catalog 文档导出给服务端做校验；E2E 断言 |
| R4 | 职业数据真实性 | 把占位 fixture 当真实职业资料，违反 PRD | 当前内容全部标注 `unverified` + “Phase 0 示例”；Phase 1 建 `SourceRecord`，缺失就显示“暂无可靠数据”，绝不生成薪资 |
| R5 | Workspace 快照由客户端上传，服务端不真正可信 | 多用户/多端场景会被覆盖或伪造 | Alpha 单浏览器单用户可接受；Phase 3 改增量 patch + `baseVersion` + 服务端 schema 校验 |
| R6 | 多 surface 同时写同一路径 | 后写覆盖先写 | Phase 0 单 surface；Phase 2 加路径所有权与 action-only 跨 surface 修改（见 [同步设计](04-state-sync.md#6-多-surface-扩展phase-2)） |

### 1.2 中优先级

| # | 风险 | 影响 | 缓解 |
| --- | --- | --- | --- |
| R7 | Basic Catalog 视觉偏“组件库默认”，不像完整产品 | 作品集观感受限 | Phase 4 做设计系统；Phase 1 先保证信息架构 |
| R8 | Web bundle 746 kB（gzip 216 kB） | 首屏偏慢 | Phase 4 路由级 code split；A2UI 单独 chunk |
| R9 | 只用本机 Chrome 做 E2E，Chrome 路径硬编码 | 换机器 E2E 失败 | 支持 `CHROME_PATH` 环境变量；CI 用 Playwright 浏览器 |
| R10 | localStorage 无迁移/配额处理 | 结构变更后旧数据阻塞 | Phase 1 加 `schemaVersion` 迁移 + 损坏回退 |
| R11 | 服务端 session 在内存，重启丢失 | 刷新后需要重建 session | Alpha 可接受；Phase 1 明确“单浏览器本地会话”语义 |
| R12 | A2UI 消息 / markdown 是不可信输入 | XSS / 布局 DoS | 不执行模型 HTML/JS；Phase 1 加 CSP、markdown sanitize、surface 节点数限制 |
| R13 | 无障碍与响应式未系统验证 | 移动端/键盘体验差 | Phase 4 专项；Phase 1 保持语义化 shell |

### 1.3 低优先级 / 观察项

- `@a2ui/react` 的 `injectStyles()` 与 Basic Catalog 样式注入顺序可能影响主题变量；当前用 `.surface-frame` 覆盖已验证。
- v0.9 的 `sendDataModel` 没有自动把 data model 附到 ActionPayload；Phase 3 若依赖官方行为要重新核对。
- 当前 action 的 workspace 快照较大；职业数据变多后需改增量。
- 没有真实 LLM 的错误/超时/回退路径；Phase 2 再设计。

## 2. 阶段闸口

PRD 的人工闸口要求每个阶段结束提交：修改文件、运行截图/日志、测试结果、风险、下一阶段建议，然后**停止等待确认**。本 Phase 0 已提交；在用户明确批准前不开始 Phase 1。

## 3. Phase 1 建议文件计划

Phase 1 目标（来自 PRD）：

- 四模块真实导航，统一输入区、全局 Workspace State、保存/恢复。
- 建立目录、画像、来源 schema，种子数据及来源标识。
- 每个模块有可见入口和真实基础交互；暂可 Mock。
- 验收：四模块能打开；职业选择跨模块保持；数据不足/未知状态正确。

### 3.1 Web 应用

```text
apps/web/src/
├── main.tsx                         # 只负责 loader / 全局样式
├── app/
│   ├── AppShell.tsx                 # 顶栏 + 侧边栏 + 内容区 + 证据面板
│   ├── routes.tsx                   # /explore /compare /decide /prepare
│   ├── navigation.ts                # 四模块元数据（label / path / icon / phase）
│   ├── providers/
│   │   ├── WorkspaceProvider.tsx    # store + 持久化 + 迁移
│   │   └── A2uiProvider.tsx         # processor 生命周期、surface 注册表
│   └── components/
│       ├── Topbar.tsx               # 品牌 / 标题 / Mock-Live / 错误
│       ├── SidebarNav.tsx           # 桌面侧边栏 + 移动端简化
│       ├── GlobalAgentInput.tsx     # 全局输入 + TaskIntent 预览
│       ├── WorkspaceSummary.tsx
│       ├── EvidencePanel.tsx        # 来源/时间/状态（确定性 UI）
│       ├── PhaseBadge.tsx
│       ├── EmptyState.tsx
│       ├── ErrorBanner.tsx
│       └── ErrorBoundary.tsx
├── modules/
│   ├── explore/
│   │   ├── ExplorePage.tsx          # 搜索 + 分类 + 职业列表 + A2UI 档案
│   │   ├── ExploreList.tsx
│   │   └── ExploreFallback.tsx      # 无 surface / agent 失败时的确定性 fallback
│   ├── compare/
│   │   ├── ComparePage.tsx          # 2–4 职业、维度、A2UI 矩阵
│   │   └── CompareFallback.tsx
│   ├── decide/
│   │   ├── DecidePage.tsx           # 偏好 / 约束 / 权衡卡片
│   │   └── PreferenceForm.tsx
│   └── prepare/
│       ├── PreparePage.tsx          # 目标职业 + 清单 / 单轮面试入口
│       └── PrepareFallback.tsx
├── a2ui/
│   ├── catalog.tsx                  # 现有；Phase 1 加 CareerProfileCard/EvidenceChip
│   ├── A2uiHost.tsx                 # 单 surface 渲染 + 错误边界
│   ├── useSurfaces.ts               # processor → React state
│   └── messages.ts                  # 仅用于 mock 消息构造，不放业务事实
├── lib/
│   ├── api.ts                       # 现有；扩展 session/workspace/intent
│   ├── storage.ts                   # localStorage key / schema version / migrate
│   ├── intent.ts                    # 轻量 TaskIntent 解析（Mock）
│   └── logger.ts                    # 统一日志事件
└── styles/
    ├── tokens.css
    ├── shell.css
    └── modules.css
```

Phase 1 先不做的组件：`ComparisonMatrix`、`PreferenceEditor`、`InterviewQuestionCard` 可在 Phase 2/3 加；Phase 1 的 Compare/Decide/Prepare 允许确定性 fallback UI + 基础交互，不为“没有 A2UI surface”阻塞。

### 3.2 数据包

```text
packages/career-data/
├── package.json
├── src/
│   ├── index.ts
│   ├── schema/
│   │   ├── role-record.ts       # roleId/displayName/aliases/category/parent/taxonomyStatus
│   │   ├── role-profile.ts      # responsibilities/skills/deliverables/collaborators/variants/paths/sourceIds/reviewStatus
│   │   ├── source-record.ts     # publisher/url/publishedAt/collectedAt/trust/verification
│   │   ├── salary-observation.ts# region/period/currency/basis/sample/values/sourceId/comparable
│   │   └── common.ts
│   ├── seed/
│   │   ├── sources.json
│   │   ├── roles.json           # 30–40 个候选角色，允许资料不全
│   │   └── profiles/            # 8–12 个深度画像（真实来源可核实）
│   └── repository.ts            # 查询、别名搜索、完整度、来源聚合
└── test/
    ├── repository.test.ts
    └── schema.test.ts
```

数据纪律：

- 没有 `SourceRecord` 的画像不得进入“已核实”状态；显示 `unverified` / “暂无可靠数据”。
- `SalaryObservation` 没有来源就不写数值；UI 只显示“暂无可靠薪资数据”。
- `taxonomyStatus` 允许 `canonical` / `sub-role` / `alias` / `provisional`，用于“AI 美术模型评测”这类细分岗位。
- 种子数据必须人工核对来源；Phase 1 只承诺“已入库条目真实可追溯”，不用模型凑数。

### 3.3 Server

```text
apps/server/src/
├── index.ts                 # 保留；拆分路由
├── routes/
│   ├── session.ts           # GET /api/session
│   ├── workspace.ts         # GET/PUT /api/workspace（Phase 1 可只读）
│   ├── agent.ts             # POST /api/agent/task（Mock，Phase 2 Live）
│   └── actions.ts           # POST /api/action
├── agent/
│   ├── mockAgent.ts         # 任务 → 确定性 A2UI 消息
│   ├── intentRouter.ts      # 关键词/规则 → TaskIntent（Mock）
│   ├── messageBuilders.ts   # 复用 packages/protocol
│   └── validators.ts        # action / workspace / message schema
├── sessions/store.ts        # 内存 session（Alpha）
└── data.ts                  # Phase 1 改为 import @tessera/career-data
```

### 3.4 共享协议扩展

```text
packages/protocol/src/
├── index.ts                 # 现有导出
├── a2ui.ts                  # 消息类型 / builder（从 index 拆出）
├── workspace.ts             # WorkspaceState / initial / schemaVersion
├── actions.ts               # 白名单 / 定义 / 请求响应
└── task-intent.ts           # explore|compare|decide|prepare + operands + requestedView
```

不要为了“以后可能用到”引入多 Agent、向量库或复杂状态机。

### 3.5 Phase 1 验收映射

| PRD 用例 | Phase 1 目标 |
| --- | --- |
| A01 四模块入口 | `/explore` `/compare` `/decide` `/prepare` 均可打开，不是“即将上线” |
| A02 搜索技术美术/TA | 数据层别名匹配；列表/档案可见 |
| A03 跨职能对比选择 | 可把 2–4 个职业加入 comparisonRoleIds |
| A06 无薪资数据 | 显示“暂无可靠数据”，不生成数字 |
| A07 偏好保留 | 在 Decide 设置偏好，切到 Prepare 仍保留 |
| A09 刷新/切模块恢复 | Workspace 持久化 + 迁移；旧 surface 不覆盖新状态 |
| A11 Mock/Live | Mock 徽标 + 模式字段；Live 暂不实现 |

A04/A05/A08/A10/A12 主要留到 Phase 2/3/4。

## 4. Phase 2–4 预告（不在本次执行）

| 阶段 | 重点 | 主要新增文件 |
| --- | --- | --- |
| Phase 2 | Explore/Compare 深度；多 surface；change_dimension；Mock/Live | `a2ui/surfaces/CompareMatrix.tsx`、`agent/liveAgent.ts`、`server/llm/*`、`modules/compare/*` |
| Phase 3 | Decide/Prepare 闭环；偏好编辑器；面试卡；cross-module data | `PreferenceEditor.tsx`、`InterviewQuestionCard.tsx`、`prepare/*`、`workspace patch` |
| Phase 4 | 稳定性/视觉/测试/作品集 | `tests/e2e/*`、`docs/architecture.md`、`docs/sources.md`、`README` 演示材料 |

## 5. 建议的 Phase 1 提交物

1. 四模块可运行截图（桌面 + 移动）。
2. 数据 schema + 种子数据来源表（每条 URL / 采集日 / 核验状态）。
3. Workspace 持久化 / 重置 / 迁移说明。
4. Mock 模式标识与 Mock/Live 边界说明。
5. 自动化测试：路由可打开、职业选择跨模块、未知状态、刷新恢复。
6. 风险更新：数据真实性、A2UI 布局能力、bundle size。
7. **停止，等待人工验收。**
