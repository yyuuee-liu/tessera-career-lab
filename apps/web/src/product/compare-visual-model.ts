import {
  CATEGORY_LABELS,
  getProfile,
  getRole,
  getSalaryObservations,
  getSourcesForRole,
  type RoleProfile,
} from '@tessera/career-data';

export const COMPARE_VISUALIZATION_SCHEMA_VERSION = 1;

export type CompareFacetId = 'skills' | 'responsibilities' | 'deliverables' | 'growthPaths' | 'collaborators';
export type CompareAvailability = 'same-name' | 'no-same-name' | 'missing-profile';
export type MatrixCellStatus = 'mock-fact' | 'insufficient' | 'unknown' | 'missing-profile';

export interface CompareRoleView {
  roleId: string;
  displayName: string;
  category: string;
  hasProfile: boolean;
}

export interface CompareFacetView {
  id: CompareFacetId;
  label: string;
  availability: CompareAvailability;
  common: string[];
  unique: Record<string, string[]>;
  counts: Record<string, number>;
  note: string;
}

export interface CompareMatrixCell {
  roleId: string;
  values: string[];
  status: MatrixCellStatus;
  statusLabel: string;
  note: string;
}

export interface CompareMatrixRow {
  id: string;
  label: string;
  description: string;
  cells: CompareMatrixCell[];
}

export interface CompareEvidenceView {
  roleId: string;
  displayName: string;
  hasProfile: boolean;
  dataStatus: string;
  reviewStatus: string;
  sourceCount: number;
  sourceLabels: string[];
  missing: string[];
}

export interface CompareGapView {
  id: string;
  label: string;
  reason: string;
}

export interface CompareVisualizationModel {
  schemaVersion: typeof COMPARE_VISUALIZATION_SCHEMA_VERSION;
  roles: CompareRoleView[];
  commonDomain: string;
  facets: CompareFacetView[];
  keyDifferences: string[];
  gaps: CompareGapView[];
  matrix: CompareMatrixRow[];
  evidence: CompareEvidenceView[];
  evidenceNote: string;
}

const FACETS: Array<{ id: CompareFacetId; label: string; values: (profile: RoleProfile) => string[] }> = [
  { id: 'skills', label: '技能', values: (profile) => profile.skills },
  { id: 'responsibilities', label: '职责', values: (profile) => profile.responsibilities },
  { id: 'deliverables', label: '交付物', values: (profile) => profile.deliverables },
  { id: 'growthPaths', label: '成长路径', values: (profile) => profile.growthPaths },
  { id: 'collaborators', label: '协作对象', values: (profile) => profile.collaborators },
];

function norm(value: string) {
  return value.trim().toLowerCase();
}

function sameName(valuesByRole: Record<string, string[]>, roleIds: string[]): string[] {
  if (roleIds.length === 0) return [];
  const [first, ...rest] = roleIds;
  const restSets = rest.map((roleId) => new Set(valuesByRole[roleId].map(norm)));
  return valuesByRole[first].filter((value) => restSets.every((set) => set.has(norm(value))));
}

function uniqueForRole(valuesByRole: Record<string, string[]>, roleIds: string[], roleId: string): string[] {
  const otherSet = new Set(
    roleIds
      .filter((id) => id !== roleId)
      .flatMap((id) => valuesByRole[id].map(norm)),
  );
  return valuesByRole[roleId].filter((value) => !otherSet.has(norm(value)));
}

function statusLabel(status: MatrixCellStatus): string {
  switch (status) {
    case 'mock-fact':
      return 'Mock 档案';
    case 'insufficient':
      return '数据不足';
    case 'unknown':
      return '待核实';
    case 'missing-profile':
      return '无档案';
  }
}

