import { z } from 'zod';

export const CURRENT_STAGES = [
  'student',
  'graduate',
  'early-career',
  'career-changer',
  'exploring',
  '',
] as const;

export const CURRENT_STAGE_LABELS: Record<string, string> = {
  student: '在校学生',
  graduate: '应届毕业生',
  'early-career': '工作 1–3 年',
  'career-changer': '转岗中',
  exploring: '还在探索',
  '': '未填写',
};

export const PROFILE_COMPLETENESS = ['empty', 'partial', 'complete'] as const;
export type ProfileCompleteness = (typeof PROFILE_COMPLETENESS)[number];

export const userProfileSchema = z
  .object({
    schemaVersion: z.literal(1),
    currentStage: z.enum(CURRENT_STAGES),
    education: z.object({
      level: z.string(),
      field: z.string(),
    }),
    background: z.object({
      currentRole: z.string(),
      experienceAreas: z.array(z.string()),
      skills: z.array(z.string()),
    }),
    goals: z.object({
      directions: z.array(z.string()),
      targetRoleIds: z.array(z.string()),
      uncertain: z.boolean(),
    }),
    location: z.object({
      cities: z.array(z.string()),
      remote: z.boolean(),
    }),
    preferences: z.object({
      workStyle: z.string(),
      contentFocus: z.string(),
      learningInvestment: z.string(),
      incomeImportance: z.string(),
    }),
    completeness: z.enum(PROFILE_COMPLETENESS),
    updatedAt: z.string(),
  })
  .strict();

export type UserProfile = z.infer<typeof userProfileSchema>;

export const PROFILE_STORAGE_KEY = 'tessera.career-lab.profile.v1';

export function createEmptyProfile(now: string = new Date().toISOString()): UserProfile {
  return {
    schemaVersion: 1,
    currentStage: '',
    education: { level: '', field: '' },
    background: { currentRole: '', experienceAreas: [], skills: [] },
    goals: { directions: [], targetRoleIds: [], uncertain: false },
    location: { cities: [], remote: false },
    preferences: {
      workStyle: '',
      contentFocus: '',
      learningInvestment: '',
      incomeImportance: '',
    },
    completeness: 'empty',
    updatedAt: now,
  };
}

function hasText(value: string): boolean {
  return value.trim().length > 0;
}

export function calculateCompleteness(profile: UserProfile): ProfileCompleteness {
  const groups = [
    Boolean(profile.currentStage),
    hasText(profile.education.level) || hasText(profile.education.field),
    hasText(profile.background.currentRole) ||
      profile.background.experienceAreas.length > 0 ||
      profile.background.skills.length > 0,
    profile.goals.directions.length > 0 ||
      profile.goals.targetRoleIds.length > 0 ||
      profile.goals.uncertain,
    profile.location.cities.length > 0 || profile.location.remote,
    hasText(profile.preferences.workStyle) ||
      hasText(profile.preferences.contentFocus) ||
      hasText(profile.preferences.learningInvestment) ||
      hasText(profile.preferences.incomeImportance),
  ];
  const filled = groups.filter(Boolean).length;
  if (filled === 0) return 'empty';
  if (filled >= 5) return 'complete';
  return 'partial';
}

export function withCompleteness(profile: UserProfile, now = new Date().toISOString()): UserProfile {
  return { ...profile, completeness: calculateCompleteness(profile), updatedAt: now };
}

export type ProfilePatch = {
  [K in keyof Omit<UserProfile, 'schemaVersion' | 'completeness' | 'updatedAt'>]?:
    Partial<UserProfile[K]> | UserProfile[K];
};

export function mergeProfile(
  profile: UserProfile,
  patch: ProfilePatch,
  now = new Date().toISOString(),
): UserProfile {
  const next: UserProfile = {
    ...profile,
    ...patch,
    education: { ...profile.education, ...(patch.education ?? {}) },
    background: { ...profile.background, ...(patch.background ?? {}) },
    goals: { ...profile.goals, ...(patch.goals ?? {}) },
    location: { ...profile.location, ...(patch.location ?? {}) },
    preferences: { ...profile.preferences, ...(patch.preferences ?? {}) },
    schemaVersion: 1,
    updatedAt: now,
  };
  return withCompleteness(next, now);
}

export function loadProfile(storage: Pick<Storage, 'getItem'>): UserProfile | null {
  const raw = storage.getItem(PROFILE_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    const result = userProfileSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function saveProfile(storage: Pick<Storage, 'setItem'>, profile: UserProfile): void {
  storage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
}

export function hasProfile(profile: UserProfile | null): boolean {
  return Boolean(profile && profile.completeness !== 'empty');
}

export interface ProfileSummary {
  completeness: ProfileCompleteness;
  currentStage: string;
  education: { level: string; field: string };
  background: { currentRole: string; experienceAreas: string[]; skills: string[] };
  goals: { directions: string[]; targetRoleIds: string[]; uncertain: boolean };
  location: { cities: string[]; remote: boolean };
  preferences: UserProfile['preferences'];
  updatedAt: string;
}

export function summarizeProfile(profile: UserProfile): ProfileSummary {
  return {
    completeness: profile.completeness,
    currentStage: profile.currentStage,
    education: profile.education,
    background: profile.background,
    goals: profile.goals,
    location: profile.location,
    preferences: profile.preferences,
    updatedAt: profile.updatedAt,
  };
}

export const ONBOARDING_STEPS = [
  {
    id: 'stage',
    title: '你现在处于哪个阶段？',
    hint: '这决定 Agent 如何理解你的处境；可以跳过。',
  },
  {
    id: 'education',
    title: '你的教育 / 专业背景',
    hint: '学历和专业只用于理解你的背景，不是求职门槛。',
  },
  {
    id: 'background',
    title: '你当前或过去主要做什么？',
    hint: '写下角色、经验领域和技能；这些属于“已有背景”。',
  },
  {
    id: 'goals',
    title: '你希望未来往哪个方向走？',
    hint: '目标与你已有的背景分开记录；不知道也可以选“还不确定”。',
  },
  {
    id: 'location',
    title: '期望地点与基本工作偏好',
    hint: '这些是默认值，具体任务中可以覆盖。',
  },
] as const;

export type OnboardingStepId = (typeof ONBOARDING_STEPS)[number]['id'];

export const PROFILE_OPTIONS = {
  stages: [
    { value: 'student', label: '在校学生' },
    { value: 'graduate', label: '应届毕业生' },
    { value: 'early-career', label: '工作 1–3 年' },
    { value: 'career-changer', label: '转岗中' },
    { value: 'exploring', label: '还在探索' },
  ],
  directions: ['产品 / 运营', '设计 / 美术', '研发', 'AI / 数据 / 评测', '商业 / 职能', '还不确定'],
  workStyles: ['独立工作', '团队协作', '远程优先', '线下办公', '都可以'],
  contentFocus: ['创作内容', '技术深度', '用户影响', '商业结果', '稳定性'],
  learningInvestment: ['低', '中等', '高'],
  incomeImportance: ['低', '中等', '高'],
};
