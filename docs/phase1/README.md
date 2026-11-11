# Phase 1 · Career Workspace 交付说明

> 状态：实现完成，等待人工验收。未进入 Phase 2。  
> 基线：[Phase 0 总结](../phase0/README.md) · [PRD v1.2](../PRD-v1.2_Alpha.md)

## 交付内容

- 单一 `Career Workspace`：`/workspace?stage=explore|compare|decide|prepare`。
- 首页自然语言任务入口；确定性 Mock Intent Router 决定阶段与预选职业。
- 四阶段 A2UI surface：职业档案、比较矩阵、偏好/分析、准备清单。
- Workspace State v2：职业、比较、偏好、决策依据、准备进度、阶段元数据；刷新恢复。
- ActionQueue + actionId 去重 + surfaceEpoch 门控。
- Neo-Minimal Bento 视觉系统（青柠 `#D6FA53` / 炭黑 `#171A17` / 白 / 雾灰 `#F2F3F0`）。
- Phase 0 `/phase0` 回归页、测试与探针保留。

## 文档

- [信息架构与用户旅程](01-ia-and-journeys.md)
- [Workspace State、A2UI 与一致性](02-state-and-a2ui.md)
- [视觉规范与响应式](03-visual-system.md)
- [验收报告与测试结果](04-acceptance-report.md)

## 快速启动

```bash
pnpm install --frozen-lockfile
pnpm dev:server   # terminal A
pnpm dev:web      # terminal B

pnpm typecheck
pnpm test
pnpm build
pnpm e2e:phase0
pnpm e2e:phase1
```

打开 <http://127.0.0.1:5173>；Phase 0 证据页为 <http://127.0.0.1:5173/phase0>。

## 截图

![Home](../../evidence/screenshots/phase1/01-home.png)

![Workspace Compare](../../evidence/screenshots/phase1/03-compare.png)

![Workspace Decide](../../evidence/screenshots/phase1/04-decide.png)

## 范围声明

所有职业内容为 Phase 1 Mock 示例，不代表真实职业研究结论；不含薪资数字。Phase 2 才接入真实来源、LLM 与更深比较。
