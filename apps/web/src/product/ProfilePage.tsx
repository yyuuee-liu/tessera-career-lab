import { useEffect, useState } from 'react';
import {
  CURRENT_STAGE_LABELS,
  PROFILE_OPTIONS,
  createEmptyProfile,
  mergeProfile,
  type ProfilePatch,
  type UserProfile,
} from '@tessera/user-profile';
import { useProfile } from './ProfileProvider';

function splitList(value: string): string[] {
  return value.split(/[,，、]/).map((item) => item.trim()).filter(Boolean);
}

function joinList(values: string[]): string {
  return values.join('、');
}

export function ProfilePage() {
  const { profile, updateProfile, clearProfile, openOnboarding } = useProfile();
  const [draft, setDraft] = useState<UserProfile>(profile);
  const [saved, setSaved] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    setDraft(profile);
  }, [profile]);

  function patch(update: ProfilePatch) {
    setSaved(false);
    setDraft((current) => mergeProfile(current, update));
  }

  function save() {
    updateProfile({
      currentStage: draft.currentStage,
      education: draft.education,
      background: draft.background,
      goals: draft.goals,
      location: draft.location,
      preferences: draft.preferences,
    });
    setSaved(true);
  }

  function clearGroup(group: 'education' | 'background' | 'goals' | 'location' | 'preferences') {
    if (group === 'education') patch({ education: { level: '', field: '' } });
    if (group === 'background') {
      patch({ background: { currentRole: '', experienceAreas: [], skills: [] } });
    }
    if (group === 'goals') patch({ goals: { directions: [], targetRoleIds: [], uncertain: false } });
    if (group === 'location') patch({ location: { cities: [], remote: false } });
    if (group === 'preferences') {
      patch({
        preferences: {
          workStyle: '',
          contentFocus: '',
          learningInvestment: '',
          incomeImportance: '',
        },
      });
    }
  }

  return (
    <main className="tl-profile-page">
      <div className="tl-profile-head">
        <div>
          <p className="tl-kicker">My Profile · 与 Workspace 独立</p>
          <h1>我的职业档案</h1>
          <p>
            这里记录你的背景、目标和默认偏好。它不会自动修改当前任务；你可以随时清空任何一组信息。
          </p>
        </div>
        <div className="tl-profile-actions">
          <span className={`tl-profile-completeness tl-profile-completeness--${draft.completeness}`}>
            {draft.completeness === 'empty'
              ? '尚未填写'
              : draft.completeness === 'partial'
                ? '部分完善'
                : '已完善'}
          </span>
          <button type="button" className="tl-button tl-button--quiet" onClick={openOnboarding}>
            重新走建档引导
          </button>
        </div>
      </div>

      <div className="tl-profile-grid">
        <section className="tl-card tl-profile-section">
          <div className="tl-profile-section-head">
            <div>
              <p className="tl-kicker">Background</p>
              <h2>当前阶段与已有背景</h2>
            </div>
            <div className="tl-profile-clear-actions">
              <button type="button" className="tl-text-button" onClick={() => clearGroup('education')}>
                清空教育
              </button>
              <button type="button" className="tl-text-button" onClick={() => clearGroup('background')}>
                清空背景
              </button>
            </div>
          </div>

          <label className="tl-field">
            <span>当前阶段</span>
            <select
              value={draft.currentStage}
              onChange={(event) => patch({ currentStage: event.target.value as UserProfile['currentStage'] })}
            >
              <option value="">暂不选择</option>
              {PROFILE_OPTIONS.stages.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>

          <div className="tl-form-grid">
            <label className="tl-field">
              <span>学历</span>
              <input
                value={draft.education.level}
                onChange={(event) => patch({ education: { ...draft.education, level: event.target.value } })}
                placeholder="本科 / 硕士 / 其他"
              />
            </label>
            <label className="tl-field">
              <span>专业 / 领域</span>
              <input
                value={draft.education.field}
                onChange={(event) => patch({ education: { ...draft.education, field: event.target.value } })}
                placeholder="例如：视觉传达"
              />
            </label>
            <label className="tl-field tl-field--wide">
              <span>当前 / 过去的角色</span>
              <input
                value={draft.background.currentRole}
                onChange={(event) =>
                  patch({ background: { ...draft.background, currentRole: event.target.value } })
                }
                placeholder="例如：品牌设计师"
              />
            </label>
            <label className="tl-field">
              <span>经验领域</span>
              <input
                value={joinList(draft.background.experienceAreas)}
                onChange={(event) =>
                  patch({ background: { ...draft.background, experienceAreas: splitList(event.target.value) } })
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
                placeholder="例如：Figma、SQL"
              />
            </label>
          </div>
        </section>

        <section className="tl-card tl-profile-section">
          <div className="tl-profile-section-head">
            <div>
              <p className="tl-kicker">Goals</p>
              <h2>未来目标</h2>
            </div>
            <button type="button" className="tl-text-button" onClick={() => clearGroup('goals')}>
              清空此组
            </button>
          </div>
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
            我还不确定
          </label>
          <p className="tl-meta-note">目标不会自动成为当前任务的目标职业。</p>
        </section>

        <section className="tl-card tl-profile-section">
          <div className="tl-profile-section-head">
            <div>
              <p className="tl-kicker">Location & defaults</p>
              <h2>地点与默认偏好</h2>
            </div>
            <button type="button" className="tl-text-button" onClick={() => clearGroup('location')}>
              清空此组
            </button>
          </div>
          <div className="tl-form-grid">
            <label className="tl-field">
              <span>期望城市</span>
              <input
                value={joinList(draft.location.cities)}
                onChange={(event) => patch({ location: { ...draft.location, cities: splitList(event.target.value) } })}
                placeholder="上海、杭州"
              />
            </label>
            <label className="tl-check-row tl-check-row--inline">
              <input
                type="checkbox"
                checked={draft.location.remote}
                onChange={(event) => patch({ location: { ...draft.location, remote: event.target.checked } })}
              />
              接受远程
            </label>
            <label className="tl-field">
              <span>默认工作方式</span>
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
              <span>最看重的内容</span>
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
                  patch({ preferences: { ...draft.preferences, learningInvestment: event.target.value } })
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
                  patch({ preferences: { ...draft.preferences, incomeImportance: event.target.value } })
                }
              >
                <option value="">暂不选择</option>
                {PROFILE_OPTIONS.incomeImportance.map((value) => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            </label>
          </div>
          <p className="tl-meta-note">
            当前阶段：{CURRENT_STAGE_LABELS[draft.currentStage] ?? '未填写'}。这些偏好只是默认值，任务内可以覆盖。
          </p>
        </section>
      </div>

      <div className="tl-profile-footer">
        <button type="button" className="tl-button tl-button--quiet" onClick={() => setConfirmClear(true)}>
          清空整个档案
        </button>
        <div className="tl-inline-actions">
          {saved ? <span className="tl-saved-note">已保存</span> : null}
          <button type="button" className="tl-button tl-button--dark" onClick={save}>
            保存档案
          </button>
        </div>
      </div>

      {confirmClear ? (
        <div className="tl-confirm-layer" role="presentation" onMouseDown={() => setConfirmClear(false)}>
          <div className="tl-confirm-card" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
            <p className="tl-kicker">Clear Profile</p>
            <h2>清空整个职业档案？</h2>
            <p>只会清空 My Profile；Workspace 中的职业、比较、决策依据和准备进度不会受影响。</p>
            <div className="tl-inline-actions">
              <button type="button" className="tl-button tl-button--quiet" onClick={() => setConfirmClear(false)}>
                取消
              </button>
              <button
                type="button"
                className="tl-button tl-button--danger"
                onClick={() => {
                  clearProfile();
                  setDraft(createEmptyProfile());
                  setConfirmClear(false);
                  setSaved(false);
                }}
              >
                清空档案
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
