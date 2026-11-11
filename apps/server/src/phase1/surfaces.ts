import type { A2uiComponent, A2uiMessage, StageId, WorkspaceState } from '@tessera/protocol';
import {
  TESSERA_CATALOG_ID,
  createSurface,
  updateComponents,
  updateDataModel,
} from '@tessera/protocol';
import {
  buildComparison,
  buildDecisionAnalysis,
  buildPreparationSeed,
  categoryLabel,
  getProfile,
  getRole,
  getRoles,
  getSourcesForRole,
  type DecisionStatus,
  type RoleProfile,
  type RoleRecord,
} from '@tessera/career-data';

type ComponentExtra = Record<string, unknown>;

function text(
  id: string,
  value: unknown,
  variant: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'caption' | 'body' = 'body',
  extra: ComponentExtra = {},
): A2uiComponent {
  return { id, component: 'Text', text: value, variant, ...extra };
}

function card(id: string, child: string, extra: ComponentExtra = {}): A2uiComponent {
  return { id, component: 'Card', child, ...extra };
}

function column(id: string, children: string[], extra: ComponentExtra = {}): A2uiComponent {
  return { id, component: 'Column', children, ...extra };
}

function row(id: string, children: string[], extra: ComponentExtra = {}): A2uiComponent {
  return { id, component: 'Row', children, ...extra };
}

function actionButton(
  id: string,
  label: string,
  action: string,
  context: Record<string, unknown>,
  variant: 'primary' | 'default' | 'borderless' = 'default',
): A2uiComponent[] {
  return [
    {
      id,
      component: 'Button',
      variant,
      child: `${id}-label`,
      action: { event: { name: action, context } },
    },
    text(`${id}-label`, label, 'body'),
  ];
}

function evidenceChip(
  id: string,
  label: string,
  sourceId: string,
  status: 'verified' | 'unverified' = 'unverified',
): A2uiComponent {
  return { id, component: 'EvidenceChip', label, sourceId, status };
}

function sourceLabel(roleId: string): { label: string; sourceId: string } {
  const source = getSourcesForRole(roleId)[0];
  if (!source) return { label: '暂无来源', sourceId: 'none' };
  return {
    label: `${source.publisher} · ${source.verification === 'mock' ? 'Mock 示例' : source.verification}`,
    sourceId: source.sourceId,
  };
}

