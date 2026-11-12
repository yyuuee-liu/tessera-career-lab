import { useEffect, useMemo, useState } from 'react';
import { CATEGORY_LABELS, ROLE_CATEGORIES, getRole, searchRoles, type RoleCategory } from '@tessera/career-data';
import { useWorkspace } from './workspace-context';

export function RolePickerDialog({
  open,
  mode,
  targetRoleId,
  onClose,
}: {
  open: boolean;
  mode: 'add' | 'replace';
  targetRoleId?: string;
  onClose(): void;
}) {
  const { workspace, addToCompare, replaceComparisonRole } = useWorkspace();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | RoleCategory>('all');

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setCategory('all');
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const roles = useMemo(() => {
    const found = searchRoles(query);
    return category === 'all' ? found : found.filter((role) => role.category === category);
  }, [query, category]);

  if (!open || !workspace) return null;
  const full = workspace.comparisonRoleIds.length >= 4;
  const target = targetRoleId ? getRole(targetRoleId) : null;

  function choose(roleId: string) {
    if (mode === 'replace' && targetRoleId) {
      replaceComparisonRole(targetRoleId, roleId);
    } else {
      addToCompare(roleId);
    }
    onClose();
  }

  return (
    <div className="tl-picker-layer" role="presentation" onMouseDown={onClose}>
      <section
        className="tl-picker-card"
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'replace' ? '替换比较职业' : '添加比较职业'}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="tl-picker-head">
          <div>
            <p className="tl-kicker">{mode === 'replace' ? 'Replace role' : 'Add to compare'}</p>
            <h2>{mode === 'replace' ? `替换 ${target?.displayName ?? '职业'}` : '添加比较职业'}</h2>
            <p>
              {mode === 'replace'
                ? '替换只改变比较集合中的这一个职业，比较维度和其他工作台状态保持不变。'
                : `当前比较集合 ${workspace.comparisonRoleIds.length}/4。添加后仍留在 Compare，不会跳转。`}
            </p>
          </div>
          <button type="button" className="tl-icon-button" onClick={onClose} aria-label="关闭职业选择器">×</button>
        </div>

        <div className="tl-picker-search-row">
          <label className="tl-search">
            <span className="tl-search-icon" aria-hidden="true">⌕</span>
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索职业名称或别名"
              aria-label="搜索要添加的职业"
            />
          </label>
          <select
            className="tl-select"
            value={category}
            onChange={(event) => setCategory(event.target.value as 'all' | RoleCategory)}
            aria-label="筛选职业分类"
          >
            <option value="all">全部分类</option>
            {ROLE_CATEGORIES.map((entry) => (
              <option key={entry} value={entry}>{CATEGORY_LABELS[entry]}</option>
            ))}
          </select>
        </div>

        {full && mode === 'add' ? (
          <p className="tl-picker-note">比较集合已满（4 个）。请先在 Compare 中移除或替换一个职业。</p>
        ) : null}

        <ul className="tl-picker-list">
          {roles.map((role) => {
            const inCompare = workspace.comparisonRoleIds.includes(role.roleId);
            const disabled = inCompare || (mode === 'add' && full);
            return (
              <li key={role.roleId}>
                <button
                  type="button"
                  className={`tl-picker-item ${inCompare ? 'is-in-compare' : ''}`}
                  disabled={disabled}
                  onClick={() => choose(role.roleId)}
                >
                  <span>
                    <strong>{role.displayName}</strong>
                    <em>{role.shortDescription}</em>
                  </span>
                  <span className="tl-picker-item-meta">
                    {role.completeness === 'profile' ? '有画像' : '仅目录'}
                    {inCompare ? ' · 已在比较' : ''}
                  </span>
                </button>
              </li>
            );
          })}
          {roles.length === 0 ? <li className="tl-empty-note">没有匹配的职业。</li> : null}
        </ul>
      </section>
    </div>
  );
}
