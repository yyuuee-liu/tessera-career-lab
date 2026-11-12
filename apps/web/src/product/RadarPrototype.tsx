import { useEffect, useMemo, useState } from 'react';
import { getRole } from '@tessera/career-data';
import { useWorkspace } from './workspace-context';

const DIMENSIONS = [
  {
    id: 'breadth',
    label: '职责广度',
    definition: 'Demo 指标：岗位职责覆盖的任务类型数量。',
    source: 'Demo fixture · 非真实职业评分',
  },
  {
    id: 'transfer',
    label: '技能可迁移',
    definition: 'Demo 指标：通用技能在相邻岗位之间迁移的便利程度。',
    source: 'Demo fixture · 非真实职业评分',
  },
  {
    id: 'collaboration',
    label: '协作密度',
    definition: 'Demo 指标：日常需要跨角色协作的程度。',
    source: 'Demo fixture · 非真实职业评分',
  },
  {
    id: 'autonomy',
    label: '自主空间',
    definition: 'Demo 指标：在工作中自主决定方法与方案的空间。',
    source: 'Demo fixture · 非真实职业评分',
  },
  {
    id: 'entry',
    label: '入行门槛',
    definition: 'Demo 指标：典型入门所需的技能与作品门槛。',
    source: 'Demo fixture · 非真实职业评分',
  },
  {
    id: 'pace',
    label: '工作节奏',
    definition: 'Demo 指标：交付节奏与上下文切换频率的示意。',
    source: 'Demo fixture · 非真实职业评分',
  },
] as const;

type DimensionId = (typeof DIMENSIONS)[number]['id'];

const DEMO_VALUES: Record<string, Record<DimensionId, number>> = {
  'technical-artist': { breadth: 4, transfer: 4, collaboration: 5, autonomy: 4, entry: 4, pace: 3 },
  'game-designer': { breadth: 4, transfer: 3, collaboration: 4, autonomy: 3, entry: 3, pace: 4 },
  'ai-product-manager': { breadth: 5, transfer: 4, collaboration: 5, autonomy: 4, entry: 4, pace: 4 },
  'ux-designer': { breadth: 3, transfer: 4, collaboration: 5, autonomy: 4, entry: 3, pace: 3 },
  'user-researcher': { breadth: 3, transfer: 4, collaboration: 5, autonomy: 3, entry: 3, pace: 3 },
  'growth-product-manager': { breadth: 4, transfer: 4, collaboration: 5, autonomy: 3, entry: 4, pace: 5 },
};

const COLORS = ['#D6FA53', '#171A17', '#A7C31F', '#C8A96A'];
const CENTER = { x: 220, y: 168 };
const RADIUS = 118;

function demoValues(roleId: string): Record<DimensionId, number> {
  if (DEMO_VALUES[roleId]) return DEMO_VALUES[roleId];
  let hash = 0;
  for (const char of roleId) hash = (hash * 31 + char.charCodeAt(0)) % 997;
  return DIMENSIONS.reduce(
    (values, dimension, index) => ({ ...values, [dimension.id]: 2 + ((hash + index * 3) % 4) }),
    {} as Record<DimensionId, number>,
  );
}

function point(index: number, value: number, count: number) {
  const angle = -Math.PI / 2 + (index / count) * Math.PI * 2;
  const distance = (value / 5) * RADIUS;
  return {
    x: CENTER.x + Math.cos(angle) * distance,
    y: CENTER.y + Math.sin(angle) * distance,
  };
}

function polygon(values: Record<DimensionId, number>, dimensions: readonly (typeof DIMENSIONS)[number][]) {
  return dimensions
    .map((dimension, index) => {
      const p = point(index, values[dimension.id], dimensions.length);
      return `${p.x},${p.y}`;
    })
    .join(' ');
}

