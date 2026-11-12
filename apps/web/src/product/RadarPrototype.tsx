import { useEffect, useMemo, useState } from 'react';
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

export function RadarPrototype() {
  const { workspace, mode } = useWorkspace();
  const roleIds = (workspace?.comparisonRoleIds ?? []).slice(0, 4);
  const [visibleRoles, setVisibleRoles] = useState<string[]>(roleIds);
  const [visibleDimensions, setVisibleDimensions] = useState<DimensionId[]>(DIMENSIONS.map((item) => item.id));
  const [selectedDimension, setSelectedDimension] = useState<DimensionId>('breadth');
  const [hover, setHover] = useState<{ dimensionId: DimensionId; roleId?: string } | null>(null);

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
  const hovered = hover ? DIMENSIONS.find((dimension) => dimension.id === hover.dimensionId) : null;
  const inspected = hovered ?? selected;
  const hoverValues = activeRoles.map((roleId) => ({
    roleId,
    value: valuesFor(roleId)?.[inspected.id] ?? null,
  }));
  const hoverDifference = difference(hoverValues.map((entry) => entry.value));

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
          <p>
            当前为 Live 模式。真实、可靠且同口径的职业指标尚未接入，因此不展示任何 Demo 评分，也不补 0 或生成推断分数。
          </p>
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
  }

  function selectDimension(dimension: DimensionId) {
    if (!visibleDimensions.includes(dimension)) {
      setVisibleDimensions((current) => [...current, dimension]);
    }
    setSelectedDimension(dimension);
  }

  function hoverPoint(dimensionId: DimensionId, roleId?: string) {
    setHover({ dimensionId, roleId });
  }

  const selectedValues = activeRoles.map((roleId) => ({ roleId, value: valuesFor(roleId)?.[selected.id] ?? null }));

  return (
    <section className="tl-card tl-radar-card" data-testid="radar-prototype">
      <div className="tl-radar-head">
        <div>
          <p className="tl-kicker">Radar · 交互原型</p>
          <h2>指标雷达图</h2>
          <p>
            Demo 数据，仅用于验证 Hover / Click / Filter 交互；真实数据接入前不参与 Live 分析，不生成职业评分。
          </p>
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
              disabled={!hasData}
              title={hasData ? '显示/隐藏该职业' : 'Demo 数据不足'}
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
        <div className="tl-radar-hoverbar" role="tooltip" aria-live="polite">
          <>
            <strong>{inspected.label}</strong>
            <span>差异 {hoverDifference}</span>
            <span className="tl-radar-tooltip-values">
              {hoverValues.map((entry) => `${roleName(entry.roleId)} ${entry.value === null ? '数据不足' : `${entry.value}/5`}`).join(' · ')}
            </span>
            <span className="tl-demo-badge">DEMO</span>
            <span>{inspected.source}</span>
          </>
        </div>

        <svg className="tl-radar-chart" viewBox="0 0 720 396" role="img" aria-label="Demo 职业指标雷达图">
          {[1, 2, 3, 4, 5].map((level) => (
            <polygon
              key={level}
              points={DIMENSIONS.map((_, index) => {
                const p = point(index, level, DIMENSIONS.length);
                return `${p.x},${p.y}`;
              }).join(' ')}
              className="tl-radar-grid"
            />
          ))}
          {activeDimensions.map((dimension) => {
            const index = activeDimensions.findIndex((item) => item.id === dimension.id);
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
                fillOpacity={0.1}
                stroke={COLORS[colorIndex % COLORS.length]}
                strokeWidth={2}
                className={`tl-radar-series ${dimmed ? 'is-dimmed' : ''}`}
              >
                <title>{roleName(entry.roleId)}</title>
              </polygon>
            );
          })}
          {series.flatMap((entry) => {
            const colorIndex = roleIds.indexOf(entry.roleId);
            return activeDimensions.map((dimension) => {
              const index = activeDimensions.findIndex((item) => item.id === dimension.id);
              const p = point(index, entry.values[dimension.id], activeDimensions.length);
              const dimmed = hover?.roleId ? hover.roleId !== entry.roleId : hover?.dimensionId ? hover.dimensionId !== dimension.id : false;
              return (
                <circle
                  key={`${entry.roleId}-${dimension.id}`}
                  cx={p.x}
                  cy={p.y}
                  r={4}
                  fill={COLORS[colorIndex % COLORS.length]}
                  className={`tl-radar-node ${dimmed ? 'is-dimmed' : ''}`}
                  tabIndex={0}
                  role="button"
                  aria-label={`${roleName(entry.roleId)} ${dimension.label} ${entry.values[dimension.id]} / 5`}
                  onMouseEnter={() => hoverPoint(dimension.id, entry.roleId)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => {
                    setSelectedDimension(dimension.id);
                    hoverPoint(dimension.id, entry.roleId);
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
          {activeDimensions.map((dimension) => {
            const index = activeDimensions.findIndex((item) => item.id === dimension.id);
            const p = point(index, 5.9, activeDimensions.length);
            const dimmed = hover?.dimensionId ? hover.dimensionId !== dimension.id : false;
            return (
              <g
                key={dimension.id}
                tabIndex={0}
                role="button"
                aria-label={`查看 ${dimension.label} 指标`}
                className={`tl-radar-label-group ${dimmed ? 'is-dimmed' : ''} ${hovered?.id === dimension.id ? 'is-active' : ''}`}
                onMouseEnter={() => hoverPoint(dimension.id)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => {
                  setSelectedDimension(dimension.id);
                  hoverPoint(dimension.id);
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
      </div>

      <div
        className="tl-radar-filterbar"
        onFocusCapture={(event) => {
          const dimensionId = (event.target as HTMLElement).getAttribute('data-dimension') as DimensionId | null;
          if (dimensionId && DIMENSIONS.some((dimension) => dimension.id === dimensionId)) {
            setSelectedDimension(dimensionId);
            hoverPoint(dimensionId);
          }
        }}
      >
        <div>
          <p className="tl-kicker">显示维度 · 点击筛选</p>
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
                  onMouseEnter={() => hoverPoint(dimension.id)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => {
                    setSelectedDimension(dimension.id);
                    hoverPoint(dimension.id);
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
