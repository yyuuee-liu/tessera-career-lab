import type { JdExtractionFields } from '@tessera/protocol';

export const JD_STORAGE_KEY = 'tessera.career-lab.jds.v1';
export const MAX_JDS = 4;

export interface JdRecord {
  id: string;
  sourceLabel: string;
  sourceUrl: string | null;
  rawText: string;
  fields: JdExtractionFields;
  extractionMode: 'mock' | 'live';
  extractionModel: string;
  mappedRoleId: string | null;
  confirmedAt: string;
  createdAt: string;
  updatedAt: string;
}

export function loadJds(storage: Storage = localStorage): JdRecord[] {
  try {
    const value = JSON.parse(storage.getItem(JD_STORAGE_KEY) ?? '[]') as unknown;
    if (!Array.isArray(value)) return [];
    return value.filter((entry): entry is JdRecord => {
      if (!entry || typeof entry !== 'object') return false;
      const candidate = entry as Partial<JdRecord>;
      return Boolean(
        candidate.id &&
          candidate.rawText &&
          candidate.fields &&
          Array.isArray(candidate.fields.skills) &&
          Array.isArray(candidate.fields.responsibilities),
      );
    }).slice(0, MAX_JDS);
  } catch {
    return [];
  }
}

export function saveJds(records: JdRecord[], storage: Storage = localStorage): void {
  storage.setItem(JD_STORAGE_KEY, JSON.stringify(records.slice(0, MAX_JDS)));
}

export function makeJdId(): string {
  return `jd-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 8)}`;
}

export function cloneFields(fields: JdExtractionFields): JdExtractionFields {
  return {
    ...fields,
    responsibilities: [...fields.responsibilities],
    skills: [...fields.skills],
  };
}
