# Tessera Career Lab

> China Data Step 1–2 — 深圳工资价位 Source Registry、代理映射、真实 JD 导入。  
> 现有 A2UI/AnalysisResult/Workspace/UserUnderstanding 保留。  
> 状态：中国职业数据 Step 1–2 完成，等待验收；**偏好雷达与完整 R3a 未开始**。

Tessera 把职业探索做成一条可回溯的工作流：**Explore → Compare → Decide → Prepare**。  
四个阶段不是四个平级页面，而是同一个 Workspace 里的任务视图；用户可以跳步、回溯、修改，不会因为前一步没“完成”而被锁住。

- 主入口：自然语言任务输入。
- Agent / Intent Router：决定进入哪个阶段、预选哪些职业。
- App Shell：确定性 React，负责顶栏、阶段进度、任务行、工作台摘要。
- A2UI：负责职业档案、比较矩阵、偏好/决策分析、准备清单。
- Phase 0 的 A2UI v0.9 链路、同步桥、测试与 `/phase0` 证据页保留。
- Phase 2A：DeepSeek Provider、`/api/agent/task`、SurfaceDraft 校验/编译/一次修复、Mock/Live 切换与 last-good。
- Phase 2B-UX U1–U4：独立 UserProfile、5 步可跳过建档、首页首次/历史状态、Workspace 主 Agent 输入、意图预览、TaskConversation 与生成依据。
- R1：独立 UserUnderstanding（Confirmed / Hypothesis / Open / Rejected）、Clarify Gate、Why 依据面板、结论反馈与纠正再分析。
- R2：统一 AnalysisResult；短追问直接回答；复杂任务生成 A2UI；可视化/AI 解读零额外模型调用；阶段组件预算。
- China Data Step 1–2：深圳官方工资价位（代理参考）、国家职业分类、Source Registry、真实 JD 导入/抽取/确认/保存；职业特征雷达暂不启用。

## 快速启动

环境：Node 24.15.0、pnpm 11.28.5（已验证）。

```bash
pnpm install --frozen-lockfile

# 可选 Live：复制配置并在服务端填入 DEEPSEEK_API_KEY
cp .env.example .env

# 终端 A：Agent server
pnpm dev:server

# 终端 B：Vite
pnpm dev:web
```

默认 Mock；页面顶栏切换 Live。无 Key 时 Live 会显示明确配置错误，并保留上一版 Mock 界面。

- 产品：<http://127.0.0.1:5173>
- Phase 0 回归：<http://127.0.0.1:5173/phase0>
- v1.0 探针：<http://127.0.0.1:5173/probe-v1.html>

验证：

```bash
pnpm typecheck
pnpm test
pnpm build
pnpm e2e:phase0   # Phase 0 回归
pnpm e2e:phase1   # Phase 1 回归（43 assertions）
pnpm e2e:phase2a  # Phase 2A（21 assertions，真实 Live 分支）
pnpm e2e:phase2bux # U1–U4（47 assertions，含真实 Live）
pnpm e2e:phase2bux:recovery # 首页历史 + 刷新恢复（12 assertions）
pnpm e2e:r1 # R1 理解/澄清/反馈（37 assertions，含真实 Live）
pnpm e2e:r2 # R2 双模式/短回答/预算（17 assertions，含 3 次真实 Live）
pnpm e2e:ux # 版式/卡片/Compare 矩阵/禁用雷达（67 assertions）
pnpm e2e:jd # 中国来源 + JD 导入（20 assertions）
pnpm phase2a:live # 配置 Key 后执行真实 Live 冒烟
```

## 页面与交互

```text
/                                  Home：自然语言主入口 + 轻量建档 + 四阶段 Bento 模块
/profile                           My Profile：背景、目标、地点与默认偏好
/workspace?stage=explore           Career Workspace：主 Agent 输入 + 职业搜索 + A2UI 档案
/workspace?stage=compare           比较矩阵
/workspace?stage=decide            偏好 + 决策分析
/workspace?stage=prepare           目标职业 + 准备清单
```

- 没有四个一级导航链接；阶段进程条是唯一主要导航。
- 当前任务、已保留信息、下一步建议集中在一行 TaskLine。
- “工作台摘要”抽屉展示完整 Workspace；不常驻占用页面。
- A2UI Surface 只生成任务界面，业务状态始终在 Workspace State。

## 视觉

Neo-Minimal Bento Dashboard：

| Token | 值 |
|---|---|
| 青柠 | `#D6FA53` |
| 炭黑 | `#171A17` |
| 纯白 | `#FFFFFF` |
| 雾灰 | `#F2F3F0` |

