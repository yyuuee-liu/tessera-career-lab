import { useEffect, useState } from 'react';
import { getRole, listRoles } from '@tessera/career-data';
import type { JdExtractionFields } from '@tessera/protocol';
import { extractJd } from '../lib/api';
import { useJds } from './JdProvider';
import { makeJdId, cloneFields, type JdRecord } from './jd-model';
import { useWorkspace } from './workspace-context';

const EMPTY: JdExtractionFields = {
  title: null,
  company: null,
  city: null,
  salaryText: null,
  education: null,
  experience: null,
  workMode: null,
  responsibilities: [],
  skills: [],
};

export function JdImportDrawer() {
  const { mode, liveConfigured } = useWorkspace();
  const { records, addRecord, removeRecord, isImportOpen, closeImport } = useJds();
  const [text, setText] = useState('');
  const [sourceLabel, setSourceLabel] = useState('用户粘贴');
  const [sourceUrl, setSourceUrl] = useState('');
  const [extractionMode, setExtractionMode] = useState<'mock' | 'live'>(mode === 'live' && liveConfigured ? 'live' : 'mock');
  const [fields, setFields] = useState<JdExtractionFields>(EMPTY);
  const [mappedRoleId, setMappedRoleId] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<'paste' | 'review'>('paste');

  useEffect(() => {
    if (!isImportOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeImport();
    };
    window.addEventListener('keydown', onKeyDown);
    setStep('paste');
    setText('');
    setSourceLabel('用户粘贴');
    setSourceUrl('');
    setFields(EMPTY);
    setMappedRoleId('');
    setWarnings([]);
    setError(null);
    setExtractionMode(mode === 'live' && liveConfigured ? 'live' : 'mock');
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isImportOpen, closeImport, liveConfigured, mode]);

  if (!isImportOpen) return null;
  const full = records.length >= 4;

  async function runExtraction() {
    if (text.trim().length < 30) {
      setError('请至少粘贴 30 个字符的 JD 原文。');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await extractJd({ text: text.trim(), mode: extractionMode, sourceLabel, sourceUrl });
      setFields({ ...EMPTY, ...response.extraction });
      setWarnings(response.meta.validationWarnings);
      setStep('review');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '抽取失败。');
    } finally {
      setBusy(false);
    }
  }

  function save() {
    if (full) {
      setError('最多保存 4 份 JD。请先删除一份。');
      return;
    }
    const now = new Date().toISOString();
    const record: JdRecord = {
      id: makeJdId(),
      sourceLabel: sourceLabel.trim() || '用户粘贴',
      sourceUrl: sourceUrl.trim() || null,
      rawText: text.trim(),
      fields: cloneFields(fields),
      extractionMode,
      extractionModel: extractionMode === 'live' ? 'deepseek' : 'mock-jd-extractor',
      mappedRoleId: mappedRoleId || null,
      confirmedAt: now,
      createdAt: now,
      updatedAt: now,
    };
    if (!addRecord(record)) {
      setError('最多保存 4 份 JD。请先删除一份。');
      return;
    }
    closeImport();
  }

  function updateField<K extends keyof JdExtractionFields>(key: K, value: JdExtractionFields[K]) {
    setFields((current) => ({ ...current, [key]: value }));
  }

  function listValue(value: string) {
    return value.split(/\n|；|;/).map((entry) => entry.trim()).filter(Boolean);
  }

  return (
    <div className="tl-jd-layer" role="presentation" onMouseDown={closeImport}>
      <section className="tl-jd-card" role="dialog" aria-modal="true" aria-label="导入真实 JD" onMouseDown={(event) => event.stopPropagation()}>
        <div className="tl-jd-head">
          <div>
            <p className="tl-kicker">Real JD import</p>
            <h2>导入真实 JD</h2>
            <p>粘贴 1–4 份 JD。字段先抽取，再由你确认和纠错；单份 JD 只代表这个岗位样本，不代表整个职业市场。</p>
          </div>
          <button type="button" className="tl-icon-button" onClick={closeImport} aria-label="关闭 JD 导入">×</button>
        </div>

        {full ? (
          <p className="tl-jd-note">已保存 4 份 JD。请先删除一份再导入。</p>
        ) : step === 'paste' ? (
          <>
            <label className="tl-jd-label">
              JD 原文
              <textarea
                className="tl-jd-textarea"
                rows={9}
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder="粘贴岗位职责、任职要求、城市、薪资原文等。"
              />
            </label>
            <div className="tl-jd-grid">
              <label className="tl-jd-label">
                来源
                <input value={sourceLabel} onChange={(event) => setSourceLabel(event.target.value)} placeholder="如：BOSS 直聘 / 公司官网" />
              </label>
              <label className="tl-jd-label">
                来源链接（可选）
                <input value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)} placeholder="https://" />
              </label>
            </div>
            <div className="tl-jd-grid">
              <label className="tl-jd-label">
                抽取方式
                <select value={extractionMode} onChange={(event) => setExtractionMode(event.target.value as 'mock' | 'live')}>
                  <option value="mock">Mock 规则抽取（不调用模型）</option>
                  <option value="live" disabled={!liveConfigured}>Live 结构化抽取（DeepSeek）</option>
                </select>
              </label>
              <div className="tl-jd-note">
                只抽取原文信息，不生成薪资、稳定性、匹配度或职业评分。{!liveConfigured ? ' Live 未配置。' : ''}
              </div>
            </div>
            {error ? <p className="tl-jd-error">{error}</p> : null}
            <div className="tl-jd-actions">
              <span className="tl-jd-count">已保存 {records.length}/4</span>
              <button type="button" className="tl-button tl-button--dark" disabled={busy} onClick={() => void runExtraction()}>
                {busy ? '抽取中…' : '抽取字段'}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="tl-jd-note">请核对字段。未在原文中出现的字段请保持空白或填写“未识别”，不要补造。</p>
            {warnings.length > 0 ? (
              <ul className="tl-jd-warnings">{warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
            ) : null}
            <div className="tl-jd-grid">
              <label className="tl-jd-label">岗位名称<input value={fields.title ?? ''} onChange={(event) => updateField('title', event.target.value || null)} /></label>
              <label className="tl-jd-label">公司<input value={fields.company ?? ''} onChange={(event) => updateField('company', event.target.value || null)} /></label>
              <label className="tl-jd-label">城市<input value={fields.city ?? ''} onChange={(event) => updateField('city', event.target.value || null)} /></label>
              <label className="tl-jd-label">薪资原文<input value={fields.salaryText ?? ''} onChange={(event) => updateField('salaryText', event.target.value || null)} placeholder="只保留原文，不换算" /></label>
              <label className="tl-jd-label">学历<input value={fields.education ?? ''} onChange={(event) => updateField('education', event.target.value || null)} /></label>
              <label className="tl-jd-label">经验<input value={fields.experience ?? ''} onChange={(event) => updateField('experience', event.target.value || null)} /></label>
              <label className="tl-jd-label">工作方式<input value={fields.workMode ?? ''} onChange={(event) => updateField('workMode', event.target.value || null)} /></label>
              <label className="tl-jd-label">
                映射到目录职业
                <select value={mappedRoleId} onChange={(event) => setMappedRoleId(event.target.value)}>
                  <option value="">暂不映射</option>
                  {listRoles().map((role) => <option key={role.roleId} value={role.roleId}>{role.displayName}</option>)}
                </select>
              </label>
            </div>
            <label className="tl-jd-label">
              职责（每行一条）
              <textarea rows={4} value={fields.responsibilities.join('\n')} onChange={(event) => updateField('responsibilities', listValue(event.target.value))} />
            </label>
            <label className="tl-jd-label">
              技能（每行一条）
              <textarea rows={3} value={fields.skills.join('\n')} onChange={(event) => updateField('skills', listValue(event.target.value))} />
            </label>
            <div className="tl-jd-boundary">
              个人确认后保存。该记录是单条 JD 样本；不会生成薪资、稳定性、匹配度或职业评分，也不会自动改写职业目录、Profile 或其他 JD。
            </div>
            {error ? <p className="tl-jd-error">{error}</p> : null}
            <div className="tl-jd-actions">
              <button type="button" className="tl-text-button" onClick={() => setStep('paste')}>返回修改原文</button>
              <button type="button" className="tl-button tl-button--dark" onClick={save}>确认并保存</button>
            </div>
          </>
        )}

        {records.length > 0 ? (
          <div className="tl-jd-saved">
            <div className="tl-insight-section-head">
              <h3>已保存 JD</h3>
              <span className="tl-data-status tl-data-status--mock-fact">用户确认</span>
            </div>
            <ul>
              {records.map((record) => (
                <li key={record.id}>
                  <div>
                    <strong>{record.fields.title || '未命名 JD'}</strong>
                    <span>{record.fields.company || '未填写公司'} · {record.fields.city || '未填写城市'} · {record.mappedRoleId ? getRole(record.mappedRoleId)?.displayName ?? record.mappedRoleId : '未映射职业'}</span>
                    <span>{record.extractionMode === 'live' ? 'Live 抽取' : 'Mock 规则抽取'} · {record.fields.skills.length} 项技能 · {record.sourceLabel}</span>
                  </div>
                  <button type="button" className="tl-text-button" onClick={() => removeRecord(record.id)}>删除</button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
    </div>
  );
}
