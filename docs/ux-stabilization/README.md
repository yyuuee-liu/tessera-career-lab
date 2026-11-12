# UI Refinement · 版式与雷达图交互

> 状态：完成，等待人工视觉验收。**未进入 R3a**。

## 1. 版式

- Workspace / Explore / Decide / Prepare 主阅读区：**1120px 居中**。
- Compare 局部扩展：**1200px**，左边与 1120 shell 对齐，右侧为矩阵留出空间。
- AI 解读连续文字列宽：**728px**（位于 720–800 范围）。
- 顶栏、Agent 输入、阶段导航与主内容左边界对齐。
- 隐藏顶栏低优先级数据集说明，避免 1120px 下换行。
- 1440 / 1920 实测：

| 宽度 | 主区 x | 主区宽度 | Compare 宽度 | 横向溢出 |
|---|---|---|---|---|
| 1440 | 160 | 1120 | 1200 | 无 |
| 1920 | 400 | 1120 | 1200 | 无 |

截图：`01-home-1440.png`、`02-home-1920.png`、`03-explore-1440.png`、`03b-explore-narrative-1440.png`、`05-compare.png`、`10-workspace-1920.png`、`11-compare-1920.png`、`12-profile-1920.png`。

前后对比：`00-before-*`（R2 提交）vs `01/03/05`（本轮）。

## 2. 雷达图

结构从上到下：职业图例 → Hover 读数 → 主雷达图 → 维度筛选 → 指标详情。所有控件不再堆在图表右侧。

交互：

- **Hover** 维度标签、轴线端点或数据节点：显示维度、各职业值、差异、数据状态与来源摘要；相关维度高亮，其他维度弱化。
- **Click** 维度标签/胶囊：固定选中，下方显示定义、Demo 来源、各职业值、差异和 Demo 规则解读。
- **Filter** 顶部职业图例控制显隐；维度胶囊右侧 `−/+` 控制是否绘制；图表即时更新，不调用 LLM。
- **Keyboard** 维度胶囊可 Tab 聚焦，聚焦显示 Tooltip，Enter 固定详情。
- **Mobile** 不依赖 Hover；点击维度/节点查看下方详情。

数据边界：

- 顶部固定 `DEMO · 非事实`；工具提示与详情均标注 Demo fixture。
- 缺失数据返回 null，不补 0；只绘制有 Demo 值的职业。
- 单职业过滤后差异显示“数据不足，无法比较”。
- **Live 模式不绘制任何 Demo 评分**，只显示“数据不足，暂不绘制雷达”；真实同口径数据接入前不生成分数。
- Demo 解读为手工规则摘要，不由 LLM 生成。

截图：

- 默认：`14-radar-default.png`
- Hover：`09a-radar-hover.png`
- 固定维度：`09b-radar-selected.png`
- 切换职业后：`15-radar-role-switched.png`
- 1920：`11-compare-1920.png`
- 390 移动端：`13-radar-mobile-390.png`

## 3. 验收

| 检查 | 结果 |
|---|---|
| `pnpm e2e:ux` | **72 assertions passed** |
| 1120 / Compare 1200 | 通过，无横向溢出 |
| 顶栏 / Agent / 阶段导航对齐 | 通过 |
| AI 解读列宽 | 728px |
| 雷达 Hover / Click / Filter | 通过 |
| 键盘聚焦提示 | 通过 |
| 切换职业 + 数据不足 | 通过 |
| 390px 移动端 | 通过，无横向溢出 |
| Phase 0–R2 回归 | 通过 |

本轮 UX E2E 使用 Mock，不调用 Live；Live 雷达不展示 Demo 分数。

## 4. 已知限制

1. 雷达数据仍是手工 Demo fixture，真实同口径数据未接入。
2. Compare 的 A2UI 矩阵仍是基础角色卡；完整差异板属于 R3a。
3. Compare 1200 为局部扩展，右侧比 1120 主区更宽，这是有意的数据视图留白。
