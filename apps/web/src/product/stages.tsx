import { useMemo, useState } from 'react';
import type { ActionPayload } from '@a2ui/web_core/v0_9';
import { CATEGORY_LABELS, ROLE_CATEGORIES, getRole, searchRoles, type RoleCategory } from '@tessera/career-data';
import type { StageId } from '@tessera/protocol';
import { getStageView } from '@tessera/workspace-state';
import { StageSurface } from './StageSurface';
import { RolePickerDialog } from './RolePickerDialog';
import { RadarPrototype } from './RadarPrototype';
import { CompareInsight } from './CompareInsight';
import { DataSourceDrawer } from './DataSourceDrawer';
import { useJds } from './JdProvider';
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
  const { workspace, focusRole, navigateStage, addToCompare, removeFromCompare, toggleFavorite, setTargetRole } = useWorkspace();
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

      <section className="tl-card tl-candidate-tray" data-testid="candidate-tray">
        <div>
          <p className="tl-kicker">比较候选</p>
          <h2>{workspace.comparisonRoleIds.length < 2 ? '选择 2–4 个职业，开始比较' : `已选 ${workspace.comparisonRoleIds.length} 个职业`}</h2>
          <p>
            收藏只保留职业；加入比较才会进入这组候选；设为目标职业不会自动改变比较集合。
          </p>
        </div>
        <div className="tl-candidate-tray-actions">
          <div className="tl-chip-list">
            {workspace.comparisonRoleIds.map((roleId) => (
              <span key={roleId} className="tl-chip tl-chip--removable">
                {getRole(roleId)?.displayName ?? roleId}
                <button type="button" onClick={() => removeFromCompare(roleId)} aria-label={`移除 ${roleId}`}>×</button>
              </span>
            ))}
            {workspace.comparisonRoleIds.length === 0 ? <span className="tl-muted">尚未选择比较职业</span> : null}
          </div>
          <button
            type="button"
            className="tl-button tl-button--lime"
            disabled={workspace.comparisonRoleIds.length < 2}
            onClick={() => navigateStage('compare')}
          >
            开始比较{workspace.comparisonRoleIds.length >= 2 ? `（${workspace.comparisonRoleIds.length}）` : ''}
            <span aria-hidden="true">→</span>
          </button>
          {workspace.comparisonRoleIds.length < 2 ? (
            <p className="tl-meta-note">再选 {2 - workspace.comparisonRoleIds.length} 个即可开始；不会自动跳转。</p>
          ) : null}
        </div>
      </section>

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
            {roles.map((role) => {
              const inCompare = workspace.comparisonRoleIds.includes(role.roleId);
              const favorite = workspace.selectedRoleIds.includes(role.roleId);
              const isTarget = workspace.targetRoleId === role.roleId;
              const compareFull = workspace.comparisonRoleIds.length >= 4;
              return (
                <li
                  key={role.roleId}
                  data-compared={inCompare ? 'true' : 'false'}
                  data-favorite={favorite ? 'true' : 'false'}
                  data-target={isTarget ? 'true' : 'false'}
                  className={`tl-explore-role-row ${inCompare ? 'is-compared' : ''} ${focused === role.roleId ? 'is-viewed' : ''}`}
                >
                  <button type="button" className="tl-role-item" onClick={() => focusRole(role.roleId)}>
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
                  <div className="tl-role-actions">
                    <button
                      type="button"
                      className={`tl-role-action tl-role-action--compare ${inCompare ? 'is-on' : ''}`}
                      onClick={() => (inCompare ? removeFromCompare(role.roleId) : addToCompare(role.roleId))}
                      aria-pressed={inCompare}
                      disabled={!inCompare && compareFull}
                      title={compareFull && !inCompare ? '比较集合已满（4/4），先移除一个再添加' : '加入或移出比较集合'}
                    >
                      <span aria-hidden="true">{inCompare ? '✓' : '+'}</span>
                      {inCompare ? '已比较' : compareFull ? '比较已满' : '比较'}
                    </button>
                    <button
                      type="button"
                      className={`tl-role-icon-action ${favorite ? 'is-on' : ''}`}
                      onClick={() => toggleFavorite(role.roleId)}
                      aria-pressed={favorite}
                      aria-label={favorite ? `取消收藏 ${role.displayName}` : `收藏 ${role.displayName}`}
                      title={favorite ? '取消收藏' : '收藏，不加入比较'}
                    >
                      <span aria-hidden="true">{favorite ? '★' : '☆'}</span>
                      {favorite ? '已收藏' : '收藏'}
                    </button>
                    <button
                      type="button"
                      className={`tl-role-icon-action ${isTarget ? 'is-on' : ''}`}
                      onClick={() => setTargetRole(role.roleId)}
                      aria-pressed={isTarget}
                      aria-label={isTarget ? `${role.displayName} 是目标职业` : `设 ${role.displayName} 为目标职业`}
                      title="目标职业；不自动收藏或加入比较"
                    >
                      <span aria-hidden="true">{isTarget ? '⚑' : '⚐'}</span>
                      {isTarget ? '目标' : '设为目标'}
                    </button>
                  </div>
                </li>
              );
            })}
            {roles.length === 0 ? (
              <li className="tl-empty-note">
                没有找到匹配的职业。试试别名，比如「TA」或「游戏策划」。
              </li>
            ) : null}
          </ul>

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
  const { workspace, removeFromCompare, setDimensions } = useWorkspace();
  const { records, openImport } = useJds();
  const [picker, setPicker] = useState<{ mode: 'add' | 'replace'; targetRoleId?: string } | null>(null);
  const [sourceOpen, setSourceOpen] = useState(false);
  if (!workspace) return null;

  const surfaceKey = `compare:${workspace.comparisonRoleIds.join(',')}:${workspace.comparisonDimensions.join(',')}`;
  const stale = getStageView(workspace, 'compare').status === 'stale';

  return (
    <div className="tl-stage-page tl-stage-page--compare">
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
              <span key={roleId} className="tl-chip tl-chip--removable tl-chip--compare">
                {getRole(roleId)?.displayName ?? roleId}
                <button
                  type="button"
                  className="tl-chip-replace"
                  onClick={() => setPicker({ mode: 'replace', targetRoleId: roleId })}
                  aria-label={`替换 ${roleId}`}
                  title="替换这个职业，保留比较维度"
                >
                  ↔
                </button>
                <button type="button" onClick={() => removeFromCompare(roleId)} aria-label={`移除 ${roleId}`}>
                  ×
                </button>
              </span>
            ))}
            {workspace.comparisonRoleIds.length === 0 ? (
              <span className="tl-muted">还没有比较职业</span>
            ) : null}
          </div>
          <div className="tl-compare-actions">
            <button type="button" className="tl-button tl-button--quiet" onClick={() => setSourceOpen(true)}>
              数据来源
            </button>
            <button type="button" className="tl-button tl-button--dark" onClick={openImport}>
              导入 JD{records.length > 0 ? `（${records.length}）` : ''}
            </button>
            <button
              type="button"
              className="tl-button tl-button--quiet"
              data-testid="compare-add-role"
              onClick={() => setPicker({ mode: 'add' })}
            >
              + 添加职业
            </button>
          </div>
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
        {workspace.comparisonRoleIds.length < 2 ? (
          <p className="tl-compare-empty-note">再添加 {2 - workspace.comparisonRoleIds.length} 个职业即可开始有效比较；不会跳转离开 Compare。</p>
        ) : null}
      </section>

      <CompareInsight roleIds={workspace.comparisonRoleIds} />

      <RadarPrototype enabled={false} onOpenSources={() => setSourceOpen(true)} onOpenImport={openImport} />

      <div className="tl-compare-ai-head">
        <p className="tl-kicker">Generative analysis</p>
        <h2>AI 逐项解读</h2>
        <p>事实、同名项和数据缺口以确定性对比板为准；以下内容由 Agent 生成，用于解释取舍和未知项。</p>
      </div>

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

      <DataSourceDrawer open={sourceOpen} onClose={() => setSourceOpen(false)} />

      <RolePickerDialog
        open={Boolean(picker)}
        mode={picker?.mode ?? 'add'}
        targetRoleId={picker?.targetRoleId}
        onClose={() => setPicker(null)}
      />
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

