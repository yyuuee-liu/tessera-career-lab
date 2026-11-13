import { useMemo } from 'react';
import { buildCompareVisualization, type CompareMatrixCell, type CompareVisualizationModel } from './compare-visual-model';

function statusClass(status: CompareMatrixCell['status']) {
  return `tl-data-status tl-data-status--${status}`;
}

function Chips({ items, limit = 4 }: { items: string[]; limit?: number }) {
  if (items.length === 0) return <span className="tl-muted">无</span>;
  return (
    <span className="tl-insight-chips">
      {items.slice(0, limit).map((item) => (
        <span key={item} className="tl-insight-chip">{item}</span>
      ))}
      {items.length > limit ? <span className="tl-insight-more">+{items.length - limit}</span> : null}
    </span>
  );
}

export function CommonDiffBoard({ model }: { model: CompareVisualizationModel }) {
  const sameName = model.facets.filter((facet) => facet.availability === 'same-name');
  const noSameName = model.facets.filter((facet) => facet.availability === 'no-same-name');
  const missing = model.facets.filter((facet) => facet.availability === 'missing-profile');

  return (
    <section className="tl-card tl-insight-card" data-testid="compare-common-diff">
      <div className="tl-insight-head">
        <div>
          <p className="tl-kicker">Deterministic comparison</p>
          <h2>共性与差异</h2>
          <p>按 Mock 档案字符串精确匹配；不推断语义等价，不把“没有同名项”说成“没有共同能力”。</p>
        </div>
        <span className="tl-insight-badge">精确匹配 · Mock</span>
      </div>

      <div className="tl-common-strip">
        <div>
          <span className="tl-kicker">共同领域</span>
          <strong>{model.commonDomain}</strong>
        </div>
        <div>
          <span className="tl-kicker">同名项</span>
          <strong>{sameName.reduce((sum, facet) => sum + facet.common.length, 0)} 项</strong>
        </div>
        <div>
          <span className="tl-kicker">证据状态</span>
          <strong>{model.evidenceNote.includes('已核实') ? '含已核实来源' : 'Mock / 未核实'}</strong>
        </div>
      </div>

      {sameName.length > 0 ? (
        <div className="tl-insight-section">
          <div className="tl-insight-section-head">
            <h3>完全相同名的条目</h3>
            <span className="tl-data-status tl-data-status--mock-fact">同名 · 未核实</span>
          </div>
          {sameName.map((facet) => (
            <div key={facet.id} className="tl-insight-facet">
              <span className="tl-insight-label">{facet.label}</span>
              <Chips items={facet.common} />
            </div>
          ))}
          <p className="tl-insight-note">这些条目字符串相同，但当前来源为 Mock，不能称为“经证据支持的共同能力”。</p>
        </div>
      ) : (
        <div className="tl-insight-section">
          <div className="tl-insight-section-head">
            <h3>没有完全同名的条目</h3>
            <span className="tl-data-status tl-data-status--insufficient">不可据此判断无共同能力</span>
          </div>
          <p className="tl-insight-note">
            {noSameName.length === 0 && missing.length > 0
              ? '至少一个职业缺少完整档案，无法判断共同项。'
              : '当前 Mock 档案中没有任何字符串完全相同的技能、职责、交付物或成长路径；这不代表两个职业没有共同技能，只是现有资料无法确认。'}
          </p>
        </div>
      )}

      {missing.length > 0 ? (
        <div className="tl-insight-section tl-insight-section--muted">
          <div className="tl-insight-section-head">
            <h3>资料缺失，无法比较</h3>
            <span className="tl-data-status tl-data-status--missing-profile">缺失</span>
          </div>
          <p className="tl-insight-note">{missing.map((facet) => facet.label).join(' / ')} 缺少完整条目。</p>
        </div>
      ) : null}

      <div className="tl-unique-grid">
        {model.roles.map((role) => (
          <article key={role.roleId} className="tl-unique-role">
            <div className="tl-unique-role-head">
              <h3>{role.displayName}</h3>
              <span className="tl-muted">{role.hasProfile ? 'Mock 档案' : '仅目录'}</span>
            </div>
            {role.hasProfile ? (
              model.facets.map((facet) => (
                <div key={facet.id} className="tl-unique-facet">
                  <span className="tl-insight-label">{facet.label}独有</span>
                  <Chips items={facet.unique[role.roleId] ?? []} limit={3} />
                </div>
              ))
            ) : (
              <p className="tl-insight-note">没有完整档案，无法列出独有项。</p>
            )}
          </article>
        ))}
      </div>

      <div className="tl-insight-section">
        <div className="tl-insight-section-head">
          <h3>关键差异（按条目计数）</h3>
          <span className="tl-data-status tl-data-status--derived">派生</span>
        </div>
        <ul className="tl-diff-list">
          {model.keyDifferences.map((difference) => <li key={difference}>{difference}</li>)}
        </ul>
      </div>

      <div className="tl-gap-strip">
        <div className="tl-insight-section-head">
          <h3>资料缺口</h3>
          <span className="tl-data-status tl-data-status--unknown">待核实</span>
        </div>
        <div className="tl-gap-tags">
          {model.gaps.map((gap) => (
            <span key={gap.id} title={gap.reason}>{gap.label}</span>
          ))}
        </div>
      </div>
    </section>
  );
}

