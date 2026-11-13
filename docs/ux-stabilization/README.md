# UI Refinement · 响应式 Shell / 卡片状态 / Compare 可视化 / 雷达

> 状态：完成，等待人工体验验收。**未进入完整 R3a**。

## 1. 统一响应式 Shell

- 最大容器：**1320px**
- 外边距：`clamp(20px, 5vw, 72px)`
- 1440：容器 1296px，左右 72px
- 1920：容器 1320px，左右 300px
- 390：容器 350px，左右 20px
- Topbar、Agent、Stage Rail、Compare、矩阵、雷达、A2UI、底部操作共用同一 shell。
- 不再维护 Compare 独立宽度。
- AI 解读列宽限制 760px。

截图：`01-home-1440.png`、`02-home-1920.png`、`03-explore-1440.png`、`05-compare.png`、`10-workspace-1920.png`、`11-compare-1920.png`、`12-profile-1920.png`。

## 2. 职业卡片状态

单层卡片容器，避免嵌套高亮：

- 默认：白底、浅灰边框。
- Hover：深一级边框 + 轻背景。
- 查看：左侧 3px 墨色内标记，不整卡填充。
- 已比较：唯一允许整卡浅青柠背景 + 深色边框。
- 已收藏：星标图标，不整卡高亮。
- 已设为目标：目标旗标，不整卡高亮。
- 组合：比较背景保持，收藏/目标以两个独立图标并列。
- 比较集合已满：按钮禁用，显示“比较已满”，title 说明需先移除。

截图：`card-01-default.png`、`card-02-hover.png`、`card-03-favorite.png`、`card-04-compare.png`、`card-05-target.png`、`card-06-combined.png`。

## 3. Compare 确定性可视化

### 共性与差异板

- 共同领域、同名项、证据状态。
- 按 Mock 档案字符串精确匹配，不做语义推断。
- 明确区分：
  - 有完全同名项（仅 Mock/未核实）
  - 无完全同名项（不表示两个职业没有共同能力）
  - 资料缺失，无法比较
- 每个职业独有技能/职责/交付物/成长路径/协作对象。
- 关键差异按条目计数派生。
- 资料缺口标签。

### 多维矩阵

维度：工作职责、技能要求、典型交付物、发展路径、薪资收入、稳定性与就业风险、工作强度与工作方式、入行门槛、创作空间与决策权、工作地点与机会。

- Mock 档案 / 派生 / 数据不足 / 待核实分列标注。
- 薪资没有同口径观察：显示“数据不足”，不绘制区间、不补金额。
- 稳定性、强度、门槛、创作空间、地点机会均显示“待核实”。
- 缺失档案显示“无档案”。

### 证据覆盖

每个职业显示来源数量、reviewStatus、dataStatus、来源摘要、缺失项。当前全部为 Mock/未核实，不把同名项称为“经证据支持”。

组件 schema：`apps/web/src/product/compare-visual-model.ts`  
组件：`CommonDiffBoard`、`ComparisonMatrix`、`EvidenceCoverage`，未来可供 Agent 按任务组合选择。

截图：`05a-compare-common-diff.png`、`05b-compare-matrix.png`；改造前：`00-before-compare-board.png`。

## 4. 雷达图

- 顶部职业图例，中央图表，下方维度筛选和详情。
- Hover 使用跟随维度的浮动 Tooltip：定义、各职业值、差异、来源、Demo 状态、缺失提示。
- 宽桌面 Tooltip 放在图表右侧空白区，不遮挡雷达；1250px 以下隐藏浮动 Tooltip，使用点击详情。
- Hover 高亮当前维度/节点，其他维度弱化。
- Click 固定维度，详情展示证据、差异和 Demo 规则解读。
- 职业显隐、维度 `−/+` 筛选即时更新，不调用 LLM。
- 少于 2 个有效职业或 3 个维度时切换为“数据不足”状态表，不绘制。
- Live 模式不展示任何 Demo 评分。
- Demo 数据持续标注；缺失不补 0。

截图：`14-radar-default.png`、`09a-radar-hover.png`、`09b-radar-selected.png`、`15-radar-role-switched.png`、`13-radar-mobile-390.png`。

## 5. 验收

| 检查 | 结果 |
|---|---|
| `pnpm e2e:ux` | **83 assertions passed** |
| 1320 shell / gutter | 通过 |
| 1440 / 1920 / 390 | 无横向溢出 |
| 卡片六种状态 | 通过 |
| 共性/差异精确匹配 | 通过 |
| 多维矩阵数据状态 | 通过 |
| 薪资不伪造 / 缺失不补 0 | 通过 |
| 雷达 Hover / Click / Filter | 通过 |
| 单职业切换状态表 | 通过 |
| `pnpm test` | 51 passed |
| R1 / R2 / U1–U4 / Phase 0/1 / recovery | 通过 |

## 6. 已知问题

1. Compare 的 A2UI 生成分析仍保留完整角色卡；确定性板只做摘要，不重复完整描述。两者语义已分开，但页面仍较长。
2. Radar Demo 数据仍为手工 fixture；真实同口径指标未接入。
3. 薪资区间图、技能条形图、Prepare 时间线未接入真实数据，本轮不生成空图表。
4. 完整 Decide/Prepare 可视化与 A2UI 组件编排留到 R3a。
