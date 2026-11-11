import {
  CATEGORY_LABELS,
  type RoleCategory,
  type RoleProfile,
  type RoleRecord,
  type SalaryObservation,
  type SourceRecord,
  type DatasetMeta,
} from './schema';
import {
  MOCK_DATASET_META,
  MOCK_PROFILES,
  MOCK_ROLES,
  MOCK_SALARY_OBSERVATIONS,
  MOCK_SOURCES,
} from './seed';

const rolesById = new Map(MOCK_ROLES.map((role) => [role.roleId, role]));
const profilesByRoleId = new Map(MOCK_PROFILES.map((profile) => [profile.roleId, profile]));
const sourcesById = new Map(MOCK_SOURCES.map((source) => [source.sourceId, source]));

export const DATASET_META: DatasetMeta = MOCK_DATASET_META;

export function listRoles(): RoleRecord[] {
  return [...MOCK_ROLES];
}

export function listProfiles(): RoleProfile[] {
  return [...MOCK_PROFILES];
}

export function getRole(roleId: string): RoleRecord | undefined {
  return rolesById.get(roleId);
}

export function getProfile(roleId: string): RoleProfile | undefined {
  return profilesByRoleId.get(roleId);
}

export function getSource(sourceId: string): SourceRecord | undefined {
  return sourcesById.get(sourceId);
}

export function getSourcesForRole(roleId: string): SourceRecord[] {
  const profile = profilesByRoleId.get(roleId);
  if (!profile) return [];
  return profile.sourceIds
    .map((sourceId) => sourcesById.get(sourceId))
    .filter((source): source is SourceRecord => Boolean(source));
}

export function getSalaryObservations(roleId: string): SalaryObservation[] {
  return MOCK_SALARY_OBSERVATIONS.filter((observation) => observation.roleId === roleId);
}

export function categoryLabel(category: RoleCategory): string {
  return CATEGORY_LABELS[category];
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Alias-aware search. Ranking is intentionally simple and explainable:
 * exact display name/alias, then prefix, then substring, then category/id.
 */
export function searchRoles(query: string): RoleRecord[] {
  const term = normalize(query);
  if (!term) return listRoles();

  const scored = MOCK_ROLES.map((role) => {
    const names = [role.displayName, ...role.aliases].map(normalize);
    const haystack = [
      role.displayName,
      ...role.aliases,
      role.shortDescription,
      role.roleId,
      CATEGORY_LABELS[role.category],
    ]
      .join(' ')
      .toLowerCase();

    let score = 0;
    if (names.some((name) => name === term)) score = 100;
    else if (names.some((name) => name.startsWith(term))) score = 70;
    else if (names.some((name) => name.includes(term))) score = 50;
    else if (haystack.includes(term)) score = 20;
    return { role, score };
  });

  return scored
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.role.displayName.localeCompare(b.role.displayName))
    .map((entry) => entry.role);
}

export function getRoles(roleIds: string[]): RoleRecord[] {
  return roleIds
    .map((roleId) => rolesById.get(roleId))
    .filter((role): role is RoleRecord => Boolean(role));
}

const DIMENSION_LABELS: Record<string, string> = {
  responsibilities: '职责',
  skills: '技能',
  deliverables: '交付物',
  growth: '发展路径',
  evidence: '证据状态',
};

export interface ComparisonCell {
  roleId: string;
  displayName: string;
  value: string[];
  hasProfile: boolean;
}

export interface ComparisonRow {
  dimension: string;
  label: string;
  cells: ComparisonCell[];
}

