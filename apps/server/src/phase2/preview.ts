import type { SurfaceDraft } from '@tessera/protocol';
import { getProfile, getRole, getSourcesForRole } from '@tessera/career-data';

/**
 * Test-only SurfaceDraft. It goes through the same validation + compiler as a
 * model response so the preview proves the structured-output pipeline, while
 * being clearly labelled as a stub rather than Live.
 */
export function buildStubDraft(roleId = 'technical-artist'): SurfaceDraft {
  const role = getRole(roleId) ?? getRole('technical-artist');
  const profile = getProfile(role?.roleId ?? 'technical-artist');
  const source = getSourcesForRole(role?.roleId ?? 'technical-artist')[0];
  if (!role || !profile || !source) {
    throw new Error('Stub preview requires the technical-artist mock profile.');
  }

  return {
    viewType: 'profile',
    title: `${role.displayName} · SurfaceDraft 预览`,
    components: [
      { id: 'root', component: 'Column', children: ['title', 'summary', 'source', 'action'] },
      { id: 'title', component: 'Text', text: { path: '/role/displayName' }, variant: 'h2' },
      { id: 'summary', component: 'Text', text: { path: '/role/summary' }, variant: 'body' },
      {
        id: 'source',
        component: 'EvidenceChip',
        label: 'Stub SurfaceDraft · 未核实',
        sourceId: source.sourceId,
        status: 'unverified',
      },
      { id: 'action-label', component: 'Text', text: '进入比较' },
      {
        id: 'action',
        component: 'Button',
        variant: 'primary',
        child: 'action-label',
        action: { event: { name: 'navigate_stage', context: { stage: 'compare' } } },
      },
    ],
    dataModel: {
      role: {
        displayName: role.displayName,
        summary: profile.summary,
      },
    },
    sourceIds: [source.sourceId],
    notes: 'Stub profile surface for Phase 2A render verification; not a Live model response.',
  };
}