export function ComparisonMatrix({ model }: { model: CompareVisualizationModel }) {
  return (
    <section className="tl-card tl-matrix-card" data-testid="compare-matrix">
      <div className="tl-insight-head">
        <div>
          <p className="tl-kicker">Multi-dimensional matrix</p>
          <h2>多维比较矩阵</h2>
          <p>事实、Mock 档案、待核实与数据不足分列标注；没有可靠数据时不绘制图表。</p>
        </div>
        <div className="tl-matrix-legend">
          <span className="tl-data-status tl-data-status--mock-fact">Mock 档案</span>
          <span className="tl-data-status tl-data-status--derived">派生</span>
          <span className="tl-data-status tl-data-status--insufficient">数据不足</span>
          <span className="tl-data-status tl-data-status--unknown">待核实</span>
        </div>
      </div>

      <div className="tl-matrix-scroll">
        <table className="tl-compare-matrix">
          <thead>
            <tr>
              <th scope="col">维度</th>
              {model.roles.map((role) => <th key={role.roleId} scope="col">{role.displayName}</th>)}
            </tr>
          </thead>
          <tbody>
            {model.matrix.map((row) => (
              <tr key={row.id}>
                <th scope="row">
                  <strong>{row.label}</strong>
                  <span>{row.description}</span>
                </th>
                {row.cells.map((cell) => (
                  <td key={cell.roleId} className={`tl-matrix-cell tl-matrix-cell--${cell.status}`} title={cell.note}>
                    <span className={statusClass(cell.status)}>{cell.statusLabel}</span>
                    {cell.values.length > 2 ? (
                      <details>
                        <summary>{cell.values[0]} <span>+{cell.values.length - 1}</span></summary>
                        <ul>{cell.values.map((value) => <li key={value}>{value}</li>)}</ul>
                      </details>
                    ) : cell.values.length === 1 && cell.values[0] === '待核实' ? null : (
                      <div className="tl-matrix-values">{cell.values.map((value) => <span key={value}>{value}</span>)}</div>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="tl-insight-note">薪资、稳定性、强度、入行门槛、创作空间和地点机会当前没有可靠同口径数据；矩阵保留这些空白，不补 0，也不生成评分。</p>
    </section>
  );
}

export function EvidenceCoverage({ model }: { model: CompareVisualizationModel }) {
  return (
    <section className="tl-card tl-evidence-card" data-testid="compare-evidence">
      <div className="tl-insight-head">
        <div>
          <p className="tl-kicker">Evidence coverage</p>
          <h2>证据覆盖与缺口</h2>
          <p>{model.evidenceNote}</p>
        </div>
        <span className="tl-data-status tl-data-status--insufficient">未核实</span>
      </div>
      <div className="tl-evidence-grid">
        {model.evidence.map((entry) => (
          <article key={entry.roleId} className="tl-evidence-role">
            <div className="tl-insight-section-head">
              <h3>{entry.displayName}</h3>
              <span className={statusClass(entry.hasProfile ? 'mock-fact' : 'missing-profile')}>
                {entry.hasProfile ? entry.dataStatus : '无档案'}
              </span>
            </div>
            <dl>
              <div><dt>来源</dt><dd>{entry.sourceCount} 个</dd></div>
              <div><dt>reviewStatus</dt><dd>{entry.reviewStatus}</dd></div>
              <div><dt>来源摘要</dt><dd>{entry.sourceLabels.join('；') || '无'}</dd></div>
              <div><dt>缺失</dt><dd>{entry.missing.length ? entry.missing.join(' / ') : '未发现结构性缺失'}</dd></div>
            </dl>
          </article>
        ))}
      </div>
    </section>
  );
}

export function CompareInsight({ roleIds }: { roleIds: string[] }) {
  const model = useMemo(() => buildCompareVisualization(roleIds), [roleIds.join(',')]);
  if (model.roles.length < 2) {
    return (
      <section className="tl-card tl-insight-empty" data-testid="compare-common-diff">
        <p className="tl-kicker">Deterministic comparison</p>
        <h2>选择至少 2 个职业后生成共性与差异板</h2>
        <p>确定性对比只使用当前 Mock 档案；没有完整档案的条目会明确标为资料缺失。</p>
      </section>
    );
  }
  return (
    <div className="tl-compare-insight" data-schema-version={model.schemaVersion}>
      <CommonDiffBoard model={model} />
      <ComparisonMatrix model={model} />
      <EvidenceCoverage model={model} />
    </div>
  );
}