export function buildComparison(
  roleIds: string[],
  dimensions: string[],
): { rows: ComparisonRow[]; missingProfiles: string[] } {
  const roles = getRoles(roleIds);
  const missingProfiles = roles.filter((role) => !profilesByRoleId.has(role.roleId)).map((role) => role.roleId);

  const rows = dimensions.map((dimension) => {
    const cells = roles.map((role) => {
      const profile = profilesByRoleId.get(role.roleId);
      let value: string[] = [];
      if (profile) {
        switch (dimension) {
          case 'responsibilities':
            value = profile.responsibilities;
            break;
          case 'skills':
            value = profile.skills;
            break;
          case 'deliverables':
            value = profile.deliverables;
            break;
          case 'growth':
            value = profile.growthPaths;
            break;
          case 'evidence':
            value = profile.sourceIds.map((sourceId) => {
              const source = sourcesById.get(sourceId);
              return source ? `${source.publisher} · ${source.verification}` : sourceId;
            });
            break;
          default:
            value = [];
        }
      }
      return {
        roleId: role.roleId,
        displayName: role.displayName,
        value,
        hasProfile: Boolean(profile),
      };
    });

    return {
      dimension,
      label: DIMENSION_LABELS[dimension] ?? dimension,
      cells,
    };
  });

  return { rows, missingProfiles };
}

export type DecisionStatus = 'met' | 'unmet' | 'unknown';

export interface DecisionItem {
  label: string;
  status: DecisionStatus;
  basis: string;
  sourceIds: string[];
}

export interface RoleDecisionAnalysis {
  roleId: string;
  displayName: string;
  summary: string;
  items: DecisionItem[];
  counts: { met: number; unmet: number; unknown: number };
  mockNote: string;
}

export interface DecisionPreferences {
  region?: string;
  workStyle?: string;
  contentFocus?: string;
  learningInvestment?: string;
  incomeImportance?: string;
}

function textIncludes(haystack: string[], needle: string): boolean {
  const term = normalize(needle);
  if (!term) return false;
  return haystack.some((entry) => normalize(entry).includes(term));
}

/**
 * Deterministic, explicitly mock decision analysis. It only reports what the
 * mock profile can support: keyword matches become `met`; absent information
 * is `unknown`, never invented as `unmet`.
 */
