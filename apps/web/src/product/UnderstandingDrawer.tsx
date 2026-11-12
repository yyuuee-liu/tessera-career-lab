import { useState } from 'react';
import { CURRENT_STAGE_LABELS } from '@tessera/user-profile';
import {
  UNDERSTANDING_DIMENSIONS,
  type UnderstandingDimension,
  type UnderstandingItem,
  type UnderstandingStatus,
} from '@tessera/user-understanding';
import { useProfile } from './ProfileProvider';
import { useUnderstanding } from './UnderstandingProvider';
import { useWorkspace } from './workspace-context';

const DIMENSION_LABELS: Record<UnderstandingDimension, string> = {
  background: '背景',
  skills: '技能',
  goals: '目标',
  values: '价值取向',
  constraints: '现实约束',
  risk: '风险偏好',
  workStyle: '工作方式',
  decisionCriteria: '决策标准',
};

const STATUS_LABELS: Record<UnderstandingStatus, string> = {
  confirmed: '已确认',
  hypothesis: 'AI 推测',
  open: '待确认',
  rejected: '已否定',
};

const SOURCE_LABELS: Record<string, string> = {
  profile: '来自 Profile',
  conversation: '来自对话',
  action: '来自你的操作',
  ai_inference: 'Agent 从本轮对话推测',
  user: '你添加/修改',
};

function profileFacts(profile: ReturnType<typeof useProfile>['profile']) {
  const facts: Array<{ id: string; label: string; value: string }> = [];
  if (profile.currentStage) facts.push({ id: 'stage', label: '当前阶段', value: CURRENT_STAGE_LABELS[profile.currentStage] ?? profile.currentStage });
  if (profile.education.level || profile.education.field) {
    facts.push({
      id: 'education',
      label: '教育背景',
      value: [profile.education.level, profile.education.field].filter(Boolean).join(' · '),
    });
  }
  if (profile.background.currentRole) {
    facts.push({ id: 'background', label: '已有背景', value: profile.background.currentRole });
  }
  if (profile.background.skills.length) {
    facts.push({ id: 'skills', label: '已有技能', value: profile.background.skills.join('、') });
  }
  if (profile.goals.directions.length) {
    facts.push({ id: 'goals', label: '目标方向', value: profile.goals.directions.join(' / ') });
  }
  if (profile.location.cities.length || profile.location.remote) {
    facts.push({
      id: 'location',
      label: '地点',
      value: [...profile.location.cities, profile.location.remote ? '远程' : ''].filter(Boolean).join(' / '),
    });
  }
  return facts;
}

