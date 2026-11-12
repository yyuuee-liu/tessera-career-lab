import { useState } from 'react';
import { STAGES } from '@tessera/protocol';
import { getStageView } from '@tessera/workspace-state';
import { CURRENT_STAGE_LABELS, summarizeProfile } from '@tessera/user-profile';
import { TaskInput } from './TaskInput';
import { useProfile } from './ProfileProvider';
import { useWorkspace } from './workspace-context';

export function HomePage() {
  const { workspace, dataset, ready, error, navigateStage, newTask, newWorkspace } = useWorkspace();
  const { profile, hasProfile, openOnboarding } = useProfile();
  const [confirmNewWorkspace, setConfirmNewWorkspace] = useState(false);

  if (error) {
    return (
      <main className="tl-boot-screen">
        <div className="tl-card tl-boot-card">
          <p className="tl-kicker">连接失败</p>
          <h1>暂时没有连上工作台</h1>
          <p>{error}</p>
          <button type="button" className="tl-button tl-button--dark" onClick={() => window.location.reload()}>
            重试
          </button>
        </div>
      </main>
    );
  }

  const hasContent = Boolean(
    workspace &&
      (workspace.selectedRoleIds.length > 0 ||
        workspace.comparisonRoleIds.length > 0 ||
        workspace.savedFindings.length > 0 ||
        workspace.preparationItems.length > 0),
  );
  const nextStage = workspace?.activeStage ?? 'explore';
  const summary = summarizeProfile(profile);
  const profileLine = [
    summary.currentStage ? CURRENT_STAGE_LABELS[summary.currentStage] : null,
    summary.goals.directions.length ? `目标：${summary.goals.directions.join(' / ')}` : null,
    summary.location.cities.length ? `地点：${summary.location.cities.join(' / ')}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <main className="tl-home">
      <section className="tl-home-bento" aria-busy={!ready}>
        <section className="tl-hero-card tl-span-8">
          <div className="tl-hero-topline">
            <span className="tl-hero-mark">TESSERA</span>
            <span className="tl-hero-tag">Career Workspace</span>
          </div>
          <h1>你想了解什么职业，或者下一步该做什么？</h1>
          <p className="tl-hero-copy">
            直接描述你的问题。Agent 会判断该进入探索、比较、决策还是准备阶段，并把结果放进同一个 Workspace。
            建档是可选的，不会挡住你开始探索。
          </p>
          <TaskInput variant="hero" />
          <p className="tl-hero-footnote">
            Mock 示例数据；Live 仅在顶栏切换后调用。示例问题只是建议，不会自动成为你的目标职业。
          </p>
        </section>

        <aside className="tl-card tl-home-status tl-span-4">
          <div className="tl-card-head">
            <div>
              <p className="tl-kicker">Workspace</p>
              <h2>{hasContent ? '继续上次的工作' : '你的工作台还是空的'}</h2>
            </div>
            <span className="tl-badge tl-badge--mock">Mock</span>
          </div>

          <dl className="tl-stat-list">
            <div>
              <dt>已保留职业</dt>
              <dd>{workspace?.selectedRoleIds.length ?? 0}</dd>
            </div>
            <div>
              <dt>比较集合</dt>
              <dd>{workspace?.comparisonRoleIds.length ?? 0}<span>/4</span></dd>
            </div>
            <div>
              <dt>决策依据</dt>
              <dd>{workspace?.savedFindings.length ? '已保存' : '未保存'}</dd>
            </div>
            <div>
              <dt>准备进度</dt>
              <dd>
                {workspace &&
                workspace.targetRoleId &&
                workspace.preparationItems.filter((item) => item.roleId === workspace.targetRoleId).length > 0
                  ? (() => {
                      const items = workspace.preparationItems.filter(
                        (item) => item.roleId === workspace.targetRoleId,
                      );
                      return `${items.filter((item) => item.done).length}/${items.length}`;
                    })()
                  : '未开始'}
              </dd>
            </div>
          </dl>

          <button
            type="button"
            className="tl-button tl-button--lime tl-button--wide"
            onClick={() => navigateStage(nextStage)}
          >
            {hasContent ? `继续 ${STAGES.find((stage) => stage.id === nextStage)?.shortLabel ?? '工作台'}` : '进入 Career Workspace'}
            <span aria-hidden="true">→</span>
          </button>

          {hasContent ? (
            <div className="tl-home-workspace-actions">
              <button type="button" className="tl-text-button" onClick={() => newTask()}>
                新任务（保留职业/偏好）
              </button>
              <button type="button" className="tl-text-button" onClick={() => setConfirmNewWorkspace(true)}>
                新工作台（清空工作台）
              </button>
            </div>
          ) : (
            <p className="tl-meta-note">当前没有默认职业；进入后自行选择或直接描述任务。</p>
          )}
        </aside>

        <section className="tl-card tl-home-profile tl-span-12">
          <div className="tl-home-profile-main">
            <span className={`tl-profile-avatar ${hasProfile ? 'is-ready' : ''}`} aria-hidden="true">
              {hasProfile ? 'T' : '?'}
            </span>
            <div>
              <p className="tl-kicker">My Profile · 可选</p>
              <h2>{hasProfile ? '让 Agent 更懂你的背景与目标' : '先花 1 分钟，让 Agent 认识你'}</h2>
              <p>
                {hasProfile
                  ? profileLine || '档案还不完整，可以随时补充或清空。'
                  : '5 个问题，可跳过任何一步；不建立档案也可以直接开始探索。'}
              </p>
            </div>
          </div>
          <div className="tl-home-profile-actions">
            <button type="button" className="tl-button tl-button--quiet" onClick={openOnboarding}>
              {hasProfile ? '补充 / 修改档案' : '建立职业档案'}
            </button>
            <button type="button" className="tl-text-button" onClick={() => navigateStage('explore')}>
              直接开始探索 →
            </button>
          </div>
        </section>

        <section className="tl-card tl-home-stages tl-span-8">
          <div className="tl-card-head">
            <div>
              <p className="tl-kicker">The path</p>
              <h2>四个阶段，一张工作台</h2>
            </div>
            <button type="button" className="tl-text-button" onClick={() => navigateStage('explore')}>
              进入工作台 →
            </button>
          </div>
          <div className="tl-home-stage-grid">
            {STAGES.map((stage) => {
              const view = workspace ? getStageView(workspace, stage.id) : null;
              return (
                <button
                  key={stage.id}
                  type="button"
                  className={`tl-home-stage tl-home-stage--${view?.status ?? 'empty'}`}
                  onClick={() => navigateStage(stage.id)}
                >
                  <span className="tl-home-stage-index">0{stage.index}</span>
                  <strong>{stage.shortLabel}</strong>
                  <span>{stage.description}</span>
                  <em>{view?.hint ?? '未开始'}</em>
                </button>
              );
            })}
          </div>
        </section>

        <section className="tl-card tl-home-data tl-span-4">
          <div className="tl-card-head">
            <div>
              <p className="tl-kicker">Data note</p>
              <h2>先看边界，再看结论</h2>
            </div>
          </div>
          <p>{dataset?.description ?? '使用 Mock 示例数据验证流程。'}</p>
          <ul className="tl-data-points">
            <li>{dataset?.roleCount ?? 32} 个目录条目，{dataset?.profileCount ?? 8} 个示例画像</li>
            <li>没有可靠来源的维度显示“待确认”</li>
            <li>不提供薪资数字、匹配分或录取概率</li>
            <li>所有内容均标注 Mock，不冒充真实研究</li>
          </ul>
          <button type="button" className="tl-text-button" onClick={() => navigateStage('decide')}>
            看看决策如何呈现 →
          </button>
        </section>
      </section>

      <footer className="tl-home-footer">
        <span>Tessera Career Lab · R2 / UX Stabilization</span>
        <span>My Profile 与 Workspace Task State 独立 · A2UI 生成任务界面</span>
      </footer>

      {confirmNewWorkspace ? (
        <div className="tl-confirm-layer" role="presentation" onMouseDown={() => setConfirmNewWorkspace(false)}>
          <div className="tl-confirm-card" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
            <p className="tl-kicker">New workspace</p>
            <h2>新建工作台会清空当前工作台数据</h2>
            <p>
              会清空：职业选择、比较集合、任务偏好、决策依据、准备进度和当前任务对话。
              <strong> My Profile 会保留。</strong>
            </p>
            <div className="tl-inline-actions">
              <button type="button" className="tl-button tl-button--quiet" onClick={() => setConfirmNewWorkspace(false)}>
                取消
              </button>
              <button
                type="button"
                className="tl-button tl-button--danger"
                onClick={() => {
                  setConfirmNewWorkspace(false);
                  newWorkspace();
                }}
              >
                清空并新建
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