export function RadarPrototype() {
  const { workspace } = useWorkspace();
  const roleIds = (workspace?.comparisonRoleIds ?? []).slice(0, 4);
  const [visibleRoles, setVisibleRoles] = useState<string[]>(roleIds);
  const [visibleDimensions, setVisibleDimensions] = useState<DimensionId[]>(DIMENSIONS.map((item) => item.id));
  const [selectedDimension, setSelectedDimension] = useState<DimensionId>('breadth');

  useEffect(() => {
    setVisibleRoles((current) => {
      const next = current.filter((roleId) => roleIds.includes(roleId));
      for (const roleId of roleIds) if (!next.includes(roleId)) next.push(roleId);
      return next;
    });
  }, [roleIds.join(',')]);

  const activeRoles = roleIds.filter((roleId) => visibleRoles.includes(roleId));
  const activeDimensions = DIMENSIONS.filter((dimension) => visibleDimensions.includes(dimension.id));

  const series = useMemo(
    () => activeRoles.map((roleId) => ({ roleId, values: demoValues(roleId) })),
    [activeRoles.join(',')],
  );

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
        return current.filter((id) => id !== dimension);
      }
      return [...current, dimension];
    });
  }

  const detail = DIMENSIONS.find((dimension) => dimension.id === selectedDimension)!;

  return (
    <section className="tl-card tl-radar-card" data-testid="radar-prototype">
      <div className="tl-radar-head">
        <div>
          <p className="tl-kicker">Radar · 交互原型</p>
          <h2>指标雷达图</h2>
          <p>Demo 数据，仅用于验证交互；真实数据接入前不参与 Live 分析，不生成职业评分。</p>
        </div>
        <span className="tl-demo-badge">DEMO · 非事实</span>
      </div>

      <div className="tl-radar-layout">
        <div className="tl-radar-chart-wrap">
          <svg className="tl-radar-chart" viewBox="0 0 440 336" role="img" aria-label="Demo 职业指标雷达图">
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
              const index = DIMENSIONS.findIndex((item) => item.id === dimension.id);
              const p = point(index, 5, activeDimensions.length);
              return <line key={dimension.id} x1={CENTER.x} y1={CENTER.y} x2={p.x} y2={p.y} className="tl-radar-axis" />;
            })}
            {series.map((entry) => {
              const colorIndex = Math.max(0, roleIds.indexOf(entry.roleId));
              return (
              <polygon
                key={entry.roleId}
                points={polygon(entry.values, activeDimensions)}
                fill={COLORS[colorIndex % COLORS.length]}
                fillOpacity={0.16}
                stroke={COLORS[colorIndex % COLORS.length]}
                strokeWidth={2}
                className="tl-radar-series"
              >
                <title>{getRole(entry.roleId)?.displayName ?? entry.roleId}</title>
              </polygon>
              );
            })}
            {activeDimensions.map((dimension, index) => {
              const p = point(index, 5.55, activeDimensions.length);
              return (
                <text
                  key={dimension.id}
                  x={p.x}
                  y={p.y}
                  textAnchor={p.x < CENTER.x - 8 ? 'end' : p.x > CENTER.x + 8 ? 'start' : 'middle'}
                  className="tl-radar-label"
                >
                  {dimension.label}
                </text>
              );
            })}
          </svg>
          <div className="tl-radar-legend">
            {roleIds.map((roleId, index) => (
              <button
                key={roleId}
                type="button"
                className={`tl-radar-role ${visibleRoles.includes(roleId) ? 'is-on' : ''}`}
                onClick={() => toggleRole(roleId)}
                aria-pressed={visibleRoles.includes(roleId)}
              >
                <span style={{ background: COLORS[index % COLORS.length] }} />
                {getRole(roleId)?.displayName ?? roleId}
              </button>
            ))}
          </div>
        </div>

        <div className="tl-radar-side">
          <p className="tl-kicker">显示维度</p>
          <div className="tl-radar-dimensions">
            {DIMENSIONS.map((dimension) => (
              <button
                key={dimension.id}
                type="button"
                className={`tl-radar-dimension ${visibleDimensions.includes(dimension.id) ? 'is-on' : ''}`}
                onClick={() => {
                  toggleDimension(dimension.id);
                  setSelectedDimension(dimension.id);
                }}
                aria-pressed={visibleDimensions.includes(dimension.id)}
              >
                {dimension.label}
              </button>
            ))}
          </div>
          <div className="tl-radar-detail" data-testid="radar-detail">
            <span className="tl-demo-badge">DEMO</span>
            <h3>{detail.label}</h3>
            <p>{detail.definition}</p>
            <p className="tl-meta-note">{detail.source}。缺失指标不会补 0，也不会由 LLM 生成。</p>
          </div>
        </div>
      </div>
    </section>
  );
}
