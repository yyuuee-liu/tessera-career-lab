import { useEffect } from 'react';
import { getRole } from '@tessera/career-data';
import {
  CHINA_DATA_SOURCES,
  CHINA_OCCUPATION_MAPPINGS,
  CHINA_SALARY_BENCHMARKS,
  getChinaSource,
} from '@tessera/career-data';
import { useJds } from './JdProvider';

export function DataSourceDrawer({ open, onClose }: { open: boolean; onClose(): void }) {
  const { records, openImport } = useJds();
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);
  if (!open) return null;

  return (
    <div className="tl-jd-layer" role="presentation" onMouseDown={onClose}>
      <section className="tl-jd-card tl-source-card" role="dialog" aria-modal="true" aria-label="中国职业数据来源" onMouseDown={(event) => event.stopPropagation()}>
        <div className="tl-jd-head">
          <div>
            <p className="tl-kicker">China data registry</p>
            <h2>数据来源与映射</h2>
            <p>先登记来源和适用边界，再用于图表。代理映射不等于目标岗位事实。</p>
          </div>
          <button type="button" className="tl-icon-button" onClick={onClose} aria-label="关闭数据来源">×</button>
        </div>

        <div className="tl-source-list">
          {CHINA_DATA_SOURCES.map((source) => (
            <article key={source.sourceId} className={`tl-source-item ${source.status === 'deferred' ? 'is-deferred' : ''}`}>
              <div className="tl-source-head">
                <h3>{source.label}</h3>
                <span className={source.status === 'registered' ? 'tl-data-status tl-data-status--derived' : 'tl-data-status tl-data-status--unknown'}>
                  {source.status === 'registered' ? '已登记' : '暂缓'}
                </span>
              </div>
              <p>{source.publisher} · {source.region} · {source.observedPeriod}</p>
              <dl>
                <div><dt>粒度</dt><dd>{source.granularity}</dd></div>
                <div><dt>访问</dt><dd>{source.access}</dd></div>
                <div><dt>许可边界</dt><dd>{source.license}</dd></div>
                <div><dt>说明</dt><dd>{source.note}</dd></div>
              </dl>
              <a href={source.url} target="_blank" rel="noreferrer">查看官方来源 ↗</a>
            </article>
          ))}
        </div>

        <div className="tl-source-section">
          <div className="tl-insight-section-head">
            <h3>目标岗位代理映射</h3>
            <span className="tl-data-status tl-data-status--insufficient">代理，不是真实岗位薪资</span>
          </div>
          <div className="tl-source-mappings">
            {CHINA_OCCUPATION_MAPPINGS.map((mapping) => {
              const salary = CHINA_SALARY_BENCHMARKS.find((entry) => entry.roleId === mapping.roleId);
              return (
                <div key={mapping.roleId}>
                  <strong>{getRole(mapping.roleId)?.displayName ?? mapping.roleId}</strong>
                  <span>→ {mapping.occupationName}</span>
                  <span>职业编码待核对</span>
                  <span className={`tl-confidence tl-confidence--${mapping.confidence}`}>{mapping.confidence === 'medium' ? '中等置信' : '低置信'} · {Math.round(mapping.confidenceScore * 100)}%</span>
                  <p>{mapping.rationale}</p>
                  <small>{mapping.limitation}</small>
                  {salary ? <small>已登记深圳薪资分位；仅可用于代理职业参考，待 Step 3 接入图表。</small> : null}
                </div>
              );
            })}
          </div>
        </div>

        <div className="tl-source-section">
          <div className="tl-insight-section-head">
            <h3>用户 JD 数据层</h3>
            <span className="tl-data-status tl-data-status--mock-fact">本地保存</span>
          </div>
          <p className="tl-source-note">已保存 {records.length}/4 份 JD。每份 JD 都保留原文、来源和字段确认；单份 JD 不代表整个职业市场。</p>
          <button type="button" className="tl-button tl-button--dark" onClick={() => { onClose(); openImport(); }}>导入 JD</button>
        </div>

        <div className="tl-source-section">
          <div className="tl-insight-section-head">
            <h3>本阶段未接入</h3>
            <span className="tl-data-status tl-data-status--unknown">暂缓</span>
          </div>
          <ul className="tl-source-deferred">
            <li><strong>北京季度薪酬</strong>：查询系统可读，未发现批量导出/公开 API；映射表需向发布机构确认。</li>
            <li><strong>中国公共招聘网/就业在线</strong>：无公开 API；公共招聘网站声明限制商业转载，就业在线 robots 全部 Disallow；不做采集。</li>
            <li><strong>企业官网 JD</strong>：页面动态、无公开 API；仅支持用户手动粘贴或正式授权。</li>
            <li><strong>O*NET</strong>：仅保留为可选国际参考，不作为中国核心比较数据。</li>
          </ul>
        </div>

        <p className="tl-source-footnote">
          数据注册表版本：source registry v1。{CHINA_DATA_SOURCES.find((source) => source.sourceId === 'src-sz-2025-wage') ? `深圳来源：${getChinaSource('src-sz-2025-wage')?.publisher}。` : ''}
        </p>
      </section>
    </div>
  );
}
