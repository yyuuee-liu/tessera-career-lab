import { useMemo, useState } from 'react';
import type { ActionPayload } from '@a2ui/web_core/v0_9';
import { CATEGORY_LABELS, ROLE_CATEGORIES, getRole, searchRoles, type RoleCategory } from '@tessera/career-data';
import type { StageId } from '@tessera/protocol';
import { getStageView } from '@tessera/workspace-state';
import { StageSurface } from './StageSurface';
import { useWorkspace } from './workspace-context';

interface StageProps {
  surfaceEpoch: number;
  onAction(action: ActionPayload, surfaceEpoch: number): void;
  onBuilt(stage: StageId, fingerprint: string): void;
  onRegenerate(): void;
}

const DIMENSION_LABELS: Record<string, string> = {
  responsibilities: '职责',
  skills: '技能',
  deliverables: '交付物',
  growth: '发展路径',
  evidence: '证据',
};

function StageIntro({
  kicker,
  title,
  description,
}: {
  kicker: string;
  title: string;
  description: string;
}) {
  return (
    <div className="tl-stage-intro">
      <p className="tl-kicker">{kicker}</p>
      <h1>{title}</h1>
      <p>{description}</p>
    </div>
  );
}

export function ExploreStage({ surfaceEpoch, onAction, onBuilt, onRegenerate }: StageProps) {
  const { workspace, focusRole, navigateStage } = useWorkspace();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | RoleCategory>('all');

  const roles = useMemo(() => {
    const found = searchRoles(query);
    return category === 'all' ? found : found.filter((role) => role.category === category);
  }, [query, category]);

  if (!workspace) return null;
  const focused = workspace.focusedRoleId;
  const surfaceKey = `explore:${focused ?? 'none'}`;

  return (
    <div className="tl-stage-page">
      <StageIntro
        kicker="01 / Explore"
        title="先看清一个职业，再决定要不要继续"
        description="搜索职业名称或别名，打开画像。你可以把感兴趣的职业加入比较，或设为目标职业。"
      />

      <div className="tl-explore-layout">
        <aside className="tl-card tl-role-browser">
          <div className="tl-role-browser-head">
            <label className="tl-search">
              <span className="tl-search-icon" aria-hidden="true">⌕</span>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索职业或别名，如 TA"
                aria-label="搜索职业"
              />
            </label>
            <select
              className="tl-select"
              value={category}
              onChange={(event) => setCategory(event.target.value as 'all' | RoleCategory)}
              aria-label="按分类筛选职业"
            >
              <option value="all">全部分类</option>
              {ROLE_CATEGORIES.map((entry) => (
                <option key={entry} value={entry}>
                  {CATEGORY_LABELS[entry]}
                </option>
              ))}
            </select>
          </div>

          <div className="tl-role-browser-meta">
            <span>{roles.length} 个结果</span>
            <span>Mock 示例目录</span>
          </div>

          <ul className="tl-role-list">
            {roles.map((role) => (
              <li key={role.roleId}>
                <button
                  type="button"
                  className={`tl-role-item ${focused === role.roleId ? 'is-active' : ''}`}
                  onClick={() => focusRole(role.roleId)}
                >
                  <span className="tl-role-item-head">
                    <strong>{role.displayName}</strong>
                    <span className={`tl-status-pill ${role.completeness === 'profile' ? 'is-ready' : ''}`}>
                      {role.completeness === 'profile' ? '有画像' : '仅目录'}
                    </span>
                  </span>
                  <span className="tl-role-item-desc">{role.shortDescription}</span>
                  <span className="tl-role-item-meta">
                    <span className="tl-role-item-mock">Mock</span>
                    {role.aliases.slice(0, 2).join(' · ') || CATEGORY_LABELS[role.category]}
                  </span>
                </button>
              </li>
            ))}
            {roles.length === 0 ? (
              <li className="tl-empty-note">
                没有找到匹配的职业。试试别名，比如「TA」或「游戏策划」。
              </li>
            ) : null}
          </ul>

          <button
            type="button"
            className="tl-text-button tl-role-browser-link"
            onClick={() => navigateStage('compare')}
          >
            查看已选比较 →
          </button>
        </aside>

        <div className="tl-surface-column">
          {!focused ? (
            <div className="tl-card tl-stage-empty">
              <p className="tl-kicker">等待选择</p>
              <h2>从左侧选一个职业</h2>
              <p>我会生成这个职业的画像，并给出可以继续的操作。</p>
            </div>
          ) : (
            <StageSurface
              stage="explore"
              surfaceEpoch={surfaceEpoch}
              surfaceKey={surfaceKey}
              onAction={onAction}
              onBuilt={onBuilt}
            />
          )}
          {focused && getStageView(workspace, 'explore').status === 'stale' ? (
            <div className="tl-stale-banner">
              <span>职业信息已经更新，当前界面可能不是最新。</span>
              <button type="button" onClick={onRegenerate}>重新生成</button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function CompareStage({ surfaceEpoch, onAction, onBuilt, onRegenerate }: StageProps) {
  const { workspace, removeFromCompare, setDimensions, navigateStage } = useWorkspace();
  if (!workspace) return null;

  const surfaceKey = `compare:${workspace.comparisonRoleIds.join(',')}:${workspace.comparisonDimensions.join(',')}`;
  const stale = getStageView(workspace, 'compare').status === 'stale';

  return (
    <div className="tl-stage-page">
      <StageIntro
        kicker="02 / Compare"
        title="把选择放在同一张桌上"
        description="选择 2–4 个职业，切换维度，看清楚差异和缺失信息。没有数据的单元格会明确标注。"
      />

      <section className="tl-card tl-compare-toolbar">
        <div className="tl-compare-roles">
          <span className="tl-kicker">比较集合</span>
          <div className="tl-chip-list">
            {workspace.comparisonRoleIds.map((roleId) => (
              <span key={roleId} className="tl-chip tl-chip--removable">
                {getRole(roleId)?.displayName ?? roleId}
                <button type="button" onClick={() => removeFromCompare(roleId)} aria-label={`移除 ${roleId}`}>
                  ×
                </button>
              </span>
            ))}
            {workspace.comparisonRoleIds.length === 0 ? (
              <span className="tl-muted">还没有比较职业</span>
            ) : null}
          </div>
          <button type="button" className="tl-text-button" onClick={() => navigateStage('explore')}>
            + 添加职业
          </button>
        </div>

        <div className="tl-dimension-row">
          <span className="tl-kicker">维度</span>
          {Object.entries(DIMENSION_LABELS).map(([dimension, label]) => (
            <button
              key={dimension}
              type="button"
              className={`tl-dimension ${workspace.comparisonDimensions.includes(dimension as never) ? 'is-selected' : ''}`}
              onClick={() => {
                const next = workspace.comparisonDimensions.includes(dimension as never)
                  ? workspace.comparisonDimensions.filter((item) => item !== dimension)
                  : [...workspace.comparisonDimensions, dimension as never];
                setDimensions(next.length > 0 ? next : ['responsibilities']);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      <StageSurface
        stage="compare"
        surfaceEpoch={surfaceEpoch}
        surfaceKey={surfaceKey}
        onAction={onAction}
        onBuilt={onBuilt}
      />
      {stale ? (
        <div className="tl-stale-banner">
          <span>比较维度或职业已变化，当前矩阵可能不是最新。</span>
          <button type="button" onClick={onRegenerate}>重新生成比较</button>
        </div>
      ) : null}
    </div>
  );
}

export function DecideStage({ surfaceEpoch, onAction, onBuilt, onRegenerate }: StageProps) {
  const { workspace, navigateStage } = useWorkspace();
  if (!workspace) return null;

  // Preference/comparison edits must not silently replace an analysis the user
  // is reading; saving a note is explicit and should refresh the saved state.
  const surfaceKey = `decide:${workspace.savedFindings.length}`;
  const stale = getStageView(workspace, 'decide').status === 'stale';

  return (
    <div className="tl-stage-page">
      <StageIntro
        kicker="03 / Decide"
        title="把“适合”拆成可以判断的条件"
        description="写下你在意的偏好和硬约束。系统只标记满足、待确认和缺失资料，不输出匹配分或概率。"
      />

      <div className="tl-stage-context-row">
        <div className="tl-chip-list">
          {workspace.comparisonRoleIds.map((roleId) => (
            <span key={roleId} className="tl-chip">
              {getRole(roleId)?.displayName ?? roleId}
            </span>
          ))}
          {workspace.comparisonRoleIds.length === 0 ? (
            <span className="tl-muted">还没有比较职业，可以先回探索选择。</span>
          ) : null}
        </div>
        <button type="button" className="tl-text-button" onClick={() => navigateStage('compare')}>
          修改比较集合 →
        </button>
      </div>

      {stale ? (
        <div className="tl-stale-banner tl-stale-banner--strong">
          <span>比较集合或偏好已变化。你的决策依据仍然保留，但分析需要更新。</span>
          <button type="button" onClick={onRegenerate}>基于新信息更新分析</button>
        </div>
      ) : null}

      <StageSurface
        stage="decide"
        surfaceEpoch={surfaceEpoch}
        surfaceKey={surfaceKey}
        onAction={onAction}
        onBuilt={onBuilt}
      />
    </div>
  );
}

export function PrepareStage({ surfaceEpoch, onAction, onBuilt, onRegenerate }: StageProps) {
  const { workspace, setTargetRole, navigateStage } = useWorkspace();
  if (!workspace) return null;

  const targetRoleId = workspace.targetRoleId ?? workspace.focusedRoleId ?? workspace.comparisonRoleIds[0] ?? null;
  const candidates = [...new Set([
    ...workspace.comparisonRoleIds,
    ...workspace.selectedRoleIds,
  ])].filter((roleId) => getRole(roleId));
  const surfaceKey = `prepare:${targetRoleId ?? 'none'}:${workspace.preparationItems.map((item) => item.id).join(',')}`;
  const stale = getStageView(workspace, 'prepare').status === 'stale';

  return (
    <div className="tl-stage-page">
      <StageIntro
        kicker="04 / Prepare"
        title="把下一步变成可以勾选的清单"
        description="根据目标职业的 Mock 画像生成准备方向。勾选进度会保留，清单不是企业招聘要求。"
      />

      <section className="tl-card tl-prepare-toolbar">
        <div>
          <span className="tl-kicker">目标职业</span>
          <p className="tl-prepare-target">{targetRoleId ? getRole(targetRoleId)?.displayName : '尚未设置'}</p>
        </div>
        <div className="tl-prepare-controls">
          <select
            className="tl-select"
            value={targetRoleId ?? ''}
            onChange={(event) => {
              if (event.target.value) setTargetRole(event.target.value);
            }}
            aria-label="选择准备目标职业"
          >
            <option value="">选择目标职业</option>
            {candidates.map((roleId) => (
              <option key={roleId} value={roleId}>
                {getRole(roleId)?.displayName ?? roleId}
              </option>
            ))}
          </select>
          <button type="button" className="tl-text-button" onClick={() => navigateStage('explore')}>
            + 添加职业
          </button>
        </div>
      </section>

      {stale ? (
        <div className="tl-stale-banner">
          <span>目标职业或偏好已变化，准备清单可能需要更新。已完成项不会丢失。</span>
          <button type="button" onClick={onRegenerate}>更新准备清单</button>
        </div>
      ) : null}

      <StageSurface
        stage="prepare"
        surfaceEpoch={surfaceEpoch}
        surfaceKey={surfaceKey}
        onAction={onAction}
        onBuilt={onBuilt}
      />

      <section className="tl-card tl-prepare-next">
        <div>
          <p className="tl-kicker">下一步</p>
          <h3>单轮模拟面试将在后续阶段开放</h3>
          <p>Phase 1 先把职业选择、偏好和准备清单串起来，不伪造面试评分或录用概率。</p>
        </div>
        <button type="button" className="tl-button tl-button--quiet" onClick={() => navigateStage('decide')}>
          回决策
        </button>
      </section>
    </div>
  );
}

export const STAGE_COMPONENTS = {
  explore: ExploreStage,
  compare: CompareStage,
  decide: DecideStage,
  prepare: PrepareStage,
} as const;

