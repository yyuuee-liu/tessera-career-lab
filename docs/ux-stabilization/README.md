# UI Refinement · 响应式 Shell / 卡片状态 / Compare 可视化

> 历史记录：本轮之后进入中国数据阶段；Compare 中的 Demo 雷达已停用。当前状态见 [China Data Step 1–2](../china-data/README.md)。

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

## 4. 雷达图（当前阶段停用）

中国数据阶段确认：没有真实、同口径职业指标时，不启用职业特征雷达。现有 `RadarPrototype` 保留为组件资产，但 Compare 只显示“职业特征雷达暂未启用”和来源/JD 入口。

截图：`09-radar-disabled.png`（如已生成）。

## 5. 验收

| 检查 | 结果 |
|---|---|
| `pnpm e2e:ux` | **67 assertions passed**（雷达禁用后的当前状态） |
| 1320 shell / gutter | 通过 |
| 1440 / 1920 / 390 | 无横向溢出 |
| 卡片六种状态 | 通过 |
| 共性/差异精确匹配 | 通过 |
| 多维矩阵数据状态 | 通过 |
| 薪资不伪造 / 缺失不补 0 | 通过 |
| 雷达禁用边界 | 通过 |
| 来源/JD 入口 | 通过 |
| `pnpm test` | 51 passed |
| R1 / R2 / U1–U4 / Phase 0/1 / recovery | 通过 |

## 6. 已知问题

1. Compare 的 A2UI 生成分析仍保留完整角色卡；确定性板只做摘要，语义已分开但页面仍较长。
2. 职业特征雷达已停用；偏好雷达尚未实现。
3. 深圳薪资为代理参考，目标岗位精确映射仍待 Step 3/人工核对。
4. 完整 Decide/Prepare 可视化与 A2UI 组件编排留到 R3a。