export function buildCompareVisualization(roleIds: string[]): CompareVisualizationModel {
  const uniqueRoleIds = [...new Set(roleIds)];
  const roles = uniqueRoleIds.map((roleId) => {
    const role = getRole(roleId);
    const profile = getProfile(roleId);
    return {
      roleId,
      displayName: role?.displayName ?? roleId,
      category: role ? CATEGORY_LABELS[role.category] : '未知分类',
      hasProfile: Boolean(profile),
    };
  });
  const profiles = new Map<string, RoleProfile | undefined>(
    uniqueRoleIds.map((roleId) => [roleId, getProfile(roleId)]),
  );

  const valuesByFacet = new Map<CompareFacetId, Record<string, string[]>>();
  for (const facet of FACETS) {
    const values: Record<string, string[]> = {};
    for (const roleId of uniqueRoleIds) {
      const profile = profiles.get(roleId);
      values[roleId] = profile ? facet.values(profile) : [];
    }
    valuesByFacet.set(facet.id, values);
  }

  const allHaveProfiles = roles.every((role) => role.hasProfile);
  const facets: CompareFacetView[] = FACETS.map((facet) => {
    const values = valuesByFacet.get(facet.id)!;
    const common = allHaveProfiles ? sameName(values, uniqueRoleIds) : [];
    const unique: Record<string, string[]> = {};
    const counts: Record<string, number> = {};
    for (const roleId of uniqueRoleIds) {
      unique[roleId] = roles.find((role) => role.roleId === roleId)?.hasProfile
        ? uniqueForRole(values, uniqueRoleIds, roleId)
        : [];
      counts[roleId] = values[roleId]?.length ?? 0;
    }
    const availability: CompareAvailability = !allHaveProfiles
      ? 'missing-profile'
      : common.length > 0
        ? 'same-name'
        : 'no-same-name';
    const note =
      availability === 'missing-profile'
        ? '至少一个职业没有完整档案，不能判断共同项。'
        : availability === 'no-same-name'
          ? '没有完全同名的条目；这不等于两个职业没有共同能力，只是当前数据无法确认。'
          : '仅代表字符串完全相同，不代表能力等价；当前档案为 Mock，尚未核实。';
    return { id: facet.id, label: facet.label, availability, common, unique, counts, note };
  });

  const sameCategory = roles.length > 1 && roles.every((role) => role.category === roles[0].category);
  const commonDomain = sameCategory ? roles[0].category : '跨领域';

  const keyDifferences = facets.map((facet) => {
    if (facet.availability === 'missing-profile') return `${facet.label}：资料缺失，不作差异判断。`;
    const uniqueCounts = uniqueRoleIds
      .map((roleId) => `${roles.find((role) => role.roleId === roleId)?.displayName ?? roleId} ${facet.unique[roleId].length} 项独有`)
      .join('；');
    return `${facet.label}：同名 ${facet.common.length} 项；${uniqueCounts}。`;
  });

  const verifiedSources = uniqueRoleIds.every((roleId) =>
    getSourcesForRole(roleId).every((source) => source.verification === 'verified'),
  );
  const evidenceNote = allHaveProfiles
    ? verifiedSources
      ? '所有档案来源均为已核实；同名项仍只代表文本相同。'
      : '当前档案来源包含 Mock/未核实来源；不能把同名项称为“经证据支持的共同能力”。'
    : '部分职业仅有目录，没有可核验档案。';

  const matrix: CompareMatrixRow[] = [];
  const factRows: Array<{ id: string; label: string; description: string; values: (profile: RoleProfile) => string[] }> = [
    { id: 'responsibilities', label: '工作职责', description: '来自 Mock 角色档案的职责条目。', values: (profile) => profile.responsibilities },
    { id: 'skills', label: '技能要求', description: '来自 Mock 角色档案的技能条目。', values: (profile) => profile.skills },
    { id: 'deliverables', label: '典型交付物', description: '来自 Mock 角色档案的交付物。', values: (profile) => profile.deliverables },
    { id: 'growth', label: '发展路径', description: '来自 Mock 角色档案的成长路径，不包含时间或概率。', values: (profile) => profile.growthPaths },
  ];
  for (const row of factRows) {
    matrix.push({
      id: row.id,
      label: row.label,
      description: row.description,
      cells: uniqueRoleIds.map((roleId) => {
        const profile = profiles.get(roleId);
        return profile
          ? { roleId, values: row.values(profile), status: 'mock-fact', statusLabel: statusLabel('mock-fact'), note: 'Mock 档案，未核实。' }
          : { roleId, values: [], status: 'missing-profile', statusLabel: statusLabel('missing-profile'), note: '仅目录，无完整档案。' };
      }),
    });
  }

  const salaryObservations = uniqueRoleIds.flatMap((roleId) => getSalaryObservations(roleId));
  matrix.push({
    id: 'salary',
    label: '薪资收入',
    description: '只接受同地区、同周期、同口径且标记 comparable 的观察。',
    cells: uniqueRoleIds.map((roleId) => {
      const observations = getSalaryObservations(roleId).filter((observation) => observation.comparable);
      return observations.length > 0
        ? {
            roleId,
            values: observations.map(
              (observation) => `${observation.region} · ${observation.period} · ${observation.valueMin ?? '?'}–${observation.valueMax ?? '?'} ${observation.currency}`,
            ),
            status: 'mock-fact',
            statusLabel: statusLabel('mock-fact'),
            note: '来自可比较薪资观察。',
          }
        : {
            roleId,
            values: ['无同口径薪资观察'],
            status: 'insufficient',
            statusLabel: statusLabel('insufficient'),
            note: '没有可比较的薪资数据，不绘制区间图，也不推测金额。',
          };
    }),
  });

  const unknownRows = [
    ['transferability', '技能可迁移性', '当前没有统一技能分类或同口径迁移评分，不能判断技能迁移程度。'],
    ['stability', '稳定性与就业风险', '当前数据没有稳定性、裁员风险或就业波动的观察。'],
    ['intensity', '工作强度与工作方式', '当前档案没有工时、节奏或远程方式的同口径数据。'],
    ['entry', '入行门槛', '当前档案没有学历、证书、作品集或年限门槛的结构化数据。'],
    ['creative', '创作空间与决策权', '当前档案没有决策权或创作自主性的可比较指标。'],
    ['location', '工作地点与机会', '当前数据没有地区岗位量、机会密度或地点要求。'],
  ] as const;
  for (const [id, label, description] of unknownRows) {
    matrix.push({
      id,
      label,
      description,
      cells: uniqueRoleIds.map((roleId) => ({
        roleId,
        values: ['待核实'],
        status: 'unknown',
        statusLabel: statusLabel('unknown'),
        note: description,
      })),
    });
  }

  const evidence: CompareEvidenceView[] = uniqueRoleIds.map((roleId) => {
    const profile = profiles.get(roleId);
    const sources = getSourcesForRole(roleId);
    return {
      roleId,
      displayName: roles.find((role) => role.roleId === roleId)?.displayName ?? roleId,
      hasProfile: Boolean(profile),
      dataStatus: profile?.dataStatus ?? 'missing',
      reviewStatus: profile?.reviewStatus ?? 'missing',
      sourceCount: sources.length,
      sourceLabels: sources.map((source) => `${source.publisher} · ${source.verification}`),
      missing: profile
        ? []
        : ['完整职责', '技能', '交付物', '成长路径', '来源'],
    };
  });

  const gaps: CompareGapView[] = [];
  if (salaryObservations.filter((observation) => observation.comparable).length === 0) {
    gaps.push({ id: 'salary', label: '薪资', reason: '没有同口径、可比较的薪资观察；不显示金额或区间。' });
  }
  for (const [id, label, description] of unknownRows) {
    gaps.push({ id, label, reason: description });
  }
  if (!allHaveProfiles) {
    gaps.push({ id: 'profiles', label: '完整档案', reason: '部分职业只有目录，无法进行完整比较。' });
  }
  if (!verifiedSources) {
    gaps.push({ id: 'verification', label: '证据核实', reason: evidenceNote });
  }

  return {
    schemaVersion: COMPARE_VISUALIZATION_SCHEMA_VERSION,
    roles,
    commonDomain,
    facets,
    keyDifferences,
    gaps,
    matrix,
    evidence,
    evidenceNote,
  };
}
