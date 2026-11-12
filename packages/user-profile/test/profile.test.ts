import { describe, expect, it } from 'vitest';
import {
  calculateCompleteness,
  createEmptyProfile,
  loadProfile,
  mergeProfile,
  summarizeProfile,
  userProfileSchema,
  withCompleteness,
} from '../src';

describe('UserProfile', () => {
  it('starts empty and becomes partial/complete', () => {
    const empty = createEmptyProfile('2026-11-12T00:00:00.000Z');
    expect(empty.completeness).toBe('empty');
    expect(calculateCompleteness(empty)).toBe('empty');

    const partial = mergeProfile(empty, {
      currentStage: 'student',
      education: { level: '本科', field: '视觉传达' },
    });
    expect(partial.completeness).toBe('partial');
    expect(partial.updatedAt).toBeTruthy();
  });

  it('keeps background and goals separate', () => {
    const profile = mergeProfile(createEmptyProfile(), {
      background: { currentRole: '品牌设计', experienceAreas: ['视觉'], skills: ['Figma'] },
      goals: { directions: ['设计 / 美术'], targetRoleIds: [], uncertain: false },
    });
    expect(profile.background.currentRole).toBe('品牌设计');
    expect(profile.goals.directions).toEqual(['设计 / 美术']);
    expect(profile.completeness).toBe('partial');
  });

  it('round-trips through storage and validates malformed data', () => {
    const storage = new Map<string, string>();
    const adapter = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => void storage.set(key, value),
    };
    const profile = withCompleteness(createEmptyProfile());
    adapter.setItem('tessera.career-lab.profile.v1', JSON.stringify(profile));
    expect(loadProfile(adapter)?.schemaVersion).toBe(1);
    adapter.setItem('tessera.career-lab.profile.v1', '{bad');
    expect(loadProfile(adapter)).toBeNull();
  });

  it('rejects unknown fields and summarizes without personal data loss', () => {
    expect(() => userProfileSchema.parse({ ...createEmptyProfile(), extra: true })).toThrow();
    const summary = summarizeProfile(createEmptyProfile());
    expect(summary.completeness).toBe('empty');
    expect(summary.location.cities).toEqual([]);
  });
});
