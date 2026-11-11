# Tessera Career Lab

> Phase 2A — DeepSeek Live Agent 基础（Mock 默认）。  
> Phase 1 的单一 Career Workspace + 四阶段工作流保留。  
> 状态：Phase 2A 实现完成；**真实 Live 未验证（本机无 API Key）**；未进入 Phase 2B。

Tessera 把职业探索做成一条可回溯的工作流：**Explore → Compare → Decide → Prepare**。  
四个阶段不是四个平级页面，而是同一个 Workspace 里的任务视图；用户可以跳步、回溯、修改，不会因为前一步没“完成”而被锁住。

- 主入口：自然语言任务输入。
- Agent / Intent Router：决定进入哪个阶段、预选哪些职业。
- App Shell：确定性 React，负责顶栏、阶段进度、任务行、工作台摘要。
- A2UI：负责职业档案、比较矩阵、偏好/决策分析、准备清单。
- Phase 0 的 A2UI v0.9 链路、同步桥、测试与 `/phase0` 证据页保留。
- Phase 2A：DeepSeek Provider、`/api/agent/task`、SurfaceDraft 校验/编译/一次修复、Mock/Live 切换与 last-good。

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
pnpm e2e:phase2a  # Phase 2A（20 assertions，无 Key 分支）
pnpm phase2a:live # 配置 Key 后执行真实 Live 冒烟
```

## 页面与交互

```text
/                                  Home：定位 + 自然语言输入 + 四阶段 Bento 模块
/workspace?stage=explore           Career Workspace：职业搜索 + A2UI 档案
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

Phase 2A Live 状态与 last-good：

![Live not configured](evidence/screenshots/phase2a/03-live-not-configured.png)

## 文档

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
  career-data/       Mock 职业目录 / 画像 / 来源 / repository
docs/                Phase 0 / 1 / 2A 设计与验收
evidence/            截图、日志、原始 A2UI JSON
scripts/             Phase 0 / 1 / 2A E2E + Live smoke
```

## 范围声明

- 职业内容是显式标注的 **Mock 示例**，不是真实职业研究结论；没有薪资数字。
- **本机没有 `DEEPSEEK_API_KEY`，真实 Live 尚未验证**；只完成了 Stub/错误分支测试。
- Intent Router 仍是确定性 Mock；Phase 2B 才做 Compare 动态布局深度。
- 没有账号、云同步、招聘爬虫、语音面试。
- 单轮模拟面试、真实来源、深度比较留到 Phase 2/3。
- 当前会话未提供可读取的 TaskLab 参考图文件；视觉按明确色板与 Bento 约束实现，详见 [视觉规范](docs/phase1/03-visual-system.md#7-参考图说明)。
