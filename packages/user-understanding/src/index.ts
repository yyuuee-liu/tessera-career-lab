import { z } from 'zod';

export const UNDERSTANDING_DIMENSIONS = [
  'background',
  'skills',
  'goals',
  'values',
  'constraints',
  'risk',
  'workStyle',
  'decisionCriteria',
] as const;
export type UnderstandingDimension = (typeof UNDERSTANDING_DIMENSIONS)[number];

export const UNDERSTANDING_STATUSES = ['confirmed', 'hypothesis', 'open', 'rejected'] as const;
export type UnderstandingStatus = (typeof UNDERSTANDING_STATUSES)[number];

export const UNDERSTANDING_SOURCES = ['profile', 'conversation', 'action', 'ai_inference', 'user'] as const;
export type UnderstandingSource = (typeof UNDERSTANDING_SOURCES)[number];

const shortText = z.string().trim().min(1).max(240);

export const understandingSuggestionSchema = z.object({
  dimension: z.enum(UNDERSTANDING_DIMENSIONS),
  statement: shortText,
  impact: z.enum(['high', 'medium', 'low']).default('medium'),
});
export type UnderstandingSuggestion = z.infer<typeof understandingSuggestionSchema>;

export const understandingItemSchema = z.object({
  id: z.string().min(1),
  dimension: z.enum(UNDERSTANDING_DIMENSIONS),
  statement: shortText,
  status: z.enum(UNDERSTANDING_STATUSES),
  source: z.enum(UNDERSTANDING_SOURCES),
  sourceRefs: z.array(z.string()).default([]),
  profilePath: z.string().optional(),
  impact: z.enum(['high', 'medium', 'low']).default('medium'),
  userNote: z.string().max(500).optional(),
  mergedFrom: z.array(z.string()).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type UnderstandingItem = z.infer<typeof understandingItemSchema>;

export const userUnderstandingSchema = z.object({
  schemaVersion: z.literal(1),
  items: z.array(understandingItemSchema),
  updatedAt: z.string(),
});
export type UserUnderstanding = z.infer<typeof userUnderstandingSchema>;

export const UNDERSTANDING_STORAGE_KEY = 'tessera.career-lab.understanding.v1';

export function createEmptyUnderstanding(now = new Date().toISOString()): UserUnderstanding {
  return { schemaVersion: 1, items: [], updatedAt: now };
}

function id(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function loadUnderstanding(storage: Pick<Storage, 'getItem'>): UserUnderstanding | null {
  const raw = storage.getItem(UNDERSTANDING_STORAGE_KEY);
  if (!raw) return null;
  try {
    const result = userUnderstandingSchema.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function saveUnderstanding(storage: Pick<Storage, 'setItem'>, value: UserUnderstanding): void {
  storage.setItem(UNDERSTANDING_STORAGE_KEY, JSON.stringify(value));
}

export function normalizeStatement(value: string): string {
  return value.trim().toLowerCase().replace(/[\s，。；、,.!?！？]/g, '');
}

export function addOrMergeSuggestion(
  understanding: UserUnderstanding,
  suggestion: UnderstandingSuggestion,
  sourceRefs: string[],
  now = new Date().toISOString(),
): { understanding: UserUnderstanding; item: UnderstandingItem; added: boolean } {
  const existing = understanding.items.find(
    (item) =>
      item.dimension === suggestion.dimension &&
      normalizeStatement(item.statement) === normalizeStatement(suggestion.statement),
  );
  if (existing) {
    const merged: UnderstandingItem = {
      ...existing,
      sourceRefs: [...new Set([...existing.sourceRefs, ...sourceRefs])],
      updatedAt: now,
    };
    return {
      understanding: {
        ...understanding,
        items: understanding.items.map((item) => (item.id === existing.id ? merged : item)),
        updatedAt: now,
      },
      item: merged,
      added: false,
    };
  }
  const item: UnderstandingItem = {
    id: `understanding-${id()}`,
    dimension: suggestion.dimension,
    statement: suggestion.statement.trim(),
    status: 'hypothesis',
    source: 'ai_inference',
    sourceRefs,
    impact: suggestion.impact,
    createdAt: now,
    updatedAt: now,
  };
  return {
    understanding: { ...understanding, items: [...understanding.items, item], updatedAt: now },
    item,
    added: true,
  };
}

export function addUserItem(
  understanding: UserUnderstanding,
  input: Pick<UnderstandingItem, 'dimension' | 'statement'> &
    Partial<Pick<UnderstandingItem, 'impact' | 'status' | 'sourceRefs' | 'userNote'>>,
  now = new Date().toISOString(),
): { understanding: UserUnderstanding; item: UnderstandingItem } {
  const item: UnderstandingItem = {
    id: `understanding-${id()}`,
    dimension: input.dimension,
    statement: input.statement.trim(),
    status: input.status ?? 'confirmed',
    source: 'user',
    sourceRefs: input.sourceRefs ?? [],
    impact: input.impact ?? 'high',
    userNote: input.userNote,
    createdAt: now,
    updatedAt: now,
  };
  return { understanding: { ...understanding, items: [...understanding.items, item], updatedAt: now }, item };
}

export function updateItem(
  understanding: UserUnderstanding,
  itemId: string,
  patch: Partial<Pick<UnderstandingItem, 'statement' | 'dimension' | 'status' | 'impact' | 'userNote'>>,
  now = new Date().toISOString(),
): UserUnderstanding {
  return {
    ...understanding,
    items: understanding.items.map((item) =>
      item.id === itemId
        ? { ...item, ...patch, source: 'user', updatedAt: now }
        : item,
    ),
    updatedAt: now,
  };
}

export function rejectItem(understanding: UserUnderstanding, itemId: string, now = new Date().toISOString()): UserUnderstanding {
  return updateItem(understanding, itemId, { status: 'rejected' }, now);
}

export function confirmItem(understanding: UserUnderstanding, itemId: string, now = new Date().toISOString()): UserUnderstanding {
  const target = understanding.items.find((item) => item.id === itemId);
  if (!target) return understanding;
  return {
    ...understanding,
    items: understanding.items.map((item) => {
      if (item.id === itemId) return { ...item, status: 'confirmed', source: 'user', updatedAt: now };
      // A newly confirmed preference supersedes older *hypotheses* in the same
      // dimension. Confirmed facts and facts from Profile remain untouched.
      if (item.status === 'hypothesis' && item.dimension === target.dimension && item.id !== itemId) {
        return { ...item, status: 'rejected', updatedAt: now };
      }
      return item;
    }),
    updatedAt: now,
  };
}

export function deleteItem(understanding: UserUnderstanding, itemId: string, now = new Date().toISOString()): UserUnderstanding {
  return { ...understanding, items: understanding.items.filter((item) => item.id !== itemId), updatedAt: now };
}

export function mergeItems(
  understanding: UserUnderstanding,
  sourceId: string,
  targetId: string,
  now = new Date().toISOString(),
): UserUnderstanding {
  if (sourceId === targetId) return understanding;
  const source = understanding.items.find((item) => item.id === sourceId);
  const target = understanding.items.find((item) => item.id === targetId);
  if (!source || !target) return understanding;
  const merged: UnderstandingItem = {
    ...target,
    status: target.status === 'confirmed' || source.status === 'confirmed' ? 'confirmed' : target.status,
    sourceRefs: [...new Set([...target.sourceRefs, ...source.sourceRefs])],
    mergedFrom: [...new Set([...(target.mergedFrom ?? []), source.id, ...(source.mergedFrom ?? [])])],
    updatedAt: now,
  };
  return {
    ...understanding,
    items: understanding.items
      .filter((item) => item.id !== sourceId)
      .map((item) => (item.id === targetId ? merged : item)),
    updatedAt: now,
  };
}

export function effectiveUnderstandingItems(understanding: UserUnderstanding): UnderstandingItem[] {
  return understanding.items.filter((item) => item.status !== 'rejected');
}

export type ClarificationType = 'single' | 'multi' | 'slider' | 'text';

export interface ClarificationQuestion {
  id: string;
  dimension: UnderstandingDimension;
  prompt: string;
  type: ClarificationType;
  options?: Array<{ value: string; label: string }>;
  min?: number;
  max?: number;
  step?: number;
  why: string;
  impact: string;
  required?: boolean;
}

export interface ClarificationAnswer {
  questionId: string;
  question: string;
  dimension: UnderstandingDimension;
  type: ClarificationType;
  value: string | string[] | number;
  skipped: boolean;
  why: string;
  impact: string;
}

export interface ClarificationRecord {
  stage: string;
  taskId: string;
  questions: ClarificationQuestion[];
  answers: ClarificationAnswer[];
  skipped: boolean;
  createdAt: string;
}

export interface AnalysisFeedback {
  verdict: 'agree' | 'partial' | 'disagree';
  reason?: string;
  targetGenerationId?: string;
  at: string;
}

export const clarificationAnswerSchema = z.object({
  questionId: z.string(),
  question: z.string(),
  dimension: z.enum(UNDERSTANDING_DIMENSIONS),
  type: z.enum(['single', 'multi', 'slider', 'text']),
  value: z.union([z.string(), z.array(z.string()), z.number()]),
  skipped: z.boolean(),
  why: z.string(),
  impact: z.string(),
});

export const analysisFeedbackSchema = z.object({
  verdict: z.enum(['agree', 'partial', 'disagree']),
  reason: z.string().max(500).optional(),
  targetGenerationId: z.string().optional(),
  at: z.string(),
});
