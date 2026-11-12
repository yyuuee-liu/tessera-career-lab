import { useEffect, useState } from 'react';
import {
  ONBOARDING_STEPS,
  PROFILE_OPTIONS,
  mergeProfile,
  type ProfilePatch,
  type UserProfile,
} from '@tessera/user-profile';
import { useProfile } from './ProfileProvider';

function splitList(value: string): string[] {
  return value
    .split(/[,，、]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function joinList(values: string[]): string {
  return values.join('、');
}

export function OnboardingSheet() {
  const { profile, replaceProfile, onboardingOpen, closeOnboarding } = useProfile();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<UserProfile>(profile);

  useEffect(() => {
    if (onboardingOpen) {
      setDraft(profile);
      setStep(0);
    }
  }, [onboardingOpen, profile]);

  if (!onboardingOpen) return null;

  const definition = ONBOARDING_STEPS[step];
  const isLast = step === ONBOARDING_STEPS.length - 1;

  function patch(update: ProfilePatch) {
    setDraft((current) => mergeProfile(current, update));
  }

  function commitAndClose() {
    replaceProfile(draft);
    closeOnboarding();
  }

  function next() {
    if (isLast) commitAndClose();
    else setStep((value) => value + 1);
  }

  return (
    <div className="tl-onboarding-layer" role="presentation" onMouseDown={commitAndClose}>
      <aside
        className="tl-onboarding"
        role="dialog"
        aria-modal="true"
        aria-label="建立职业档案"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="tl-onboarding-head">
          <div>
            <p className="tl-kicker">My Profile · 可跳过</p>
            <h2>建立职业档案</h2>
          </div>
          <button type="button" className="tl-icon-button" onClick={commitAndClose} aria-label="关闭建档">
            ×
          </button>
        </div>

        <div className="tl-onboarding-progress">
          {ONBOARDING_STEPS.map((entry, index) => (
            <span key={entry.id} className={index <= step ? 'is-filled' : ''} />
          ))}
        </div>

        <div className="tl-onboarding-body">
          <p className="tl-kicker">
            第 {step + 1} / {ONBOARDING_STEPS.length} 步
          </p>
          <h3>{definition.title}</h3>
          <p className="tl-onboarding-hint">{definition.hint}</p>

          {definition.id === 'stage' ? (
            <div className="tl-option-grid">
              {PROFILE_OPTIONS.stages.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={`tl-option ${draft.currentStage === option.value ? 'is-selected' : ''}`}
                  onClick={() => patch({ currentStage: option.value as UserProfile['currentStage'] })}
                >
                  {option.label}
                </button>
              ))}
            </div>
          ) : null}

          {definition.id === 'education' ? (
            <div className="tl-form-grid">
              <label className="tl-field">
                <span>学历</span>
                <input
                  value={draft.education.level}
                  onChange={(event) =>
                    patch({ education: { ...draft.education, level: event.target.value } })
                  }
                  placeholder="例如：本科 / 硕士"
                />
              </label>
              <label className="tl-field">
                <span>专业 / 领域</span>
                <input
                  value={draft.education.field}
                  onChange={(event) =>
                    patch({ education: { ...draft.education, field: event.target.value } })
                  }
                  placeholder="例如：视觉传达 / 计算机"
                />
              </label>
            </div>
          ) : null}

          {definition.id === 'background' ? (
            <div className="tl-form-grid">
              <label className="tl-field tl-field--wide">
                <span>当前 / 过去的角色</span>
                <input
                  value={draft.background.currentRole}
                  onChange={(event) =>
                    patch({ background: { ...draft.background, currentRole: event.target.value } })
                  }
                  placeholder="例如：品牌设计师 / 学生"
                />
              </label>
              <label className="tl-field">
                <span>经验领域</span>
                <input
                  value={joinList(draft.background.experienceAreas)}
                  onChange={(event) =>
                    patch({
                      background: {
                        ...draft.background,
                        experienceAreas: splitList(event.target.value),
                      },
                    })
                  }
                  placeholder="用顿号或逗号分隔"
                />
              </label>
              <label className="tl-field">
                <span>已有技能</span>
                <input
                  value={joinList(draft.background.skills)}
                  onChange={(event) =>
                    patch({ background: { ...draft.background, skills: splitList(event.target.value) } })
                  }
                  placeholder="例如：Figma、SQL、写作"
                />
              </label>
            </div>
          ) : null}

          {definition.id === 'goals' ? (
            <div>
              <div className="tl-option-grid">
                {PROFILE_OPTIONS.directions
                  .filter((direction) => direction !== '还不确定')
                  .map((direction) => {
                    const selected = draft.goals.directions.includes(direction);
                    return (
                      <button
                        key={direction}
                        type="button"
                        className={`tl-option ${selected ? 'is-selected' : ''}`}
                        onClick={() =>
                          patch({
                            goals: {
                              ...draft.goals,
                              directions: selected
                                ? draft.goals.directions.filter((item) => item !== direction)
                                : [...draft.goals.directions, direction],
                              uncertain: false,
                            },
                          })
                        }
                      >
                        {direction}
                      </button>
                    );
                  })}
              </div>
              <label className="tl-check-row">
                <input
                  type="checkbox"
                  checked={draft.goals.uncertain}
                  onChange={(event) =>
                    patch({
                      goals: {
                        ...draft.goals,
                        uncertain: event.target.checked,
                        directions: event.target.checked ? [] : draft.goals.directions,
                      },
                    })
                  }
                />
                我还不确定，先看看不同方向
              </label>
            </div>
          ) : null}

          {definition.id === 'location' ? (
            <div className="tl-form-grid">
              <label className="tl-field">
                <span>期望城市</span>
                <input
                  value={joinList(draft.location.cities)}
                  onChange={(event) =>
                    patch({ location: { ...draft.location, cities: splitList(event.target.value) } })
                  }
                  placeholder="例如：上海、杭州"
                />
              </label>
              <label className="tl-check-row tl-check-row--inline">
                <input
                  type="checkbox"
                  checked={draft.location.remote}
                  onChange={(event) =>
                    patch({ location: { ...draft.location, remote: event.target.checked } })
                  }
                />
                接受远程
              </label>
              <label className="tl-field">
                <span>工作方式</span>
                <select
                  value={draft.preferences.workStyle}
                  onChange={(event) =>
                    patch({ preferences: { ...draft.preferences, workStyle: event.target.value } })
                  }
                >
                  <option value="">暂不选择</option>
                  {PROFILE_OPTIONS.workStyles.map((value) => (
                    <option key={value} value={value}>{value}</option>
                  ))}
                </select>
              </label>
              <label className="tl-field">
                <span>更看重的内容</span>
                <select
                  value={draft.preferences.contentFocus}
                  onChange={(event) =>
                    patch({ preferences: { ...draft.preferences, contentFocus: event.target.value } })
                  }
                >
                  <option value="">暂不选择</option>
                  {PROFILE_OPTIONS.contentFocus.map((value) => (
                    <option key={value} value={value}>{value}</option>
                  ))}
                </select>
              </label>
              <label className="tl-field">
                <span>学习投入</span>
                <select
                  value={draft.preferences.learningInvestment}
                  onChange={(event) =>
                    patch({
                      preferences: { ...draft.preferences, learningInvestment: event.target.value },
                    })
                  }
                >
                  <option value="">暂不选择</option>
                  {PROFILE_OPTIONS.learningInvestment.map((value) => (
                    <option key={value} value={value}>{value}</option>
                  ))}
                </select>
              </label>
              <label className="tl-field">
                <span>收入重视程度</span>
                <select
                  value={draft.preferences.incomeImportance}
                  onChange={(event) =>
                    patch({
                      preferences: { ...draft.preferences, incomeImportance: event.target.value },
                    })
                  }
                >
                  <option value="">暂不选择</option>
                  {PROFILE_OPTIONS.incomeImportance.map((value) => (
                    <option key={value} value={value}>{value}</option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}
        </div>

        <div className="tl-onboarding-footer">
          <button type="button" className="tl-text-button" onClick={commitAndClose}>
            稍后完善
          </button>
          <div className="tl-onboarding-actions">
            <button type="button" className="tl-button tl-button--quiet" onClick={next}>
              跳过本步
            </button>
            <button type="button" className="tl-button tl-button--dark" onClick={next}>
              {isLast ? '完成' : '继续'}
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
