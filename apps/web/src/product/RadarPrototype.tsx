import { useEffect, useState } from 'react';
import { getRole } from '@tessera/career-data';
import { useWorkspace } from './workspace-context';

const DIMENSIONS = [
  { id: 'breadth', label: '职责广度', definition: '岗位职责覆盖的任务类型数量。', source: 'Demo fixture v1 · 非真实职业评分' },
  { id: 'transfer', label: '技能可迁移', definition: '通用技能在相邻岗位之间迁移的便利程度。', source: 'Demo fixture v1 · 非真实职业评分' },
  { id: 'collaboration', label: '协作密度', definition: '日常需要跨角色协作的程度。', source: 'Demo fixture v1 · 非真实职业评分' },
  { id: 'autonomy', label: '自主空间', definition: '在工作中自主决定方法与方案的空间。', source: 'Demo fixture v1 · 非真实职业评分' },
  { id: 'entry', label: '入行门槛', definition: '典型入门所需的技能与作品门槛。', source: 'Demo fixture v1 · 非真实职业评分' },
  { id: 'pace', label: '工作节奏', definition: '交付节奏与上下文切换频率的示意。', source: 'Demo fixture v1 · 非真实职业评分' },
] as const;

type DimensionId = (typeof DIMENSIONS)[number]['id'];
type Values = Record<DimensionId, number>;

const DEMO_VALUES: Record<string, Values> = {
  'technical-artist': { breadth: 4, transfer: 4, collaboration: 5, autonomy: 4, entry: 4, pace: 3 },
  'game-designer': { breadth: 4, transfer: 3, collaboration: 4, autonomy: 3, entry: 3, pace: 4 },
  'ai-product-manager': { breadth: 5, transfer: 4, collaboration: 5, autonomy: 4, entry: 4, pace: 4 },
  'ux-designer': { breadth: 3, transfer: 4, collaboration: 5, autonomy: 4, entry: 3, pace: 3 },
  'user-researcher': { breadth: 3, transfer: 4, collaboration: 5, autonomy: 3, entry: 3, pace: 3 },
  'growth-product-manager': { breadth: 4, transfer: 4, collaboration: 5, autonomy: 3, entry: 4, pace: 5 },
};

const COLORS = ['#171A17', '#A7C31F', '#C8A96A', '#6E7D8D'];
const CENTER = { x: 360, y: 198 };
const RADIUS = 138;

interface HoverState {
  dimensionId: DimensionId;
  roleId?: string;
  anchorX: number;
  anchorY: number;
}

function valuesFor(roleId: string): Values | null {
  return DEMO_VALUES[roleId] ?? null;
}

function point(index: number, value: number, count: number) {
  const angle = -Math.PI / 2 + (index / count) * Math.PI * 2;
  const distance = (Math.max(0, Math.min(5, value)) / 5) * RADIUS;
  return { x: CENTER.x + Math.cos(angle) * distance, y: CENTER.y + Math.sin(angle) * distance };
}

function polygon(values: Values, dimensions: readonly (typeof DIMENSIONS)[number][]) {
  return dimensions
    .map((dimension, index) => {
      const p = point(index, values[dimension.id], dimensions.length);
      return `${p.x},${p.y}`;
    })
    .join(' ');
}

function roleName(roleId: string) {
  return getRole(roleId)?.displayName ?? roleId;
}

function difference(values: Array<number | null>): string {
  const known = values.filter((value): value is number => value !== null);
  if (known.length < 2) return '数据不足，无法比较';
  const diff = Math.max(...known) - Math.min(...known);
  return `${diff.toFixed(0)} / 5（最高 ${Math.max(...known)}，最低 ${Math.min(...known)}）`;
}

function demoInterpretation(dimension: (typeof DIMENSIONS)[number], activeRoles: string[]): string {
  const known = activeRoles
    .map((roleId) => ({ roleId, value: valuesFor(roleId)?.[dimension.id] ?? null }))
    .filter((entry): entry is { roleId: string; value: number } => entry.value !== null);
  if (known.length < 2) return 'Demo 规则解读：当前职业数据不足，无法形成差异解读。';
  const sorted = [...known].sort((a, b) => b.value - a.value);
  const spread = sorted[0].value - sorted[sorted.length - 1].value;
  return `Demo 规则解读：${roleName(sorted[0].roleId)} 在该维度最高（${sorted[0].value}/5），与最低项相差 ${spread} 分。这仅是演示数据上的规则摘要，不代表真实职业结论。`;
}