function roleList(profile: RoleProfile | undefined, key: keyof RoleProfile): string[] {
  if (!profile) return [];
  const value = profile[key];
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function listTexts(prefix: string, values: string[], empty: string): A2uiComponent[] {
  if (values.length === 0) return [text(`${prefix}-empty`, empty, 'caption')];
  return values.map((value, index) => text(`${prefix}-${index}`, `• ${value}`, 'body'));
}

function displayName(roleId: string): string {
  return getRole(roleId)?.displayName ?? roleId;
}

function exploreComponents(workspace: WorkspaceState): A2uiComponent[] {
  const roleId =
    workspace.focusedRoleId ?? workspace.selectedRoleIds[0] ?? workspace.comparisonRoleIds[0] ?? null;
  const role = roleId ? getRole(roleId) : undefined;
  const profile = roleId ? getProfile(roleId) : undefined;
  const source = role ? sourceLabel(role.roleId) : { label: '还没有选择职业', sourceId: 'none' };

  if (!role) {
    return [
      { id: 'root', component: 'Column', children: ['empty-card'] },
      card('empty-card', 'empty-col'),
      column('empty-col', ['empty-title', 'empty-body']),
      text('empty-title', '先选一个职业，再看它的画像', 'h2'),
      text(
        'empty-body',
        '从左侧列表选择职业，或直接输入你想了解的职业。Phase 1 的职业画像是 Mock 示例，用于验证交互流程。',
        'body',
      ),
    ];
  }

  const responsibilities = roleList(profile, 'responsibilities');
  const skills = roleList(profile, 'skills');
  const deliverables = roleList(profile, 'deliverables');
  const growth = roleList(profile, 'growthPaths');

  return [
    {
      id: 'root',
      component: 'Column',
      children: [
        'profile-hero',
        'meta-row',
        'details-row-1',
        'details-row-2',
        'evidence-card',
        'actions-row',
      ],
    },

    card('profile-hero', 'profile-hero-col', { weight: 1 }),
    column('profile-hero-col', [
      'profile-eyebrow',
      'profile-title',
      'profile-summary',
      'profile-aliases',
    ]),
    text('profile-eyebrow', 'Explore · 职业画像', 'caption'),
    text('profile-title', { path: '/role/displayName' }, 'h1'),
    text('profile-summary', { path: '/role/summary' }, 'body'),
    text('profile-aliases', { path: '/role/aliases' }, 'caption'),

    row('meta-row', ['meta-category', 'meta-completeness', 'meta-source']),
    card('meta-category', 'meta-category-col', { weight: 1 }),
    column('meta-category-col', ['meta-category-label', 'meta-category-value']),
    text('meta-category-label', '分类', 'caption'),
    text('meta-category-value', { path: '/role/categoryLabel' }, 'h4'),

    card('meta-completeness', 'meta-completeness-col', { weight: 1 }),
    column('meta-completeness-col', ['meta-completeness-label', 'meta-completeness-value']),
    text('meta-completeness-label', '资料状态', 'caption'),
    text('meta-completeness-value', { path: '/role/completenessLabel' }, 'h4'),

    card('meta-source', 'meta-source-col', { weight: 1 }),
    column('meta-source-col', ['meta-source-label', 'meta-source-value']),
    text('meta-source-label', '来源', 'caption'),
    text('meta-source-value', 'Mock 示例 · 未核实', 'h4'),

    row('details-row-1', ['responsibilities-card', 'skills-card']),
    card('responsibilities-card', 'responsibilities-col', { weight: 1.1 }),
    column('responsibilities-col', [
      'responsibilities-title',
      ...responsibilities.map((_, index) => `responsibilities-${index}`),
    ]),
    text('responsibilities-title', '职责', 'h3'),
    ...listTexts('responsibilities', responsibilities, '暂无职责信息'),

    card('skills-card', 'skills-col', { weight: 0.9 }),
    column('skills-col', ['skills-title', ...skills.map((_, index) => `skills-${index}`)]),
    text('skills-title', '技能', 'h3'),
    ...listTexts('skills', skills, '暂无技能信息'),

    row('details-row-2', ['deliverables-card', 'growth-card']),
    card('deliverables-card', 'deliverables-col', { weight: 1 }),
    column('deliverables-col', [
      'deliverables-title',
      ...deliverables.map((_, index) => `deliverables-${index}`),
    ]),
    text('deliverables-title', '典型交付物', 'h3'),
    ...listTexts('deliverables', deliverables, '暂无交付物信息'),

    card('growth-card', 'growth-col', { weight: 1 }),
    column('growth-col', ['growth-title', ...growth.map((_, index) => `growth-${index}`)]),
    text('growth-title', '发展路径', 'h3'),
    ...listTexts('growth', growth, '暂无发展路径信息'),

    card('evidence-card', 'evidence-col'),
    column('evidence-col', ['evidence-title', 'evidence-chip', 'evidence-note']),
    text('evidence-title', '来源与边界', 'h3'),
    evidenceChip('evidence-chip', source.label, source.sourceId),
    text(
      'evidence-note',
      'Phase 1 的画像与来源均为 Mock 示例，用于验证流程，不代表真实职业研究结论；不包含薪资数字。',
      'caption',
    ),

    row('actions-row', ['btn-add-compare', 'btn-target', 'btn-open-compare', 'btn-navigate-decide']),
    ...actionButton('btn-add-compare', '加入比较', 'add_to_compare', {
      roleId: { path: '/role/roleId' },
    }, 'primary'),
    ...actionButton('btn-target', '设为目标职业', 'set_target_role', {
      roleId: { path: '/role/roleId' },
    }),
    ...actionButton('btn-open-compare', '查看比较', 'navigate_stage', { stage: 'compare' }),
    ...actionButton('btn-navigate-decide', '进入决策', 'navigate_stage', { stage: 'decide' }),
  ];
}

function compareComponents(workspace: WorkspaceState): A2uiComponent[] {
  const roleIds = workspace.comparisonRoleIds;
  const { rows, missingProfiles } = buildComparison(roleIds, workspace.comparisonDimensions);
  const roles = getRoles(roleIds);

  if (roles.length < 2) {
    return [
      { id: 'root', component: 'Column', children: ['compare-empty-card'] },
      card('compare-empty-card', 'compare-empty-col'),
      column('compare-empty-col', ['compare-empty-title', 'compare-empty-body', 'compare-empty-action']),
      text('compare-empty-title', '再选一个职业，就能开始比较', 'h2'),
      text(
        'compare-empty-body',
        '比较需要 2–4 个职业。你可以回到探索继续选择，或直接说出想比较的两个职业。',
        'body',
      ),
      ...actionButton('compare-empty-action', '去探索职业', 'navigate_stage', { stage: 'explore' }, 'primary'),
    ];
  }

  const components: A2uiComponent[] = [
    {
      id: 'root',
      component: 'Column',
      children: [
        'role-header-row',
        ...rows.map((_, index) => `dimension-row-${index}`),
        'compare-missing-note',
        'compare-actions',
      ],
    },
  ];

  components.push(
    row('role-header-row', [
      'dimension-header',
      ...roles.map((role) => `role-header-${role.roleId}`),
    ]),
    text('dimension-header', '维度', 'caption', { weight: 0.35 }),
  );

  roles.forEach((role) => {
    components.push(
      column(
        `role-header-${role.roleId}`,
        [`role-header-${role.roleId}-name`, `role-header-${role.roleId}-remove`],
        { weight: 1 },
      ),
      text(`role-header-${role.roleId}-name`, role.displayName, 'h4'),
      ...actionButton(
        `role-header-${role.roleId}-remove`,
        '移除',
        'remove_from_compare',
        { roleId: role.roleId },
        'borderless',
      ),
    );
  });

  rows.forEach((comparisonRow, index) => {
    components.push(
      row(`dimension-row-${index}`, [
        `dimension-label-${index}`,
        ...roles.map((role) => `cell-${index}-${role.roleId}`),
      ]),
      text(`dimension-label-${index}`, comparisonRow.label, 'body', { weight: 0.35 }),
    );

    roles.forEach((role) => {
      const cell = comparisonRow.cells.find((entry) => entry.roleId === role.roleId);
      const value =
        cell && cell.value.length > 0
          ? cell.value.join(' · ')
          : cell?.hasProfile
            ? '暂无该维度信息'
            : '暂无完整画像';
      components.push(
        card(`cell-${index}-${role.roleId}`, `cell-${index}-${role.roleId}-col`, { weight: 1 }),
        column(`cell-${index}-${role.roleId}-col`, [`cell-${index}-${role.roleId}-text`]),
        text(`cell-${index}-${role.roleId}-text`, value, 'body'),
      );
    });
  });

  components.push(
    text(
      'compare-missing-note',
      missingProfiles.length > 0
        ? `有 ${missingProfiles.length} 个职业只有目录条目，比较结果会显示“暂无完整画像”。`
        : '所有职业均有 Mock 示例画像；仍不代表真实研究结论。',
      'caption',
    ),
    row('compare-actions', ['compare-back', 'compare-decide']),
    ...actionButton('compare-back', '返回探索', 'navigate_stage', { stage: 'explore' }),
    ...actionButton('compare-decide', '进入决策', 'navigate_stage', { stage: 'decide' }, 'primary'),
  );

  return components;
}

const DECISION_STATUS_LABEL: Record<DecisionStatus, string> = {
  met: '满足',
  unmet: '不满足',
  unknown: '待确认',
};

function decideComponents(workspace: WorkspaceState): A2uiComponent[] {
  const roleIds = workspace.comparisonRoleIds.length > 0
    ? workspace.comparisonRoleIds
    : workspace.selectedRoleIds.slice(0, 4);
  const analyses = buildDecisionAnalysis(roleIds, workspace.preferences, workspace.constraints);
  const latestFinding = workspace.savedFindings[workspace.savedFindings.length - 1];
  const sourceIds = [...new Set(roleIds.flatMap((roleId) => getProfile(roleId)?.sourceIds ?? []))];

  const components: A2uiComponent[] = [
    {
      id: 'root',
      component: 'Column',
      children: [
        'decide-main-row',
        'decide-note-card',
        'decide-actions',
      ],
    },
    row('decide-main-row', ['preferences-card', 'analysis-column'], { align: 'start' }),
  ];

  components.push(
    card('preferences-card', 'preferences-col', { weight: 0.9 }),
    column('preferences-col', [
      'preferences-title',
      'preferences-subtitle',
      'pref-region',
      'pref-work-style',
      'pref-content-focus',
      'pref-learning',
      'pref-income',
      'pref-unknowns-note',
    ]),
    text('preferences-title', '你的偏好', 'h3'),
    text('preferences-subtitle', '可以留空；不确定本身就是一种信息。', 'caption'),
    {
      id: 'pref-region',
      component: 'TextField',
      label: '希望工作的地区',
      value: { path: '/preferences/region' },
      variant: 'shortText',
    },
    {
      id: 'pref-work-style',
      component: 'TextField',
      label: '偏好的工作方式（如独立 / 协作 / 远程）',
      value: { path: '/preferences/workStyle' },
      variant: 'shortText',
    },
    {
      id: 'pref-content-focus',
      component: 'TextField',
      label: '最看重的工作内容',
      value: { path: '/preferences/contentFocus' },
      variant: 'shortText',
    },
    {
      id: 'pref-learning',
      component: 'TextField',
      label: '可投入的学习时间 / 强度',
      value: { path: '/preferences/learningInvestment' },
      variant: 'shortText',
    },
    {
      id: 'pref-income',
      component: 'TextField',
      label: '收入在你决策中的重要性',
      value: { path: '/preferences/incomeImportance' },
      variant: 'shortText',
    },
    text('pref-unknowns-note', '没有可靠数据的维度会显示“待确认”，不会生成数字。', 'caption'),
  );

  const analysisChildren: string[] = ['analysis-title'];
  components.push(
    column('analysis-column', analysisChildren, { weight: 1.1 }),
    text('analysis-title', '当前分析', 'h3'),
  );

  if (analyses.length === 0) {
    analysisChildren.push('analysis-empty');
    components.push(
      text(
        'analysis-empty',
        '先选择 1–4 个职业，分析会显示它们相对于你偏好的状态。',
        'caption',
      ),
    );
  } else {
    analyses.forEach((analysis) => {
      const cardId = `analysis-${analysis.roleId}`;
      analysisChildren.push(cardId);
      components.push(
        card(cardId, `${cardId}-col`),
        column(`${cardId}-col`, [
          `${cardId}-name`,
          `${cardId}-counts`,
          ...analysis.items.map((_, index) => `${cardId}-item-${index}`),
          `${cardId}-note`,
        ]),
        text(`${cardId}-name`, analysis.displayName, 'h4'),
        text(
          `${cardId}-counts`,
          `满足 ${analysis.counts.met} · 不满足 ${analysis.counts.unmet} · 待确认 ${analysis.counts.unknown}`,
          'caption',
        ),
        ...analysis.items.map((item, index) =>
          text(
            `${cardId}-item-${index}`,
            `${DECISION_STATUS_LABEL[item.status]} · ${item.label} — ${item.basis}`,
            'body',
          ),
        ),
        text(`${cardId}-note`, 'Mock 示例分析，不构成职业建议。', 'caption'),
      );
    });
  }

  components.push(
    card('decide-note-card', 'decide-note-col'),
    column('decide-note-col', ['decide-note-title', 'decide-note-field', 'decide-latest']),
    text('decide-note-title', '保存你的判断', 'h3'),
    {
      id: 'decide-note-field',
      component: 'TextField',
      label: '当前选择依据与待调查问题',
      value: { path: '/decision/note' },
      variant: 'longText',
    },
    row('decide-actions', ['save-decision', 'go-prepare', 'back-compare']),
    ...actionButton(
      'save-decision',
      '保存决策依据',
      'save_decision_note',
      {
        body: { path: '/decision/note' },
        title: '当前选择依据与待调查问题',
        sourceIds,
      },
      'primary',
    ),
    ...actionButton('go-prepare', '进入准备', 'navigate_stage', { stage: 'prepare' }),
    ...actionButton('back-compare', '回比较', 'navigate_stage', { stage: 'compare' }),
    text('decide-latest', latestFinding ? `已保存：${latestFinding.title}` : '尚未保存决策依据', 'caption'),
  );

  return components;
}

function prepareComponents(workspace: WorkspaceState): A2uiComponent[] {
  const targetRoleId = workspace.targetRoleId ?? workspace.focusedRoleId ?? workspace.comparisonRoleIds[0] ?? null;
  const role = targetRoleId ? getRole(targetRoleId) : undefined;
  const profile = targetRoleId ? getProfile(targetRoleId) : undefined;

  if (!role || !targetRoleId) {
    return [
      { id: 'root', component: 'Column', children: ['prepare-empty-card'] },
      card('prepare-empty-card', 'prepare-empty-col'),
      column('prepare-empty-col', ['prepare-empty-title', 'prepare-empty-body', 'prepare-empty-action']),
      text('prepare-empty-title', '先设一个目标职业', 'h2'),
      text(
        'prepare-empty-body',
        '准备清单需要知道你想准备哪个职业。你可以从探索、比较或决策中设为目标，也可以直接搜索。',
        'body',
      ),
      ...actionButton('prepare-empty-action', '去探索职业', 'navigate_stage', { stage: 'explore' }, 'primary'),
    ];
  }

  const items =
    workspace.preparationItems.filter((item) => item.roleId === targetRoleId).length > 0
      ? workspace.preparationItems.filter((item) => item.roleId === targetRoleId)
      : buildPreparationSeed(targetRoleId);
  const source = sourceLabel(targetRoleId);

  const components: A2uiComponent[] = [
    {
      id: 'root',
      component: 'Column',
      children: ['prepare-summary-card', 'checklist-card', 'prepare-actions'],
    },
    card('prepare-summary-card', 'prepare-summary-col'),
    column('prepare-summary-col', ['prepare-role-name', 'prepare-role-summary', 'prepare-source-chip']),
    text('prepare-role-name', role.displayName, 'h2'),
    text('prepare-role-summary', profile?.summary ?? role.shortDescription, 'body'),
    evidenceChip('prepare-source-chip', source.label, source.sourceId),
    card('checklist-card', 'checklist-col'),
    column('checklist-col', [
      'checklist-title',
      ...items.map((_, index) => `checklist-checkbox-${index}`),
      'checklist-note',
    ]),
    text('checklist-title', '准备清单', 'h3'),
  ];

  items.forEach((item, index) => {
    components.push({
      id: `checklist-checkbox-${index}`,
      component: 'CheckBox',
      label: item.label,
      value: { path: `/checklist/${item.id}/done` },
    });
  });
  components.push(
    text(
      'checklist-note',
      '清单来自 Mock 画像中的技能与交付物，用于练习与准备，不代表企业招聘要求。',
      'caption',
    ),
  );

  components.push(
    row('prepare-actions', ['prepare-back-compare', 'prepare-back-decide']),
    ...actionButton('prepare-back-compare', '回比较', 'navigate_stage', { stage: 'compare' }),
    ...actionButton('prepare-back-decide', '回决策', 'navigate_stage', { stage: 'decide' }),
  );

  return components;
}

function stageData(workspace: WorkspaceState, stage: StageId): Record<string, unknown> {
  const roleId =
    workspace.focusedRoleId ?? workspace.selectedRoleIds[0] ?? workspace.comparisonRoleIds[0] ?? null;
  const role = roleId ? getRole(roleId) : undefined;
  const profile = roleId ? getProfile(roleId) : undefined;
  const source = role ? sourceLabel(role.roleId) : null;
  const latestFinding = workspace.savedFindings[workspace.savedFindings.length - 1];
  const targetRoleId =
    workspace.targetRoleId ?? workspace.focusedRoleId ?? workspace.comparisonRoleIds[0] ?? null;
  const items = targetRoleId
    ? workspace.preparationItems.filter((item) => item.roleId === targetRoleId)
    : [];

  return {
    stage,
    role: role
      ? {
          roleId: role.roleId,
          displayName: role.displayName,
          summary: profile?.summary ?? role.shortDescription,
          aliases: [role.displayName, ...role.aliases].join(' · '),
          categoryLabel: categoryLabel(role.category),
          completenessLabel: role.completeness === 'profile' ? '完整画像' : '仅目录',
          dataStatus: role.dataStatus,
          sourceId: source?.sourceId ?? 'none',
          sourceLabel: source?.label ?? '暂无来源',
        }
      : null,
    preferences: workspace.preferences,
    decision: { note: latestFinding?.body ?? '' },
    checklist: Object.fromEntries(
      items.map((item) => [item.id, { label: item.label, done: item.done }]),
    ),
    meta: {
      selectedCount: workspace.selectedRoleIds.length,
      comparisonCount: workspace.comparisonRoleIds.length,
      targetRoleId,
    },
  };
}

export function buildStageSurface(
  stage: StageId,
  workspace: WorkspaceState,
  surfaceId: string,
): A2uiMessage[] {
  const components =
    stage === 'explore'
      ? exploreComponents(workspace)
      : stage === 'compare'
        ? compareComponents(workspace)
        : stage === 'decide'
          ? decideComponents(workspace)
          : prepareComponents(workspace);

  return [
    createSurface(surfaceId, TESSERA_CATALOG_ID, {
      sendDataModel: true,
      theme: { primaryColor: '#171A17' },
    }),
    updateComponents(surfaceId, components),
    updateDataModel(surfaceId, '/', stageData(workspace, stage)),
  ];
}

export function stageSurfaceId(stage: StageId, fingerprint: string): string {
  return `stage-${stage}-${fingerprint}`;
}

export function stageRoleName(roleId: string): string {
  return displayName(roleId);
}