function ItemCard({
  item,
  onEdit,
}: {
  item: UnderstandingItem;
  onEdit(item: UnderstandingItem): void;
}) {
  const { confirm, reject, remove, merge, edit, items } = useUnderstanding();
  const { profile, updateProfile } = useProfile();
  const peers = items.filter((candidate) => candidate.id !== item.id && candidate.dimension === item.dimension);
  const goalConflict =
    item.dimension === 'goals' &&
    item.status !== 'rejected' &&
    profile.goals.directions.length > 0 &&
    !profile.goals.directions.some((direction) =>
      item.statement.toLowerCase().includes(direction.toLowerCase()),
    );

  return (
    <article className={`tl-understanding-item tl-understanding-item--${item.status}`}>
      <div className="tl-understanding-item-head">
        <span className="tl-understanding-dimension">{DIMENSION_LABELS[item.dimension]}</span>
        <span className={`tl-understanding-status tl-understanding-status--${item.status}`}>
          {STATUS_LABELS[item.status]}
        </span>
      </div>
      <p className="tl-understanding-statement">{item.statement}</p>
      <div className="tl-understanding-source">
        {SOURCE_LABELS[item.source] ?? item.source} · 影响：{item.impact}
      </div>

      {goalConflict ? (
        <div className="tl-understanding-conflict">
          <strong>与 My Profile 的目标不一致</strong>
          <p>档案目标：{profile.goals.directions.join(' / ')}。可以以最新表述覆盖档案，或保留档案。</p>
          <div className="tl-inline-actions">
            <button
              type="button"
              className="tl-text-button"
              onClick={() => {
                confirm(item.id);
                updateProfile({ goals: { ...profile.goals, directions: [item.statement], uncertain: false } });
              }}
            >
              以最新表述为准
            </button>
            <button type="button" className="tl-text-button" onClick={() => reject(item.id)}>
              以档案为准
            </button>
          </div>
        </div>
      ) : null}

      {item.status !== 'rejected' ? (
        <div className="tl-understanding-actions">
          {item.status !== 'confirmed' ? (
            <>
              <button type="button" className="tl-text-button" onClick={() => confirm(item.id)}>
                确认
              </button>
              {item.status !== 'open' ? (
                <button type="button" className="tl-text-button" onClick={() => edit(item.id, { status: 'open' })}>
                  转为待确认
                </button>
              ) : null}
              {item.dimension === 'goals' ? (
                <button
                  type="button"
                  className="tl-text-button"
                  onClick={() => {
                    confirm(item.id);
                    updateProfile({ goals: { ...profile.goals, directions: [item.statement], uncertain: false } });
                  }}
                >
                  确认并写入档案
                </button>
              ) : null}
            </>
          ) : null}
          <button type="button" className="tl-text-button" onClick={() => onEdit(item)}>
            编辑
          </button>
          <button type="button" className="tl-text-button" onClick={() => reject(item.id)}>
            否定
          </button>
          <button type="button" className="tl-text-button" onClick={() => remove(item.id)}>
            删除
          </button>
        </div>
      ) : (
        <div className="tl-understanding-actions">
          <button type="button" className="tl-text-button" onClick={() => confirm(item.id)}>
            恢复为已确认
          </button>
          <button type="button" className="tl-text-button" onClick={() => remove(item.id)}>
            删除
          </button>
        </div>
      )}

      {peers.length > 0 ? (
        <label className="tl-understanding-merge">
          <span>合并到</span>
          <select
            defaultValue=""
            onChange={(event) => {
              if (event.target.value) merge(item.id, event.target.value);
            }}
          >
            <option value="">选择同维度条目</option>
            {peers.map((peer) => (
              <option key={peer.id} value={peer.id}>{peer.statement.slice(0, 30)}</option>
            ))}
          </select>
        </label>
      ) : null}
    </article>
  );
}