大圆角、轻阴影、白卡片、青柠强调；不使用蓝紫渐变、深森林绿或传统后台风格。React Shell 与 A2UI 共享同一套 CSS token。

## 实际截图

![Home](evidence/screenshots/phase1/01-home.png)

![Explore](evidence/screenshots/phase1/02-explore.png)

![Compare](evidence/screenshots/phase1/03-compare.png)

![Decide](evidence/screenshots/phase1/04-decide.png)

![Prepare](evidence/screenshots/phase1/05-prepare.png)

![Workbench](evidence/screenshots/phase1/06-workbench.png)

更多：`evidence/screenshots/phase1/`（含 390px 移动端）。

Phase 2B-UX：

![UX 1440](evidence/screenshots/ux/03-explore-1440.png)

![UX 1920](evidence/screenshots/ux/10-workspace-1920.png)

![Career radar disabled](evidence/screenshots/ux/09-radar-disabled.png)

![China data source registry](evidence/screenshots/china/01-source-registry.png)

![JD import review](evidence/screenshots/china/02-jd-review.png)

![R2 dual mode](evidence/screenshots/r2/01-explore-visual.png)

![R2 narrative](evidence/screenshots/r2/02-explore-narrative.png)

![R1 understanding](evidence/screenshots/r1/07-understanding-corrected.png)

![Home first visit](evidence/screenshots/phase2bux/01-home-first-visit.png)

![Agent context](evidence/screenshots/phase2bux/08-task-context.png)

## 文档

- [China Data Step 1–2 方案与验收](docs/china-data/README.md)
- [UI Refinement 历史说明](docs/ux-stabilization/README.md)
- [R2 交付说明](docs/r2/README.md)
- [R1 交付说明](docs/r1/README.md)
- [Phase 2B-UX U1–U4 交付说明](docs/phase2bux/README.md)
- [Phase 2A 交付说明](docs/phase2a/README.md) · [DeepSeek API 核验](docs/phase2a/01-deepseek-api-verification.md)
- [Phase 1 交付说明](docs/phase1/README.md)
- [信息架构与用户旅程](docs/phase1/01-ia-and-journeys.md)
- [Workspace State、A2UI 与一致性](docs/phase1/02-state-and-a2ui.md)
- [视觉规范](docs/phase1/03-visual-system.md)
- [Phase 1 验收报告](docs/phase1/04-acceptance-report.md)
- [Phase 0 总结](docs/phase0/README.md) · [协议兼容性](docs/phase0/01-protocol-compatibility.md)
- [PRD v1.2](docs/PRD-v1.2_Alpha.md)

## 目录

```text
apps/
  server/       Express agent：intent / surface / action / session / DeepSeek provider
  web/          React + Vite + 官方 A2UI Renderer
    src/
      product/  Home、Workspace、StageRail、StageSurface、stages、drawer
      phase0/   Phase 0 回归页
      a2ui/     Catalog + EvidenceChip
packages/
  protocol/          A2UI 消息、Workspace v2、Intent、Action 合同
  workspace-state/   store、reducer、surface sync、stage、ActionQueue、测试
  user-profile/      UserProfile schema、完整性、持久化、建档问题
  career-data/       Mock 职业目录 / 画像 / 来源 / repository
docs/                Phase 0 / 1 / 2A / 2B-UX 设计与验收
evidence/            截图、日志、原始 A2UI JSON
scripts/             Phase 0 / 1 / 2A / 2B-UX E2E + Live smoke
```

## 范围声明

- 职业内容是显式标注的 **Mock 示例**，不是真实职业研究结论；没有薪资数字。
- 真实 DeepSeek Live 已完成调用；Key 只在本地 Git 忽略的 `.env`，不进入仓库/构建/日志。
- China Data Step 1–2 已完成：深圳 Source Registry/代理映射、真实 JD 导入与保存。
- JD 对照、深圳代理薪资图表、我的职业偏好雷达尚未开始；完整 R3a 未开始。
- 职业特征雷达暂不启用；无真实同口径指标时不展示 Demo。
- 深圳薪资为目标岗位的**代理职业参考**，不是目标岗位真实薪资。
- Intent Router 仍是确定性 Mock；Phase 2B 才做 Compare 动态布局深度。
- 没有账号、云同步、招聘爬虫、语音面试。
- 单轮模拟面试、真实来源、深度比较留到 Phase 2/3。
- 当前会话未提供可读取的 TaskLab 参考图文件；视觉按明确色板与 Bento 约束实现，详见 [视觉规范](docs/phase1/03-visual-system.md#7-参考图说明)。
