import { useEffect, useState } from 'react';
import { getRole } from '@tessera/career-data';
import { STAGES, type StageId } from '@tessera/protocol';
import { getStageView } from '@tessera/workspace-state';
import { useWorkspace } from './workspace-context';

function roleName(roleId: string): string {
  return getRole(roleId)?.displayName ?? roleId;
}

export function WorkbenchDrawer({ open, onClose }: { open: boolean; onClose(): void }) {
  const {
    workspace,
    navigateStage,
    removeFromCompare,
    newTask,
    newWorkspace,
    dataset,
    stage,
  } = useWorkspace();
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!open) {
      setConfirmReset(false);
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !workspace) return null;

  const latestFinding = workspace.savedFindings[workspace.savedFindings.length - 1];
  const targetName = workspace.targetRoleId ? roleName(workspace.targetRoleId) : '尚未设置';
  const targetItems = workspace.targetRoleId
    ? workspace.preparationItems.filter((item) => item.roleId === workspace.targetRoleId)
    : [];
  const prepDone = targetItems.filter((item) => item.done).length;
  const prepTotal = targetItems.length;

  function go(next: StageId) {
    navigateStage(next);
    onClose();
  }

  return (
    <div className="tl-drawer-layer" role="presentation" onMouseDown={onClose}>
      <aside
        className="tl-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="工作台摘要"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="tl-drawer-head">
          <div>
            <p className="tl-kicker">Workspace</p>
            <h2>工作台摘要</h2>
          </div>
          <button type="button" className="tl-icon-button" onClick={onClose} aria-label="关闭工作台摘要">
            ×
          </button>
        </div>

        <div className="tl-drawer-scroll">
          <section className="tl-drawer-section">
            <div className="tl-drawer-section-head">
              <h3>已保留的职业</h3>
              <button type="button" className="tl-text-button" onClick={() => go('explore')}>
                继续探索
              </button>
            </div>
            {workspace.selectedRoleIds.length === 0 ? (
              <p className="tl-muted">还没有保留职业。从一个职业开始，或直接描述你想做什么。</p>
            ) : (
              <ul className="tl-chip-list">
                {workspace.selectedRoleIds.map((roleId) => (
                  <li key={roleId} className="tl-chip">
                    {roleName(roleId)}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="tl-drawer-section">
            <div className="tl-drawer-section-head">
              <h3>比较集合</h3>
              <span className="tl-muted">{workspace.comparisonRoleIds.length}/4</span>
            </div>
            {workspace.comparisonRoleIds.length === 0 ? (
              <p className="tl-muted">还没有加入比较的职业。最多可以同时比较 4 个。</p>
            ) : (
              <ul className="tl-role-rows">
                {workspace.comparisonRoleIds.map((roleId) => (
                  <li key={roleId} className="tl-role-row">
                    <span>{roleName(roleId)}</span>
                    <button type="button" className="tl-text-button" onClick={() => removeFromCompare(roleId)}>
                      移除
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" className="tl-text-button" onClick={() => go('compare')}>
              打开比较视图
            </button>
          </section>

          <section className="tl-drawer-section tl-drawer-grid">
            <div>
              <span className="tl-kicker">目标职业</span>
              <p className="tl-drawer-value">{targetName}</p>
              <button type="button" className="tl-text-button" onClick={() => go('prepare')}>
                去准备
              </button>
            </div>
            <div>
              <span className="tl-kicker">决策依据</span>
              <p className="tl-drawer-value">{latestFinding ? latestFinding.title : '尚未保存'}</p>
              <button type="button" className="tl-text-button" onClick={() => go('decide')}>
                去决策
              </button>
            </div>
          </section>

          <section className="tl-drawer-section">
            <div className="tl-drawer-section-head">
              <h3>偏好摘要</h3>
              <span className="tl-muted">可以随时修改</span>
            </div>
            <dl className="tl-preference-list">
              <div>
                <dt>地区</dt>
                <dd>{workspace.preferences.region || '未填写'}</dd>
              </div>
              <div>
                <dt>工作方式</dt>
                <dd>{workspace.preferences.workStyle || '未填写'}</dd>
              </div>
              <div>
                <dt>内容偏好</dt>
                <dd>{workspace.preferences.contentFocus || '未填写'}</dd>
              </div>
              <div>
                <dt>学习投入</dt>
                <dd>{workspace.preferences.learningInvestment || '未填写'}</dd>
              </div>
            </dl>
          </section>

          <section className="tl-drawer-section">
            <div className="tl-drawer-section-head">
              <h3>准备进度</h3>
              <span className="tl-muted">{prepTotal > 0 ? `${prepDone}/${prepTotal}` : '尚未生成'}</span>
            </div>
            <div className="tl-progress-track">
              <span style={{ width: `${prepTotal > 0 ? (prepDone / prepTotal) * 100 : 0}%` }} />
            </div>
          </section>

          <section className="tl-drawer-section">
            <div className="tl-drawer-section-head">
              <h3>阶段</h3>
            </div>
            <div className="tl-drawer-stage-list">
              {STAGES.map((definition) => {
                const view = getStageView(workspace, definition.id);
                return (
                  <button
                    key={definition.id}
                    type="button"
                    className={`tl-drawer-stage ${stage === definition.id ? 'is-current' : ''}`}
                    onClick={() => go(definition.id)}
                  >
                    <span>{definition.shortLabel}</span>
                    <span>{view.hint}</span>
                    {view.status === 'stale' ? <em>待更新</em> : null}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="tl-drawer-section tl-mock-note">
            <strong>{dataset?.label ?? 'Mock 示例数据'}</strong>
            <p>{dataset?.note ?? 'Phase 1 使用示例数据验证流程，不代表真实职业研究结论。'}</p>
          </section>
        </div>

        <div className="tl-drawer-footer tl-drawer-footer--stacked">
          {confirmReset ? (
            <div className="tl-reset-confirm">
              <strong>新建工作台会清空什么？</strong>
              <p>职业选择、比较集合、任务偏好、决策依据、准备进度和当前对话都会清空；My Profile 会保留。</p>
              <div className="tl-inline-actions">
                <button type="button" className="tl-button tl-button--quiet" onClick={() => setConfirmReset(false)}>
                  取消
                </button>
                <button
                  type="button"
                  className="tl-button tl-button--danger"
                  onClick={() => {
                    setConfirmReset(false);
                    newWorkspace();
                    onClose();
                  }}
                >
                  清空并新建
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="tl-workspace-actions">
                <button
                  type="button"
                  className="tl-button tl-button--quiet"
                  onClick={() => {
                    newTask();
                    onClose();
                  }}
                >
                  新任务（保留职业/偏好）
                </button>
                <button type="button" className="tl-text-button" onClick={() => setConfirmReset(true)}>
                  新工作台（清空工作台）
                </button>
              </div>
              <p className="tl-meta-note tl-workspace-action-note">
                新任务只开启新对话，保留职业与偏好；新工作台会清空当前工作台的全部任务数据，但保留 My Profile。
              </p>
            </>
          )}
          <button type="button" className="tl-button tl-button--dark" onClick={onClose}>
            关闭
          </button>
        </div>
      </aside>
    </div>
  );
}
