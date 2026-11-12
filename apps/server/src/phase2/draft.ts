import { z } from 'zod';
import {
  ACTION_WHITELIST,
  isActionName,
  type A2uiComponent,
  type AnalysisDraft,
  type AnalysisFact,
  type AnalysisNarrativeSection,
  type SurfaceDraft,
  type SurfaceDraftViewType,
} from '@tessera/protocol';
import { getSource } from '@tessera/career-data';
import { understandingSuggestionSchema } from '@tessera/user-understanding';
import { AGENT_COMPONENT_NAMES } from './catalog';

export const DRAFT_VIEW_TYPES = [
  'profile',
  'skill_comparison',
  'overlap',
  'condition_decision',
  'agent_summary',
  'custom',
] as const satisfies readonly SurfaceDraftViewType[];

const idPattern = /^[a-z0-9][a-z0-9-]*$/;

const draftComponentSchema = z
  .object({
    id: z.string().min(1).max(64),
    component: z.string().min(1).max(64),
  })
  .passthrough();

export const surfaceDraftSchema = z
  .object({
    viewType: z.enum(DRAFT_VIEW_TYPES),
    title: z.string().min(1).max(160),
    components: z.array(draftComponentSchema).min(1).max(200),
    dataModel: z.record(z.unknown()),
    sourceIds: z.array(z.string().min(1)).default([]),
    notes: z.string().max(1000).optional(),
    understandingSuggestions: z.array(understandingSuggestionSchema).max(3).optional(),
    basis: z
      .object({
        usedProfile: z.array(z.string().max(120)).max(8).optional(),
        usedUnderstanding: z.array(z.string().max(160)).max(8).optional(),
        assumptions: z.array(z.string().max(200)).max(6).optional(),
        unknowns: z.array(z.string().max(200)).max(6).optional(),
        sensitivity: z.array(z.string().max(240)).max(6).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export type DraftValidationCode =
  | 'INVALID_JSON'
  | 'INVALID_DRAFT'
  | 'INVALID_A2UI'
  | 'UNKNOWN_SOURCE'
  | 'INVALID_ACTION'
  | 'INVALID_BINDING'
  | 'UNSAFE_CONTENT'
  | 'BUDGET_EXCEEDED';

export class DraftError extends Error {
  readonly code: DraftValidationCode;
  readonly issues: string[];

  constructor(code: DraftValidationCode, issues: string[]) {
    super(issues.join('; '));
    this.name = 'DraftError';
    this.code = code;
    this.issues = issues;
  }
}

export interface DraftLimits {
  maxComponents: number;
  maxDepth: number;
}

function stripFence(content: string): string {
  const trimmed = content.trim();
  if (!trimmed.startsWith('```')) return trimmed;
  return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
}

const analysisText = z.string().trim().min(1).max(1400);
const analysisShort = z.string().trim().min(1).max(400);

const analysisNarrativeSchema = z.object({
  summary: analysisText,
  sections: z
    .array(
      z.object({
        heading: z.string().trim().min(1).max(80),
        body: z.string().trim().min(1).max(900),
      }),
    )
    .max(4),
  nextSteps: z.array(analysisShort).max(4),
});

const analysisBasisSchema = z.object({
  usedProfile: z.array(analysisShort).max(8),
  usedUnderstanding: z.array(analysisShort).max(8),
  assumptions: z.array(analysisShort).max(6),
  unknowns: z.array(analysisShort).max(6),
  sensitivity: z.array(analysisShort).max(6),
});

const analysisFactSchema = z.object({
  statement: analysisShort,
  sourceIds: z.array(z.string().min(1)).min(1).max(4),
});

const analysisVisualSchema = z.object({
  viewType: z.enum(DRAFT_VIEW_TYPES),
  components: z.array(draftComponentSchema).min(1).max(200),
  dataModel: z.record(z.unknown()),
  notes: z.string().max(1000).optional(),
});

export const analysisDraftSchema = z
  .object({
    responseType: z.enum(['visual', 'answer']),
    title: z.string().trim().min(1).max(160),
    conclusion: analysisText,
    narrative: analysisNarrativeSchema,
    facts: z.array(analysisFactSchema).max(8).default([]),
    sourceIds: z.array(z.string().min(1)).max(8).default([]),
    basis: analysisBasisSchema,
    understandingSuggestions: z.array(understandingSuggestionSchema).max(3).optional(),
    visual: analysisVisualSchema.optional(),
  })
  .strict();

const legacySurfaceSchema = z
  .object({
    viewType: z.enum(DRAFT_VIEW_TYPES),
    title: z.string().trim().min(1).max(160),
    components: z.array(draftComponentSchema).min(1).max(200),
    dataModel: z.record(z.unknown()),
    sourceIds: z.array(z.string().min(1)).max(8).default([]),
    notes: z.string().max(1000).optional(),
    understandingSuggestions: z.array(understandingSuggestionSchema).max(3).optional(),
    basis: analysisBasisSchema.partial().optional(),
  })
  .strict();

function normalizeLegacyAnalysis(input: unknown): unknown {
  if (!input || typeof input !== 'object') return input;
  const value = input as Record<string, unknown>;
  if ('responseType' in value) return value;
  if (!('components' in value) || !('viewType' in value)) return value;
  const legacy = legacySurfaceSchema.parse(value);
  return {
    responseType: 'visual',
    title: legacy.title,
    conclusion: legacy.notes ?? legacy.title,
    narrative: {
      summary: legacy.notes ?? `${legacy.title} 的可视化分析。`,
      sections: [],
      nextSteps: [],
    },
    facts: [],
    sourceIds: legacy.sourceIds,
    basis: {
      usedProfile: [],
      usedUnderstanding: [],
      assumptions: [],
      unknowns: [],
      sensitivity: [],
    },
    understandingSuggestions: legacy.understandingSuggestions,
    visual: {
      viewType: legacy.viewType,
      components: legacy.components,
      dataModel: legacy.dataModel,
      notes: legacy.notes,
    },
  };
}

function validateAnalysisText(value: string, issues: string[]): void {
  const unsafe = /<script\b|javascript:|data:text\/html|\bon[a-z]+\s*=/i;
  const salaryClaim = /(薪资|工资|年薪|月薪|薪酬|salary|compensation)[^。.;]{0,60}(?:\d+(?:\.\d+)?\s*(?:k|K|万|元|块|\/月|\/年)|[¥￥]\s*\d+)/i;
  if (unsafe.test(value)) issues.push(`Unsafe string content detected: ${value.slice(0, 80)}`);
  if (salaryClaim.test(value)) {
    issues.push(`Salary claim is not allowed without a SalaryObservation: ${value.slice(0, 80)}`);
  }
}

export interface ValidatedAnalysis {
  analysis: AnalysisDraft;
  visualDraft: SurfaceDraft | null;
  componentCount: number;
}

export function validateAnalysisDraft(input: unknown, limits: DraftLimits): ValidatedAnalysis {
  const normalized = normalizeLegacyAnalysis(input);
  const parsed = analysisDraftSchema.safeParse(normalized);
  if (!parsed.success) {
    throw new DraftError(
      'INVALID_DRAFT',
      parsed.error.issues.slice(0, 8).map((issue) => `${issue.path.join('.')}: ${issue.message}`),
    );
  }
  const draft = parsed.data;
  const issues: string[] = [];

  if (draft.responseType === 'answer' && draft.visual) {
    issues.push('responseType=answer must not include a visual surface.');
  }
  if (draft.responseType === 'visual' && !draft.visual) {
    issues.push('responseType=visual requires a visual surface.');
  }

  const knownSources = new Set<string>();
  for (const sourceId of draft.sourceIds) {
    if (!getSource(sourceId)) issues.push(`Unknown sourceId: ${sourceId}`);
    else knownSources.add(sourceId);
  }
  for (const fact of draft.facts) {
    for (const sourceId of fact.sourceIds) {
      if (!getSource(sourceId)) issues.push(`Unknown sourceId in fact: ${sourceId}`);
      else knownSources.add(sourceId);
    }
  }
  validateAnalysisText(draft.title, issues);
  validateAnalysisText(draft.conclusion, issues);
  validateAnalysisText(draft.narrative.summary, issues);
  for (const section of draft.narrative.sections) {
    validateAnalysisText(section.heading, issues);
    validateAnalysisText(section.body, issues);
  }
  for (const step of draft.narrative.nextSteps) validateAnalysisText(step, issues);
  for (const fact of draft.facts) validateAnalysisText(fact.statement, issues);

  let visualDraft: SurfaceDraft | null = null;
  let componentCount = 0;
  if (draft.visual) {
    if (draft.visual.components.length > limits.maxComponents) {
      issues.push(`Surface exceeds component budget: ${draft.visual.components.length} > ${limits.maxComponents}`);
    }
    visualDraft = {
      viewType: draft.visual.viewType,
      title: draft.title,
      components: draft.visual.components,
      dataModel: draft.visual.dataModel,
      sourceIds: [...knownSources],
      notes: draft.visual.notes ?? draft.conclusion,
      understandingSuggestions: draft.understandingSuggestions,
      basis: draft.basis,
    };
    componentCount = draft.visual.components.length;
    try {
      visualDraft = validateDraft(visualDraft, limits);
    } catch (error) {
      if (error instanceof DraftError) issues.push(...error.issues);
      else throw error;
    }
  }

  if (issues.length > 0) throw new DraftError('INVALID_DRAFT', issues);
  return { analysis: draft, visualDraft, componentCount };
}

export function parseDraftJson(content: string): unknown {
  const text = stripFence(content);
  if (!text) throw new DraftError('INVALID_JSON', ['Model returned empty JSON.']);
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1));
      } catch {
        // fall through
      }
    }
    throw new DraftError('INVALID_JSON', ['Model output is not valid JSON.']);
  }
}