export function RadarPrototype({
  enabled = false,
  onOpenSources,
  onOpenImport,
}: {
  enabled?: boolean;
  onOpenSources?: () => void;
  onOpenImport?: () => void;
} = {}) {
  const { workspace, mode } = useWorkspace();
  const roleIds = (workspace?.comparisonRoleIds ?? []).slice(0, 4);
  const [visibleRoles, setVisibleRoles] = useState<string[]>(roleIds);
  const [visibleDimensions, setVisibleDimensions] = useState<DimensionId[]>(DIMENSIONS.map((item) => item.id));
  const [selectedDimension, setSelectedDimension] = useState<DimensionId>('breadth');
  const [hover, setHover] = useState<HoverState | null>(null);

  useEffect(() => {
    setVisibleRoles((current) => {
      const next = current.filter((roleId) => roleIds.includes(roleId));
      for (const roleId of roleIds) if (!next.includes(roleId)) next.push(roleId);
      return next;
    });
    setSelectedDimension((current) => (DIMENSIONS.some((item) => item.id === current) ? current : 'breadth'));
  }, [roleIds.join(',')]);

  const activeRoles = roleIds.filter((roleId) => visibleRoles.includes(roleId));
  const activeDimensions = DIMENSIONS.filter((dimension) => visibleDimensions.includes(dimension.id));
  const series = activeRoles
    .map((roleId) => ({ roleId, values: valuesFor(roleId) }))
    .filter((entry): entry is { roleId: string; values: Values } => entry.values !== null);
  const selected = DIMENSIONS.find((dimension) => dimension.id === selectedDimension)!;
  const selectedValues = activeRoles.map((roleId) => ({ roleId, value: valuesFor(roleId)?.[selected.id] ?? null }));
  const canRadar = series.length >= 2 && activeDimensions.length >= 3;

  if (!enabled) {
    return (
      <section className="tl-card tl-radar-card tl-radar-disabled" data-testid="radar-disabled">
        <div className="tl-radar-head">
          <div>
            <p className="tl-kicker">Radar · 未启用</p>
            <h2>职业特征雷达</h2>
            <p>真实、同口径的职业特征指标尚未接入。按数据边界，本阶段不展示 Demo 分数，也不绘制雷达。</p>
          </div>
          <span className="tl-demo-badge">NO REAL METRICS</span>
        </div>
        <div className="tl-radar-live-empty">
          <strong>职业特征雷达暂未启用</strong>
          <p>职业比较继续使用 JD 对照、技能矩阵和深圳代理薪资参考。个人偏好雷达将在数据层完成后单独实现，不能替代职业特征雷达。</p>
          <div className="tl-radar-actions">
            {onOpenSources ? <button type="button" className="tl-button tl-button--quiet" onClick={onOpenSources}>查看数据来源</button> : null}
            {onOpenImport ? <button type="button" className="tl-button tl-button--dark" onClick={onOpenImport}>导入 JD</button> : null}
          </div>
        </div>
      </section>
    );
  }

  if (mode === 'live') {
    return (
      <section className="tl-card tl-radar-card" data-testid="radar-prototype">
        <div className="tl-radar-head">
          <div>
            <p className="tl-kicker">Radar · 数据边界</p>
            <h2>指标雷达图</h2>
          </div>
          <span className="tl-demo-badge">LIVE · 数据不足</span>
        </div>
        <div className="tl-radar-live-empty">
          <strong>数据不足，暂不绘制雷达</strong>
          <p>当前为 Live 模式。真实、可靠且同口径的职业指标尚未接入，因此不展示任何 Demo 评分，也不补 0 或生成推断分数。</p>
          <p>可以切换到 Mock 模式查看交互原型；Demo 分数不会参与 Live 分析。</p>
        </div>
      </section>
    );
  }

  if (roleIds.length < 2) {
    return (
      <section className="tl-card tl-radar-card" data-testid="radar-prototype">
        <div className="tl-radar-head">
          <div>
            <p className="tl-kicker">Radar · 交互原型</p>
            <h2>指标雷达图</h2>
          </div>
          <span className="tl-demo-badge">DEMO</span>
        </div>
        <p className="tl-empty-note">至少选择 2 个比较职业后，才能查看雷达原型。</p>
      </section>
    );
  }

  function toggleRole(roleId: string) {
    if (!valuesFor(roleId)) return;
    setVisibleRoles((current) => {
      if (current.includes(roleId)) {
        if (current.length === 1) return current;
        return current.filter((id) => id !== roleId);
      }
      return [...current, roleId];
    });
    setHover(null);
  }

  function toggleDimension(dimension: DimensionId) {
    setVisibleDimensions((current) => {
      if (current.includes(dimension)) {
        if (current.length <= 3) return current;
        const next = current.filter((id) => id !== dimension);
        if (dimension === selectedDimension) setSelectedDimension(next[0] ?? 'breadth');
        return next;
      }
      return [...current, dimension];
    });
    setHover(null);
  }

  function selectDimension(dimension: DimensionId) {
    if (!visibleDimensions.includes(dimension)) {
      setVisibleDimensions((current) => [...current, dimension]);
    }
    setSelectedDimension(dimension);
  }

  function showTooltip(dimensionId: DimensionId, roleId?: string, anchorX = 360, anchorY = 46) {
    setHover({ dimensionId, roleId, anchorX, anchorY });
  }

  function tooltipStyle(): React.CSSProperties {
    const y = Math.min(48, Math.max(6, (hover?.anchorY ?? 46) / 396 * 100));
    // Keep the tooltip in the empty gutter to the right of the chart on wide
    // desktops. It never covers the polygon or its labels.
    return { left: 'calc(100% + 14px)', top: `${y}%` };
  }

  const hovered = hover ? DIMENSIONS.find((dimension) => dimension.id === hover.dimensionId) : null;
  const hoverValues = hovered
    ? activeRoles.map((roleId) => ({ roleId, value: valuesFor(roleId)?.[hovered.id] ?? null }))
    : [];

  return (
    <section className="tl-card tl-radar-card" data-testid="radar-prototype">
      <div className="tl-radar-head">
        <div>
          <p className="tl-kicker">Radar · 交互原型</p>
          <h2>指标雷达图</h2>
          <p>Demo 数据，仅用于验证 Hover / Click / Filter；真实同口径数据接入前不参与 Live 分析，不生成职业评分。</p>
        </div>
        <span className="tl-demo-badge">DEMO · 非事实</span>
      </div>

      <div className="tl-radar-role-bar" aria-label="雷达图职业图例">
        {roleIds.map((roleId) => {
          const hasData = Boolean(valuesFor(roleId));
          const index = roleIds.indexOf(roleId);
          return (
            <button
              key={roleId}
              type="button"
              className={`tl-radar-role ${visibleRoles.includes(roleId) ? 'is-on' : ''} ${hasData ? '' : 'is-missing'}`}
              onClick={() => toggleRole(roleId)}
              aria-pressed={visibleRoles.includes(roleId)}
              disabled={!hasData || (visibleRoles.length === 1 && visibleRoles.includes(roleId))}
              title={!hasData ? 'Demo 数据不足' : visibleRoles.length === 1 && visibleRoles.includes(roleId) ? '至少保留一个职业图例' : '显示/隐藏该职业'}
            >
              <span style={{ background: COLORS[index % COLORS.length] }} />
              {roleName(roleId)}
              {!hasData ? <em>数据不足</em> : null}
            </button>
          );
        })}
        <span className="tl-radar-legend-note">点击图例过滤职业；不会重新请求 Agent</span>
      </div>

      <div className="tl-radar-chart-shell">
        <p className="tl-radar-hint">悬停维度标签、轴线端点或数据节点查看提示；点击维度固定详情。移动端点击即可。</p>

        {canRadar ? (
          <>
            <svg className="tl-radar-chart" viewBox="0 0 720 396" role="img" aria-label="Demo 职业指标雷达图">
              {[1, 2, 3, 4, 5].map((level) => (
                <polygon
                  key={level}
                  points={activeDimensions.map((_, index) => {
                    const p = point(index, level, activeDimensions.length);
                    return `${p.x},${p.y}`;
                  }).join(' ')}
                  className="tl-radar-grid"
                />
              ))}
              {activeDimensions.map((dimension, index) => {
                const p = point(index, 5, activeDimensions.length);
                return (
                  <line
                    key={dimension.id}
                    x1={CENTER.x}
                    y1={CENTER.y}
                    x2={p.x}
                    y2={p.y}
                    className={`tl-radar-axis ${hovered && hovered.id !== dimension.id ? 'is-dimmed' : ''}`}
                  />
                );
              })}
              {series.map((entry) => {
                const colorIndex = roleIds.indexOf(entry.roleId);
                const dimmed = hover?.roleId ? hover.roleId !== entry.roleId : false;
                return (
                  <polygon
                    key={entry.roleId}
                    points={polygon(entry.values, activeDimensions)}
                    fill={COLORS[colorIndex % COLORS.length]}
                    fillOpacity={0.09}
                    stroke={COLORS[colorIndex % COLORS.length]}
                    strokeWidth={1.8}
                    className={`tl-radar-series ${dimmed ? 'is-dimmed' : ''}`}
                  >
                    <title>{roleName(entry.roleId)}</title>
                  </polygon>
                );
              })}
              {series.flatMap((entry) => {
                const colorIndex = roleIds.indexOf(entry.roleId);
                return activeDimensions.map((dimension, index) => {
                  const p = point(index, entry.values[dimension.id], activeDimensions.length);
                  const dimmed = hover?.roleId ? hover.roleId !== entry.roleId : hover?.dimensionId ? hover.dimensionId !== dimension.id : false;
                  return (
                    <circle
                      key={`${entry.roleId}-${dimension.id}`}
                      cx={p.x}
                      cy={p.y}
                      r={3.6}
                      fill={COLORS[colorIndex % COLORS.length]}
                      className={`tl-radar-node ${dimmed ? 'is-dimmed' : ''}`}
                      tabIndex={0}
                      role="button"
                      aria-label={`${roleName(entry.roleId)} ${dimension.label} ${entry.values[dimension.id]} / 5`}
                      onMouseEnter={() => showTooltip(dimension.id, entry.roleId, p.x, p.y)}
                      onMouseLeave={() => setHover(null)}
                      onFocus={() => {
                        setSelectedDimension(dimension.id);
                        showTooltip(dimension.id, entry.roleId, p.x, p.y);
                      }}
                      onBlur={() => setHover(null)}
                      onClick={() => selectDimension(dimension.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          selectDimension(dimension.id);
                        }
                      }}
                    />
                  );
                });
              })}
              {activeDimensions.map((dimension, index) => {
                const p = point(index, 6.15, activeDimensions.length);
                const dimmed = hover?.dimensionId ? hover.dimensionId !== dimension.id : false;
                return (
                  <g
                    key={dimension.id}
                    tabIndex={0}
                    role="button"
                    aria-label={`查看 ${dimension.label} 指标`}
                    className={`tl-radar-label-group ${dimmed ? 'is-dimmed' : ''} ${hovered?.id === dimension.id ? 'is-active' : ''}`}
                    onMouseEnter={() => showTooltip(dimension.id, undefined, p.x, p.y)}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => {
                      setSelectedDimension(dimension.id);
                      showTooltip(dimension.id, undefined, p.x, p.y);
                    }}
                    onBlur={() => setHover(null)}
                    onClick={() => selectDimension(dimension.id)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        selectDimension(dimension.id);
                      }
                    }}
                  >
                    <text
                      x={p.x}
                      y={p.y}
                      textAnchor={p.x < CENTER.x - 8 ? 'end' : p.x > CENTER.x + 8 ? 'start' : 'middle'}
                      className="tl-radar-label"
                    >
                      {dimension.label}
                    </text>
                  </g>
                );
              })}
            </svg>

            {hover && hovered ? (
              <div className="tl-radar-tooltip" role="tooltip" style={tooltipStyle()}>
                <div className="tl-radar-tooltip-head">
                  <strong>{hovered.label}</strong>
                  <span className="tl-demo-badge">DEMO</span>
                </div>
                <p>{hovered.definition}</p>
                <div className="tl-radar-tooltip-values">
                  {hoverValues.map((entry) => (
                    <span key={entry.roleId} className={entry.roleId === hover.roleId ? 'is-highlighted' : ''}>
                      {roleName(entry.roleId)} <strong>{entry.value === null ? '数据不足' : `${entry.value}/5`}</strong>
                    </span>
                  ))}
                </div>
                <div className="tl-radar-tooltip-meta">
                  <span>差异 {difference(hoverValues.map((entry) => entry.value))}</span>
                  <span>Demo fixture v1 · 非真实职业评分</span>
                  {hoverValues.some((entry) => entry.value === null) ? <span>缺失数据未补 0</span> : null}
                </div>
              </div>
            ) : null}
          </>
        ) : (
          <div className="tl-radar-status-panel" data-testid="radar-status-table">
            <div className="tl-insight-section-head">
              <h3>数据不足，改为状态表</h3>
              <span className="tl-data-status tl-data-status--insufficient">不绘制雷达</span>
            </div>
            <p>当前有效职业少于 2 个或有效维度少于 3 个。缺失值不会被当作 0，也不会生成替代评分。</p>
            <div className="tl-matrix-scroll">
              <table className="tl-radar-status-table">
                <thead>
                  <tr>
                    <th>维度</th>
                    {activeRoles.map((roleId) => <th key={roleId}>{roleName(roleId)}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {activeDimensions.map((dimension) => (
                    <tr key={dimension.id}>
                      <th>{dimension.label}</th>
                      {activeRoles.map((roleId) => {
                        const value = valuesFor(roleId)?.[dimension.id] ?? null;
                        return (
                          <td key={roleId}>
                            <span className={value === null ? 'tl-data-status tl-data-status--insufficient' : 'tl-data-status tl-data-status--derived'}>
                              {value === null ? '数据不足' : `Demo ${value}/5`}
                            </span>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <div
        className="tl-radar-filterbar"
        onFocusCapture={(event) => {
          const dimensionId = (event.target as HTMLElement).getAttribute('data-dimension') as DimensionId | null;
          if (dimensionId && DIMENSIONS.some((dimension) => dimension.id === dimensionId)) {
            setSelectedDimension(dimensionId);
            showTooltip(dimensionId);
          }
        }}
      >
        <div>
          <p className="tl-kicker">显示维度 · 点击标签查看，−/+ 筛选</p>
          <div className="tl-radar-dimensions">
            {DIMENSIONS.map((dimension) => (
              <span
                key={dimension.id}
                className={`tl-radar-dimension-item ${selectedDimension === dimension.id ? 'is-selected' : ''}`}
              >
                <button
                  type="button"
                  data-dimension={dimension.id}
                  className={`tl-radar-dimension ${visibleDimensions.includes(dimension.id) ? 'is-on' : ''} ${selectedDimension === dimension.id ? 'is-selected' : ''}`}
                  onClick={() => selectDimension(dimension.id)}
                  onMouseEnter={() => showTooltip(dimension.id)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => {
                    setSelectedDimension(dimension.id);
                    showTooltip(dimension.id);
                  }}
                  onBlur={() => setHover(null)}
                  aria-pressed={visibleDimensions.includes(dimension.id)}
                >
                  {dimension.label}
                </button>
                <button
                  type="button"
                  className="tl-radar-dimension-toggle"
                  onClick={() => toggleDimension(dimension.id)}
                  aria-label={`${visibleDimensions.includes(dimension.id) ? '隐藏' : '显示'} ${dimension.label}`}
                  title={visibleDimensions.includes(dimension.id) ? '从雷达中隐藏该维度' : '在雷达中显示该维度'}
                >
                  {visibleDimensions.includes(dimension.id) ? '−' : '+'}
                </button>
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="tl-radar-detail" data-testid="radar-detail">
        <div className="tl-radar-detail-main">
          <p className="tl-kicker">指标详情 · 已固定</p>
          <h3>{selected.label}</h3>
          <p>{selected.definition}</p>
          <div className="tl-radar-meta-line">
            <span className="tl-demo-badge">DEMO 数据</span>
            <span>{selected.source}</span>
            <span>数据状态：Demo，非真实职业数据</span>
          </div>
          <p className="tl-radar-interpretation">{demoInterpretation(selected, activeRoles)}</p>
        </div>
        <div className="tl-radar-values">
          {selectedValues.map((entry) => (
            <div key={entry.roleId}>
              <span>{roleName(entry.roleId)}</span>
              <strong>{entry.value === null ? '数据不足' : `${entry.value}/5`}</strong>
            </div>
          ))}
          <div className="tl-radar-diff">
            <span>职业差异</span>
            <strong>{difference(selectedValues.map((entry) => entry.value))}</strong>
          </div>
        </div>
      </div>
    </section>
  );
}