export function buildDecisionAnalysis(
  roleIds: string[],
  preferences: DecisionPreferences,
  constraints: { mustHave?: string[]; avoid?: string[] } = {},
): RoleDecisionAnalysis[] {
  return getRoles(roleIds).map((role) => {
    const profile = profilesByRoleId.get(role.roleId);
    if (!profile) {
      return {
        roleId: role.roleId,
        displayName: role.displayName,
        summary: role.shortDescription,
        items: [
          {
            label: '完整画像',
            status: 'unknown',
            basis: '该职业目前只有目录条目，尚无可用于分析的完整画像。',
            sourceIds: [],
          },
        ],
        counts: { met: 0, unmet: 0, unknown: 1 },
        mockNote: 'Mock 示例数据，未形成职业结论。',
      };
    }

    const items: DecisionItem[] = [];
    const profileSkills = profile.skills;
    const profileText = [
      profile.summary,
      ...profile.responsibilities,
      ...profile.skills,
      ...profile.deliverables,
      ...profile.collaborators,
      ...profile.growthPaths,
    ];

    if (preferences.contentFocus?.trim()) {
      const matched = textIncludes(profileText, preferences.contentFocus);
      items.push({
        label: `内容偏好：${preferences.contentFocus}`,
        status: matched ? 'met' : 'unknown',
        basis: matched
          ? 'Mock 画像中出现相关技能或职责关键词。'
          : 'Mock 画像未给出足够信息，不能判断是否符合该偏好。',
        sourceIds: profile.sourceIds,
      });
    }

    if (preferences.region?.trim()) {
      items.push({
        label: `地区：${preferences.region}`,
        status: 'unknown',
        basis: 'Phase 1 Mock 数据未包含地区分布或岗位地点信息。',
        sourceIds: [],
      });
    }

    if (preferences.workStyle?.trim()) {
      items.push({
        label: `工作方式：${preferences.workStyle}`,
        status: 'unknown',
        basis: `Mock 画像仅列出协作对象（${profile.collaborators.join('、')}），不足以判断工作方式。`,
        sourceIds: profile.sourceIds,
      });
    }

    if (preferences.learningInvestment?.trim()) {
      items.push({
        label: `学习投入：${preferences.learningInvestment}`,
        status: 'unknown',
        basis: 'Mock 画像未包含学习曲线或培训周期信息。',
        sourceIds: [],
      });
    }

    if (preferences.incomeImportance?.trim()) {
      items.push({
        label: `收入重视程度：${preferences.incomeImportance}`,
        status: 'unknown',
        basis: '本项目没有可靠薪资数据，不能判断收入相关偏好。',
        sourceIds: [],
      });
    }

    for (const mustHave of constraints.mustHave ?? []) {
      if (!mustHave.trim()) continue;
      items.push({
        label: `硬性要求：${mustHave}`,
        status: textIncludes(profileSkills, mustHave) ? 'met' : 'unknown',
        basis: textIncludes(profileSkills, mustHave)
          ? 'Mock 画像的技能列表包含该关键词。'
          : 'Mock 画像没有覆盖该条件，不能判定满足。',
        sourceIds: profile.sourceIds,
      });
    }

    for (const avoid of constraints.avoid ?? []) {
      if (!avoid.trim()) continue;
      items.push({
        label: `希望避免：${avoid}`,
        status: textIncludes(profileText, avoid) ? 'unmet' : 'unknown',
        basis: textIncludes(profileText, avoid)
          ? 'Mock 画像中出现该关键词，按示例规则标记为不满足。'
          : 'Mock 画像没有覆盖该条件，不能判定。',
        sourceIds: profile.sourceIds,
      });
    }

    if (items.length === 0) {
      items.push({
        label: '尚未设置偏好或硬约束',
        status: 'unknown',
        basis: '在左侧填写偏好后，这里会显示基于 Mock 画像的示例分析。',
        sourceIds: profile.sourceIds,
      });
    }

    const counts = items.reduce(
      (acc, item) => {
        acc[item.status] += 1;
        return acc;
      },
      { met: 0, unmet: 0, unknown: 0 },
    );

    return {
      roleId: role.roleId,
      displayName: role.displayName,
      summary: profile.summary,
      items,
      counts,
      mockNote: profile.mockNote,
    };
  });
}

export interface PreparationSeedItem {
  id: string;
  roleId: string;
  label: string;
  done: boolean;
  sourceIds: string[];
  group: 'skill' | 'deliverable';
}

/**
 * Stable IDs let the user's checklist progress survive refreshes and profile
 * regeneration: the same role/skill always maps to the same item ID.
 */
export function buildPreparationSeed(roleId: string): PreparationSeedItem[] {
  const profile = profilesByRoleId.get(roleId);
  if (!profile) return [];

  const items: PreparationSeedItem[] = [];
  profile.skills.slice(0, 3).forEach((skill, index) => {
    items.push({
      id: `prep-${roleId}-skill-${index}`,
      roleId,
      label: `能力准备：${skill}`,
      done: false,
      sourceIds: profile.sourceIds,
      group: 'skill',
    });
  });
  profile.deliverables.slice(0, 2).forEach((deliverable, index) => {
    items.push({
      id: `prep-${roleId}-deliverable-${index}`,
      roleId,
      label: `产出准备：${deliverable}`,
      done: false,
      sourceIds: profile.sourceIds,
      group: 'deliverable',
    });
  });

  return items;
}

export function mergePreparationItems(
  roleId: string,
  existing: Array<{ id: string; done: boolean }>,
): PreparationSeedItem[] {
  const seed = buildPreparationSeed(roleId);
  const doneById = new Map(existing.map((item) => [item.id, item.done]));
  return seed.map((item) => ({ ...item, done: doneById.get(item.id) ?? item.done }));
}
