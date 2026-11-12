import { getRole } from '@tessera/career-data';
import { CURRENT_STAGE_LABELS, summarizeProfile } from '@tessera/user-profile';
import { useProfile } from './ProfileProvider';
import { useUnderstanding } from './UnderstandingProvider';
import { useWorkspace } from './workspace-context';
import type { ConversationEvent } from './task-conversation';

const STAGE_LABELS: Record<string, string> = {
  explore: '探索',
  compare: '比较',
  decide: '决策',
  prepare: '准备',
};

const VIEW_LABELS: Record<string, string> = {
  profile: '职业画像',
  skill_comparison: '技能比较',
  overlap: '共同与差异',
  condition_decision: '条件决策',
  agent_summary: '行动建议',
  compare: '比较视图',
  decision: '决策视图',
  preparation: '准备清单',
  guidance: '行动建议',
  custom: '任务界面',
};

function eventLabel(event: ConversationEvent): string {
  if (event.role === 'user') return '我';
  if (event.role === 'action') return '工作台操作';
  if (event.kind === 'generation') return 'Tessera 生成';
  if (event.kind === 'answer') return 'Tessera 回答';
  if (event.kind === 'intent') return 'Tessera 理解';
  return 'Tessera';
}

function roleNames(ids: unknown): string {
  if (!Array.isArray(ids)) return '';
  return ids
    .filter((id): id is string => typeof id === 'string')
    .map((id) => getRole(id)?.displayName ?? id)
    .join('、');
}

