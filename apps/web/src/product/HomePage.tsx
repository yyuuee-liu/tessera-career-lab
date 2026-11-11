import { STAGES } from '@tessera/protocol';
import { getStageView } from '@tessera/workspace-state';
import { TaskInput } from './TaskInput';
import { useWorkspace } from './workspace-context';

export function HomePage() {
  const { workspace, dataset, ready, error, navigateStage } = useWorkspace();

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

  return (
    <main className="tl-home">
      <section className="tl-home-bento" aria-busy={!ready}>
        <section className="tl-hero-card tl-span-8">
          <div className="tl-hero-topline">
            <span className="tl-hero-mark">TESSERA</span>
            <span className="tl-hero-tag">Career Workspace</span>
          </div>
          <h1>
            把职业选择，
            <br />
            做成一条能回溯的工作流。
          </h1>
          <p className="tl-hero-copy">
            从了解一个职业，到比较、梳理偏好、准备下一步。你可以直接描述任务，
            Agent 会判断该进入哪个阶段；也可以从任意阶段开始，不要求按顺序完成。
          </p>
          <TaskInput variant="hero" />
          <p className="tl-hero-footnote">
            当前为 <strong>Phase 1 Mock</strong> 体验：职业内容是示例数据，不代表真实研究结论，也不包含薪资数字。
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
        </aside>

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
          <p>{dataset?.description ?? 'Phase 1 使用 Mock 示例数据验证流程。'}</p>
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
        <span>Tessera Career Lab · Phase 1</span>
        <span>单一 Career Workspace · A2UI 生成任务界面</span>
      </footer>
    </main>
  );
}