export function UnderstandingDrawer() {
  const { understanding, items, open, closeUnderstanding, addItem, edit } = useUnderstanding();
  const { profile, updateProfile } = useProfile();
  const { navigate } = useWorkspace();
  const [newStatement, setNewStatement] = useState('');
  const [newDimension, setNewDimension] = useState<UnderstandingDimension>('goals');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editStatement, setEditStatement] = useState('');
  const facts = profileFacts(profile);

  if (!open) return null;

  const groups: Array<{ status: UnderstandingStatus; title: string; items: UnderstandingItem[] }> = [
    { status: 'open', title: '待确认', items: items.filter((item) => item.status === 'open') },
    { status: 'hypothesis', title: 'AI 推测', items: items.filter((item) => item.status === 'hypothesis') },
    { status: 'confirmed', title: '你已确认的理解', items: items.filter((item) => item.status === 'confirmed') },
    { status: 'rejected', title: '已否定', items: items.filter((item) => item.status === 'rejected') },
  ];

  return (
    <div className="tl-drawer-layer" role="presentation" onMouseDown={closeUnderstanding}>
      <aside
        className="tl-drawer tl-understanding-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="AI 如何理解你"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="tl-drawer-head">
          <div>
            <p className="tl-kicker">AI 如何理解你</p>
            <h2>理解不是档案，也不是事实</h2>
            <p>已确认内容用于分析；AI 推测必须由你确认；已否定的内容不会再进入上下文。</p>
          </div>
          <button type="button" className="tl-icon-button" onClick={closeUnderstanding} aria-label="关闭理解">×</button>
        </div>

        <div className="tl-drawer-body">
          <section className="tl-understanding-facts">
            <p className="tl-kicker">My Profile · 已确认事实</p>
            {facts.length === 0 ? (
              <p className="tl-empty-note">尚未填写档案。你仍然可以探索；Agent 会把未知保持为未知。</p>
            ) : (
              <div className="tl-understanding-fact-grid">
                {facts.map((fact) => (
                  <div key={fact.id} className="tl-understanding-fact">
                    <span>{fact.label}</span>
                    <strong>{fact.value}</strong>
                  </div>
                ))}
              </div>
            )}
            <button
              type="button"
              className="tl-text-button"
              onClick={() => {
                closeUnderstanding();
                navigate('/profile');
              }}
            >
              在 My Profile 中修改 →
            </button>
          </section>

          <section className="tl-understanding-add">
            <p className="tl-kicker">补充一条你确认的信息</p>
            <div className="tl-understanding-add-row">
              <select value={newDimension} onChange={(event) => setNewDimension(event.target.value as UnderstandingDimension)}>
                {UNDERSTANDING_DIMENSIONS.map((dimension) => (
                  <option key={dimension} value={dimension}>{DIMENSION_LABELS[dimension]}</option>
                ))}
              </select>
              <input
                value={newStatement}
                onChange={(event) => setNewStatement(event.target.value)}
                placeholder="例如：希望转 AI 产品经理"
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && newStatement.trim()) {
                    addItem({ dimension: newDimension, statement: newStatement.trim() });
                    setNewStatement('');
                  }
                }}
              />
              <button
                type="button"
                className="tl-button tl-button--quiet"
                disabled={!newStatement.trim()}
                onClick={() => {
                  addItem({ dimension: newDimension, statement: newStatement.trim() });
                  setNewStatement('');
                }}
              >
                添加
              </button>
            </div>
            {newDimension === 'goals' ? (
              <p className="tl-meta-note">
                添加目标后，你可以用“确认并写入档案”把它同步到 My Profile。
              </p>
            ) : null}
          </section>

          {groups.map((group) =>
            group.items.length > 0 ? (
              <section key={group.status} className="tl-understanding-group">
                <div className="tl-understanding-group-head">
                  <p className="tl-kicker">{group.title}</p>
                  <span>{group.items.length}</span>
                </div>
                {group.items.map((item) =>
                  editingId === item.id ? (
                    <div key={item.id} className="tl-understanding-edit">
                      <input value={editStatement} onChange={(event) => setEditStatement(event.target.value)} />
                      <div className="tl-inline-actions">
                        <button
                          type="button"
                          className="tl-text-button"
                          onClick={() => {
                            if (editStatement.trim()) edit(item.id, { statement: editStatement.trim() });
                            setEditingId(null);
                          }}
                        >
                          保存
                        </button>
                        <button type="button" className="tl-text-button" onClick={() => setEditingId(null)}>
                          取消
                        </button>
                      </div>
                    </div>
                  ) : (
                    <ItemCard
                      key={item.id}
                      item={item}
                      onEdit={(entry) => {
                        setEditingId(entry.id);
                        setEditStatement(entry.statement);
                      }}
                    />
                  ),
                )}
              </section>
            ) : null,
          )}

          {items.length === 0 ? (
            <p className="tl-empty-note">
              还没有 AI 推测。完成一次 Live 分析后，Agent 可以把对话中的 tentative 偏好放进这里，等待你确认。
            </p>
          ) : null}

          <p className="tl-meta-note">
            当前有效理解 {understanding.items.filter((item) => item.status !== 'rejected').length} 条。
            修改后，下一次分析会使用新版本；不会自动修改当前任务。
          </p>
        </div>

        <div className="tl-drawer-footer">
          <button type="button" className="tl-button tl-button--dark" onClick={closeUnderstanding}>
            完成
          </button>
        </div>
      </aside>
    </div>
  );
}