function walk(value: unknown, visit: (value: unknown) => void): void {
  visit(value);
  if (Array.isArray(value)) {
    for (const item of value) walk(item, visit);
    return;
  }
  if (value && typeof value === 'object') {
    for (const item of Object.values(value as Record<string, unknown>)) walk(item, visit);
  }
}

function resolvePointer(root: unknown, pointer: string): { exists: boolean; value?: unknown } {
  if (pointer === '' || pointer === '/') return { exists: true, value: root };
  if (!pointer.startsWith('/')) return { exists: false };
  let current: unknown = root;
  for (const rawSegment of pointer.slice(1).split('/')) {
    const segment = rawSegment.replace(/~1/g, '/').replace(/~0/g, '~');
    if (Array.isArray(current)) {
      const index = Number(segment);
      if (!Number.isInteger(index) || index < 0 || index >= current.length) {
        return { exists: false };
      }
      current = current[index];
    } else if (current && typeof current === 'object' && segment in current) {
      current = (current as Record<string, unknown>)[segment];
    } else {
      return { exists: false };
    }
  }
  return { exists: true, value: current };
}

function collectSourceIds(draft: SurfaceDraft): string[] {
  const ids = new Set<string>(draft.sourceIds);
  walk(draft.components, (value) => {
    if (!value || typeof value !== 'object') return;
    const record = value as Record<string, unknown>;
    if (typeof record.sourceId === 'string') ids.add(record.sourceId);
    if (Array.isArray(record.sourceIds)) {
      for (const id of record.sourceIds) if (typeof id === 'string') ids.add(id);
    }
  });
  walk(draft.dataModel, (value) => {
    if (!value || typeof value !== 'object') return;
    const record = value as Record<string, unknown>;
    if (typeof record.sourceId === 'string') ids.add(record.sourceId);
    if (Array.isArray(record.sourceIds)) {
      for (const id of record.sourceIds) if (typeof id === 'string') ids.add(id);
    }
  });
  return [...ids];
}

