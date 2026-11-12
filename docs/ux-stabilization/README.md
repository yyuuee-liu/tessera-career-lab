# UX Stabilization · 关键交互与桌面布局修复

> 状态：完成，等待人工体验验收。**未进入 R3a**。

## 1. 桌面布局

- 全站主内容统一 `max-width: 1280px`、水平居中：Home / Workspace / 四阶段 / A2UI Surface / My Profile。
- 顶栏内容使用同一 shell 边距；Agent 输入、阶段轨道、分析区沿同一左边界。
- 主要网格/卡片设置 `min-width: 0`，防止内部内容撑破；A2UI 区域溢出由自身滚动承接。

已在 1440 与 1920 宽度验证：

- 1440：主区 x=80，宽 1280；页面无横向滚动。
- 1920：主区 x=320，宽 1280；页面无横向滚动。
- My Profile 在 1920 同样 1280 居中。

截图：`evidence/screenshots/ux/01-home-1440.png`、`02-home-1920.png`、`03-explore-1440.png`、`10-workspace-1920.png`、`11-compare-1920.png`、`12-profile-1920.png`。

前后对比：

- 修复前 1440：`00-before-home-1440.png`、`00-before-explore-1440.png`、`00-before-compare-1440.png`（来自 R2 提交）。
- 修复后 1440：`01-home-1440.png`、`03-explore-1440.png`、`05-compare.png`。

## 2. Explore / Compare 流程

- Explore 每个职业提供三种独立操作：**收藏 / 加入比较 / 设为目标**；收藏和比较不再互相写入。
- 查看职业画像不再自动收藏。
- Explore 顶部有比较候选托盘：显示已选 2–4 个、移除、明确“开始比较”；不足 2 个时禁用，不自动跳转。
- Compare 的“添加职业”打开页面内搜索抽屉，不跳转 Explore。
- 每个比较 chip 支持原位移除与替换；替换保留当前比较维度、其余 Workspace 状态和当前阶段。
- 选择器支持搜索、分类、Esc/背景关闭、打开时锁定背景滚动。
- 比较集合已满时给出明确提示，不静默失败。

截图：`04-explore-batch-selection.png`、`05-compare.png`、`06-compare-add-picker.png`、`07-compare-after-add.png`、`08-compare-replaced.png`。

## 3. 交互一致性

- 阶段快捷跳转降为次级按钮；Explore 的主要动作是“开始比较”。
- 按钮层级：lime 主操作 → dark 关键确认 → quiet 次级 → text 辅助。
- 弹窗/抽屉关闭、空状态、错误状态、刷新恢复和滚动行为均有自动化验证。
- Toast 移到底部右侧，避免覆盖顶部主操作。

## 4. 交互式雷达图原型

- 组件：`apps/web/src/product/RadarPrototype.tsx`，位于 Compare 工具栏下方。
- 支持职业显示/隐藏、维度显示/隐藏、点击维度查看定义与来源。
- 顶部固定标注 `DEMO · 非事实`；说明“不参与 Live 分析，不生成职业评分”。
- 使用手工 Demo 数据，不由 LLM 生成；缺失数据不补 0。
- 真实同口径数据接入前，雷达只作为交互原型，不进入 Live 结论。
- Demo 维度：职责广度、技能可迁移、协作密度、自主空间、入行门槛、工作节奏。

截图：`09-radar.png`、`11-compare-1920.png`。

## 5. 验收测试

| 检查 | 结果 |
|---|---|
| `pnpm e2e:ux` | **50 assertions passed** |
| 1440 / 1920 主区宽度 | 1280，居中，无横向滚动 |
| Explore 批量 2–4 | 通过 |
| 开始比较显式跳转 | 通过 |
| Compare 原位添加/移除/替换 | 通过，维度保留 |
| 收藏 / 比较 / 目标独立性 | 通过 |
| Picker 不跳转、Esc 关闭 | 通过 |
| 雷达角色/维度/解释交互 | 通过 |
| Phase 0–R2 回归 | 通过 |

本轮 UX E2E 使用 Mock 与 Demo 雷达，不调用真实 Live；R2 Live 回归另行保留。

## 6. 已知限制

1. 雷达为 Demo 交互原型，尚未接入真实同口径指标。
2. Compare 的 A2UI 内容仍是基础角色卡；完整差异板属于 R3a。
3. 1280 shell 在 1440 下左右留白 80px，在 1920 下留白 320px；这是有意的桌面内容约束。
4. 收藏与目标职业仍共享部分 Workspace 统计展示，但存储与操作已分离。
