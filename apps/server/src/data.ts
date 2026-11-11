/**
 * Phase 0 demo data. Every field is explicitly marked as an unverified PoC
 * fixture. This is NOT career research data and contains no salary figures.
 */
export interface SourceRef {
  sourceId: string;
  publisher: string;
  url: string | null;
  publishedAt: string | null;
  collectedAt: string;
  verification: 'unverified' | 'verified';
  note: string;
}

export interface RoleFixture {
  id: string;
  displayName: string;
  aliases: string[];
  summary: string;
  responsibilities: string[];
  skills: string[];
  deliverables: string[];
  sourceIds: string[];
}

export const DEMO_SOURCE: SourceRef = {
  sourceId: 'src-phase0-demo',
  publisher: 'Tessera Phase 0 PoC fixture',
  url: null,
  publishedAt: null,
  collectedAt: '2026-11-11T00:00:00.000Z',
  verification: 'unverified',
  note: 'A2UI 链路验证用占位数据，不是已核实的职业资料。',
};

/**
 * The role is intentionally labelled as an example. Phase 2 replaces this
 * fixture with the sourced `RoleProfile` store.
 */
export const DEMO_ROLE: RoleFixture = {
  id: 'role-technical-artist-demo',
  displayName: '技术美术（Phase 0 示例）',
  aliases: ['TA', 'Technical Artist'],
  summary:
    '占位档案：用于验证 A2UI surface 的组件渲染、数据绑定和 action 回传。这里的内容不是已核实的职业事实。',
  responsibilities: [
    '示例职责一：在美术与工程之间传递可执行的技术约束。',
    '示例职责二：搭建并维护内容生产管线。',
    '示例职责三：定位渲染与性能问题（占位描述）。',
  ],
  skills: ['示例技能：着色器基础', '示例技能：DCC 工具链', '示例技能：性能分析'],
  deliverables: ['示例交付物：管线工具', '示例交付物：性能报告'],
  sourceIds: [DEMO_SOURCE.sourceId],
};

export function joinForDisplay(items: string[]): string {
  return items.map((item) => `• ${item}`).join('\n\n');
}

export function roleSurfaceData(role: RoleFixture) {
  return {
    role: {
      id: role.id,
      displayName: role.displayName,
      aliases: role.aliases.join(' / '),
      summary: role.summary,
      responsibilitiesText: joinForDisplay(role.responsibilities),
      skillsText: joinForDisplay(role.skills),
      deliverablesText: joinForDisplay(role.deliverables),
      sourceId: DEMO_SOURCE.sourceId,
      sourceLabel: `${DEMO_SOURCE.publisher} · 未核实`,
      verification: DEMO_SOURCE.verification,
      collectedAt: DEMO_SOURCE.collectedAt,
    },
  };
}