function validateUnsafeStrings(draft: SurfaceDraft, issues: string[]): void {
  const unsafe = /<script\b|javascript:|data:text\/html|\bon[a-z]+\s*=/i;
  const salaryClaim = /(薪资|工资|年薪|月薪|薪酬|salary|compensation)[^。.;]{0,60}(?:\d+(?:\.\d+)?\s*(?:k|K|万|元|块|\/月|\/年)|[¥￥]\s*\d+)/i;
  walk(draft, (value) => {
    if (typeof value !== 'string') return;
    if (unsafe.test(value)) {
      issues.push(`Unsafe string content detected: ${value.slice(0, 80)}`);
    }
    if (salaryClaim.test(value)) {
      issues.push(`Salary claim is not allowed without a SalaryObservation: ${value.slice(0, 80)}`);
    }
  });
}

function validateAction(action: unknown, issues: string[]): void {
  if (!action || typeof action !== 'object') {
    issues.push('action must be an object');
    return;
  }
  const record = action as Record<string, unknown>;
  if (record.functionCall) {
    issues.push('functionCall actions are not allowed in Phase 2A');
    return;
  }
  const event = record.event;
  if (!event || typeof event !== 'object') {
    issues.push('action must contain event');
    return;
  }
  const name = (event as Record<string, unknown>).name;
  if (!isActionName(name)) {
    issues.push(`Action "${String(name)}" is not in the server whitelist (${ACTION_WHITELIST.join(', ')})`);
  }
}

