import { describe, expect, it } from 'vitest';
import {
  DATASET_META,
  buildComparison,
  buildDecisionAnalysis,
  buildPreparationSeed,
  getProfile,
  getRole,
  getSalaryObservations,
  searchRoles,
} from '../src';

describe('career data repository', () => {
  it('finds technical artist by display name and alias', () => {
    expect(searchRoles('技术美术')[0]?.roleId).toBe('technical-artist');
    expect(searchRoles('TA')[0]?.roleId).toBe('technical-artist');
  });

  it('exposes a mock dataset with roles, profiles, and no salary data', () => {
    expect(DATASET_META.dataStatus).toBe('mock');
    expect(DATASET_META.roleCount).toBeGreaterThanOrEqual(30);
    expect(DATASET_META.profileCount).toBe(8);
    expect(getProfile('technical-artist')?.dataStatus).toBe('mock');
    expect(getSalaryObservations('technical-artist')).toEqual([]);
  });

  it('keeps unknowns explicit in decision analysis', () => {
    const [analysis] = buildDecisionAnalysis(
      ['technical-artist'],
      { region: '上海', contentFocus: '工具' },
      { mustHave: ['不存在的技能'] },
    );
    expect(analysis.counts.unknown).toBeGreaterThan(0);
    expect(analysis.items.every((item) => item.basis.length > 0)).toBe(true);
  });

  it('builds a comparison with missing profiles marked', () => {
    const { rows, missingProfiles } = buildComparison(
      ['technical-artist', 'recruiter'],
      ['skills', 'deliverables'],
    );
    expect(rows).toHaveLength(2);
    expect(rows[0].cells[0].value.length).toBeGreaterThan(0);
    expect(missingProfiles).toContain('recruiter');
  });

  it('uses stable preparation item ids', () => {
    const first = buildPreparationSeed('technical-artist');
    const second = buildPreparationSeed('technical-artist');
    expect(first.map((item) => item.id)).toEqual(second.map((item) => item.id));
    expect(first.length).toBeGreaterThan(0);
    expect(getRole('technical-artist')?.completeness).toBe('profile');
  });
});
