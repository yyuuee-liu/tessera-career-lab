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
  CHINA_DATA_SOURCES,
  CHINA_OCCUPATION_MAPPINGS,
  CHINA_SALARY_BENCHMARKS,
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

describe('China source registry', () => {
  it('registers the Shenzhen report and national classification, and defers Beijing', () => {
    expect(CHINA_DATA_SOURCES.find((source) => source.sourceId === 'src-sz-2025-wage')?.status).toBe('registered');
    expect(CHINA_DATA_SOURCES.find((source) => source.sourceId === 'src-cn-classification-2022')?.status).toBe('registered');
    expect(CHINA_DATA_SOURCES.find((source) => source.sourceId === 'src-bj-quarterly-wage')?.status).toBe('deferred');
  });

  it('marks every target-role salary as a proxy with a limitation', () => {
    for (const roleId of ['technical-artist', 'game-designer', 'ai-product-manager', 'ux-designer']) {
      const mapping = CHINA_OCCUPATION_MAPPINGS.find((entry) => entry.roleId === roleId);
      const salary = CHINA_SALARY_BENCHMARKS.find((entry) => entry.roleId === roleId);
      expect(mapping?.matchType).toBe('proxy');
      expect(mapping?.limitation.length).toBeGreaterThanOrEqual(18);
      expect(salary?.proxy).toBe(true);
      expect(salary?.region).toBe('深圳市');
      expect(salary?.limitation).toContain('代理映射');
      expect(salary!.p10).toBeLessThanOrEqual(salary!.p25);
      expect(salary!.p25).toBeLessThanOrEqual(salary!.p50);
      expect(salary!.p50).toBeLessThanOrEqual(salary!.p75);
      expect(salary!.p75).toBeLessThanOrEqual(salary!.p90);
    }
  });
});