function validateBindings(draft: SurfaceDraft, issues: string[]): void {
  walk(draft.components, (value) => {
    if (!value || typeof value !== 'object') return;
    const path = (value as Record<string, unknown>).path;
    if (typeof path === 'string' && !resolvePointer(draft.dataModel, path).exists) {
      issues.push(`Data binding path does not exist in dataModel: ${path}`);
    }
  });
}

function validateTree(draft: SurfaceDraft, limits: DraftLimits, issues: string[]): void {
  const components = draft.components as A2uiComponent[];
  const byId = new Map<string, A2uiComponent>();
  for (const component of components) {
    if (!idPattern.test(component.id)) {
      issues.push(`Component id must match ${idPattern}: ${component.id}`);
    }
    if (byId.has(component.id)) issues.push(`Duplicate component id: ${component.id}`);
    byId.set(component.id, component);
    if (!AGENT_COMPONENT_NAMES.includes(component.component)) {
      issues.push(`Component "${component.component}" is not in the agent catalog`);
    }
    if (component.action) validateAction(component.action, issues);
  }

  if (!byId.has('root')) issues.push('Draft must contain a root component with id "root"');
  if (components.length > limits.maxComponents) {
    issues.push(`Too many components: ${components.length} > ${limits.maxComponents}`);
  }

  const visited = new Set<string>();
  function visit(id: string, depth: number): void {
    if (depth > limits.maxDepth) {
      issues.push(`Component tree too deep at ${id}: ${depth} > ${limits.maxDepth}`);
      return;
    }
    const component = byId.get(id);
    if (!component) {
      issues.push(`Referenced component does not exist: ${id}`);
      return;
    }
    if (visited.has(id)) return;
    visited.add(id);

    const childRefs: string[] = [];
    if (typeof component.child === 'string') childRefs.push(component.child);
    if (Array.isArray(component.children)) {
      for (const child of component.children) {
        if (typeof child === 'string') childRefs.push(child);
        else if (child && typeof child === 'object' && typeof (child as Record<string, unknown>).componentId === 'string') {
          // Dynamic list template; validation of the template's component happens separately.
          break;
        }
      }
    }
    for (const child of childRefs) visit(child, depth + 1);
  }
  visit('root', 0);
}

export function validateDraft(
  input: unknown,
  limits: DraftLimits,
): SurfaceDraft {
  const parsed = surfaceDraftSchema.safeParse(input);
  if (!parsed.success) {
    throw new DraftError(
      'INVALID_DRAFT',
      parsed.error.issues.map((issue) => `${issue.path.join('.') || 'draft'}: ${issue.message}`),
    );
  }

  const draft = parsed.data as SurfaceDraft;
  const issues: string[] = [];
  validateUnsafeStrings(draft, issues);
  validateTree(draft, limits, issues);
  validateBindings(draft, issues);

  for (const sourceId of collectSourceIds(draft)) {
    if (!getSource(sourceId)) issues.push(`Unknown sourceId: ${sourceId}`);
  }

  if (JSON.stringify(draft.dataModel).length > 100_000) {
    issues.push('dataModel is too large (max 100 KB)');
  }

  if (issues.length > 0) {
    throw new DraftError(
      issues.some((issue) => issue.startsWith('Unknown sourceId')) ? 'UNKNOWN_SOURCE' : 'INVALID_DRAFT',
      issues,
    );
  }

  return draft;
}

export function formatDraftIssues(error: unknown): string[] {
  if (error instanceof DraftError) return error.issues;
  return [error instanceof Error ? error.message : String(error)];
}