export function TaskContextDrawer({ open, onClose }: { open: boolean; onClose(): void }) {
  const { workspace, conversation, clarifications, seedComposer, newTask } = useWorkspace();
  const { profile } = useProfile();
  const { items: understandingItems } = useUnderstanding();
  if (!open || !workspace) return null;

  const summary = summarizeProfile(profile);
  const lastGeneration = [...conversation.events].reverse().find((event) => event.kind === 'generation');
  const currentClarification = clarifications[conversation.taskId];
  const generationMeta = lastGeneration?.meta as
    | {
        viewType?: string;
        componentCount?: number;
        latencyMs?: number;
        totalTokens?: number;
        repaired?: boolean;
        repairCount?: number;
        notes?: string | null;
        sourceIds?: string[];
        model?: string;
        mode?: string;
      }
    | undefined;

  return (
    <div className="tl-drawer-layer" role="presentation" onMouseDown={onClose}>
      <aside
        className="tl-drawer tl-context-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="当前任务上下文"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="tl-drawer-head">
          <div>
            <p className="tl-kicker">Task context</p>
            <h2>当前任务上下文</h2>
            <p>{workspace.activeTask.narrative}</p>
          </div>
          <button type="button" className="tl-icon-button" onClick={onClose} aria-label="关闭上下文">×</button>
        </div>

        <div className="tl-drawer-body">
          <section className="tl-context-summary">
            <div>
              <span>阶段</span>
              <strong>{STAGE_LABELS[workspace.activeStage] ?? workspace.activeStage}</strong>
            </div>
            <div>
              <span>比较集合</span>
              <strong>{workspace.comparisonRoleIds.length} 个职业</strong>
            </div>
            <div>
              <span>档案</span>
              <strong>{summary.completeness === 'empty' ? '未建立' : summary.completeness === 'partial' ? '部分完善' : '已完善'}</strong>
            </div>
          </section>

          <section className="tl-context-section">
            <p className="tl-kicker">本轮生成依据</p>
            {lastGeneration ? (
              <div className="tl-generation-basis">
                <p>
                  {generationMeta?.notes ||
                    'Agent 使用当前任务、Workspace 中的职业与偏好，以及 My Profile 生成界面。'}
                </p>
                <div className="tl-basis-meta">
                  <span className={`tl-agent-mode ${generationMeta?.mode === 'live' ? 'tl-agent-mode--live' : ''}`}>
                    {generationMeta?.mode === 'live' ? 'LIVE' : 'MOCK'}
                  </span>
                  <span>{VIEW_LABELS[generationMeta?.viewType ?? ''] ?? generationMeta?.viewType ?? 'surface'}</span>
                  <span>{generationMeta?.componentCount ?? 0} 个组件</span>
                  <span>{generationMeta?.latencyMs ?? 0} ms</span>
                  <span>{generationMeta?.totalTokens ?? 0} tokens</span>
                  {generationMeta?.repaired ? <span>repaired ×{generationMeta.repairCount}</span> : null}
                  <span>{generationMeta?.model ?? 'mock'}</span>
                </div>
                {generationMeta?.sourceIds?.length ? (
                  <p className="tl-meta-note">来源：{generationMeta.sourceIds.join(' · ')}</p>
                ) : null}
              </div>
            ) : (
              <p className="tl-empty-note">本轮还没有生成记录。发送任务后，这里会显示视图类型、模型与来源。</p>
            )}
          </section>

          {currentClarification ? (
            <section className="tl-context-section">
              <p className="tl-kicker">本轮澄清</p>
              {currentClarification.skipped ? (
                <p className="tl-empty-note">你选择了先按现有信息分析；Agent 应把未知条件标为假设。</p>
              ) : (
                <div className="tl-clarify-answers">
                  {currentClarification.answers.map((answer) => {
                    const question = currentClarification.questions.find(
                      (entry) => entry.id === answer.questionId,
                    );
                    const label = (value: string) =>
                      question?.options?.find((option) => option.value === value)?.label ?? value;
                    const value = Array.isArray(answer.value)
                      ? answer.value.map(label).join('、')
                      : answer.type === 'slider'
                        ? `${answer.value} 小时 / 周`
                        : label(String(answer.value)) || '未填写';
                    return (
                      <div key={answer.questionId}>
                        <strong>{answer.question}</strong>
                        <p>{value}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ) : null}

          <section className="tl-context-section">
            <p className="tl-kicker">本次使用的上下文</p>
            <div className="tl-context-used">
              <div>
                <span>My Profile</span>
                <p>
                  {summary.completeness === 'empty'
                    ? '尚未建立；Agent 不会假设你的背景。'
                    : [
                        summary.currentStage ? `阶段 ${CURRENT_STAGE_LABELS[summary.currentStage] ?? summary.currentStage}` : null,
                        summary.background.currentRole ? `背景 ${summary.background.currentRole}` : null,
                        summary.goals.directions.length ? `目标 ${summary.goals.directions.join(' / ')}` : null,
                        summary.location.cities.length ? `地点 ${summary.location.cities.join(' / ')}` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || '档案信息较少。'}
                </p>
              </div>
              <div>
                <span>Workspace</span>
                <p>
                  {workspace.comparisonRoleIds.length
                    ? `比较 ${roleNames(workspace.comparisonRoleIds)}`
                    : '尚未选择比较职业'}
                  {workspace.targetRoleId ? ` · 目标 ${roleNames([workspace.targetRoleId])}` : ''}
                </p>
              </div>
            </div>
          </section>

          <section className="tl-context-section">
            <p className="tl-kicker">AI 理解的使用情况</p>
            {understandingItems.filter((item) => item.status !== 'rejected').length === 0 ? (
              <p className="tl-empty-note">本轮没有额外的已确认理解；只使用 Profile 与当前 Workspace。</p>
            ) : (
              <div className="tl-context-used">
                <div>
                  <span>已确认 / 推测</span>
                  {understandingItems
                    .filter((item) => item.status !== 'rejected')
                    .slice(-4)
                    .map((item) => (
                      <p key={item.id}>
                        {item.status === 'confirmed' ? '已确认' : '推测'} · {item.statement}
                      </p>
                    ))}
                </div>
                <div>
                  <span>已否定（不进入分析）</span>
                  {understandingItems.filter((item) => item.status === 'rejected').length === 0 ? (
                    <p>无</p>
                  ) : (
                    understandingItems
                      .filter((item) => item.status === 'rejected')
                      .slice(-3)
                      .map((item) => <p key={item.id}>{item.statement}</p>)
                  )}
                </div>
              </div>
            )}
          </section>

          <section className="tl-context-section">
            <p className="tl-kicker">对话与操作</p>
            <ol className="tl-timeline">
              {conversation.events.length === 0 ? (
                <li className="tl-empty-note">还没有任务记录。</li>
              ) : (
                conversation.events.map((event) => (
                  <li key={event.id} className={`tl-timeline-item tl-timeline-item--${event.role}`}>
                    <div className="tl-timeline-head">
                      <strong>{eventLabel(event)}</strong>
                      <time>{new Date(event.at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}</time>
                    </div>
                    <p>{event.text}</p>
                    {event.kind === 'intent' && event.meta?.stage ? (
                      <span className="tl-timeline-tag">
                        {STAGE_LABELS[String(event.meta.stage)] ?? String(event.meta.stage)}
                        {Array.isArray(event.meta.roleIds) && event.meta.roleIds.length
                          ? ` · ${roleNames(event.meta.roleIds)}`
                          : ''}
                      </span>
                    ) : null}
                  </li>
                ))
              )}
            </ol>
          </section>
        </div>

        <div className="tl-drawer-footer">
          <button
            type="button"
            className="tl-button tl-button--quiet"
            onClick={() => {
              seedComposer(workspace.activeTask.narrative);
              onClose();
            }}
          >
            调整任务
          </button>
          <button
            type="button"
            className="tl-button tl-button--dark"
            onClick={() => {
              newTask();
              onClose();
            }}
          >
            新任务
          </button>
        </div>
      </aside>
    </div>
  );
}
