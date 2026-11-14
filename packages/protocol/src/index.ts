/**
 * Shared, framework-free contracts for Tessera Career Lab.
 *
 * Phase 0 established the A2UI v0.9 wire contract and the Workspace State
 * boundary. Phase 1 extends the same file with stage-aware state and intent
 * routing. Nothing here renders UI.
 */

/** A2UI wire version actually exercised by the React renderer in this repo. */
export const A2UI_WIRE_VERSION = 'v0.9' as const;

/** Catalog ID registered by both the mock agent and the browser renderer. */
export const TESSERA_CATALOG_ID = 'https://tessera.local/catalogs/career/v1.json';

import type { UserProfile } from '@tessera/user-profile';
import type {
  AnalysisFeedback,
  ClarificationAnswer,
  UnderstandingSuggestion,
  UserUnderstanding,
} from '@tessera/user-understanding';

export type A2uiWireVersion = typeof A2UI_WIRE_VERSION;

/** A single catalog component instance in an `updateComponents` message. */
export interface A2uiComponent {
  id: string;
  component: string;
  [prop: string]: unknown;
}

export interface CreateSurfaceMessage {
  version: A2uiWireVersion;
  createSurface: {
    surfaceId: string;
    catalogId: string;
    sendDataModel?: boolean;
    theme?: Record<string, unknown>;
  };
}

export interface UpdateComponentsMessage {
  version: A2uiWireVersion;
  updateComponents: {
    surfaceId: string;
    components: A2uiComponent[];
  };
}

export interface UpdateDataModelMessage {
  version: A2uiWireVersion;
  updateDataModel: {
    surfaceId: string;
    path?: string;
    value: unknown;
  };
}

export interface DeleteSurfaceMessage {
  version: A2uiWireVersion;
  deleteSurface: {
    surfaceId: string;
  };
}

export type A2uiMessage =
  | CreateSurfaceMessage
  | UpdateComponentsMessage
  | UpdateDataModelMessage
  | DeleteSurfaceMessage;

export function createSurface(
  surfaceId: string,
  catalogId: string = TESSERA_CATALOG_ID,
  options: { sendDataModel?: boolean; theme?: Record<string, unknown> } = {},
): CreateSurfaceMessage {
  return {
    version: A2UI_WIRE_VERSION,
    createSurface: {
      surfaceId,
      catalogId,
      sendDataModel: options.sendDataModel ?? true,
      ...(options.theme ? { theme: options.theme } : {}),
    },
  };
}

export function updateComponents(
  surfaceId: string,
  components: A2uiComponent[],
): UpdateComponentsMessage {
  return {
    version: A2UI_WIRE_VERSION,
    updateComponents: { surfaceId, components },
  };
}

export function updateDataModel(
  surfaceId: string,
  path: string,
  value: unknown,
): UpdateDataModelMessage {
  return {
    version: A2UI_WIRE_VERSION,
    updateDataModel: { surfaceId, path, value },
  };
}

/* ------------------------------------------------------------------ */
/* Stages, intents, Workspace State                                    */
/* ------------------------------------------------------------------ */

export const STAGE_ORDER = ['explore', 'compare', 'decide', 'prepare'] as const;

export type StageId = (typeof STAGE_ORDER)[number];

/** Kept as an alias so Phase 0 code and docs keep working. */
export type ModuleId = StageId;

export interface StageDefinition {
  id: StageId;
  index: number;
  label: string;
  shortLabel: string;
  description: string;
}

export const STAGES: StageDefinition[] = [
  {
    id: 'explore',
    index: 1,
    label: '探索职业',
    shortLabel: '探索',
    description: '搜索职业、阅读画像，决定哪些职业值得继续看。',
  },
  {
    id: 'compare',
    index: 2,
    label: '比较选择',
    shortLabel: '比较',
    description: '把 2–4 个职业放在一起，看职责、技能和交付物的差异。',
  },
  {
    id: 'decide',
    index: 3,
    label: '梳理决策',
    shortLabel: '决策',
    description: '写下偏好与硬约束，区分满足、待确认和缺失信息。',
  },
  {
    id: 'prepare',
    index: 4,
    label: '准备行动',
    shortLabel: '准备',
    description: '把目标职业拆成可执行的准备清单。',
  },
];

export function isStageId(value: unknown): value is StageId {
  return typeof value === 'string' && (STAGE_ORDER as readonly string[]).includes(value);
}

export type ComparisonDimension =
  | 'responsibilities'
  | 'skills'
  | 'deliverables'
  | 'growth'
  | 'evidence';

export type TaskIntentKind = StageId | 'resume' | 'clarify';

export interface RoutedIntent {
  kind: TaskIntentKind;
  stage: StageId;
  roleIds?: string[];
  targetRoleId?: string;
  roleMode?: 'replace' | 'add';
  narrative: string;
  confidence: 'high' | 'low';
  clarification?: string;
}

export interface ActiveTask {
  module: StageId;
  intent: string;
  surfaceId: string | null;
  narrative: string;
  updatedAt: string;
}

export interface SavedFinding {
  id: string;
  module: StageId;
  title: string;
  body: string;
  sourceIds: string[];
  createdAt: string;
}

export interface PreparationItem {
  id: string;
  roleId: string;
  label: string;
  done: boolean;
  sourceIds: string[];
  group?: 'skill' | 'deliverable';
}

export interface InterviewAttempt {
  id: string;
  roleId: string;
  question: string;
  answer: string;
  feedback: string[];
  createdAt: string;
}

export interface WorkspacePreferences {
  region: string;
  workStyle: string;
  contentFocus: string;
  learningInvestment: string;
  incomeImportance: string;
  unknowns: string[];
}

export interface StageMeta {
  /** Fingerprint of the inputs the last generated surface was built from. */
  builtFrom: string | null;
  lastVisitedAt: string | null;
}

export type StageMetaMap = Record<StageId, StageMeta>;

/**
 * Single authoritative application state. It deliberately contains no A2UI
 * component payloads: surfaces are projections that can be regenerated.
 */
export interface WorkspaceState {
  schemaVersion: 2;
  selectedRoleIds: string[];
  comparisonRoleIds: string[];
  comparisonDimensions: ComparisonDimension[];
  preferences: WorkspacePreferences;
  constraints: {
    mustHave: string[];
    avoid: string[];
  };
  savedFindings: SavedFinding[];
  preparationItems: PreparationItem[];
  interviewAttempts: InterviewAttempt[];
  activeTask: ActiveTask;
  /** Phase 1 additions */
  activeStage: StageId;
  focusedRoleId: string | null;
  targetRoleId: string | null;
  stageMeta: StageMetaMap;
  updatedAt: string;
}

function initialStageMeta(): StageMetaMap {
  return {
    explore: { builtFrom: null, lastVisitedAt: null },
    compare: { builtFrom: null, lastVisitedAt: null },
    decide: { builtFrom: null, lastVisitedAt: null },
    prepare: { builtFrom: null, lastVisitedAt: null },
  };
}

export function createInitialWorkspace(now: string = new Date().toISOString()): WorkspaceState {
  return {
    schemaVersion: 2,
    selectedRoleIds: [],
    comparisonRoleIds: [],
    comparisonDimensions: ['responsibilities', 'skills'],
    preferences: {
      region: '',
      workStyle: '',
      contentFocus: '',
      learningInvestment: '',
      incomeImportance: '',
      unknowns: [],
    },
    constraints: {
      mustHave: [],
      avoid: [],
    },
    savedFindings: [],
    preparationItems: [],
    interviewAttempts: [],
    activeTask: {
      module: 'explore',
      intent: 'explore_role',
      surfaceId: null,
      narrative: '探索一个职业，看看它是否值得继续了解。',
      updatedAt: now,
    },
    activeStage: 'explore',
    focusedRoleId: null,
    targetRoleId: null,
    stageMeta: initialStageMeta(),
    updatedAt: now,
  };
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

/**
 * Migrate Phase 0 (schemaVersion 1) or partially persisted state to v2.
 * Unknown/invalid values fall back to safe defaults; we never discard a valid
 * role selection just because a new field is missing.
 */
export function migrateWorkspace(input: unknown, now: string = new Date().toISOString()): WorkspaceState {
  const initial = createInitialWorkspace(now);
  if (!input || typeof input !== 'object') return initial;

  const raw = input as Record<string, unknown>;
  const activeStage = isStageId(raw.activeStage)
    ? raw.activeStage
    : isStageId(raw.activeTask && (raw.activeTask as Record<string, unknown>).module)
      ? ((raw.activeTask as Record<string, unknown>).module as StageId)
      : 'explore';

  const rawPreferences =
    raw.preferences && typeof raw.preferences === 'object'
      ? (raw.preferences as Record<string, unknown>)
      : {};
  const rawConstraints =
    raw.constraints && typeof raw.constraints === 'object'
      ? (raw.constraints as Record<string, unknown>)
      : {};
  const rawStageMeta =
    raw.stageMeta && typeof raw.stageMeta === 'object'
      ? (raw.stageMeta as Record<string, unknown>)
      : {};

  const stageMeta = initialStageMeta();
  for (const stage of STAGE_ORDER) {
    const entry = rawStageMeta[stage];
    if (entry && typeof entry === 'object') {
      const typed = entry as Record<string, unknown>;
      stageMeta[stage] = {
        builtFrom: typeof typed.builtFrom === 'string' ? typed.builtFrom : null,
        lastVisitedAt: typeof typed.lastVisitedAt === 'string' ? typed.lastVisitedAt : null,
      };
    }
  }

  return {
    ...initial,
    selectedRoleIds: asStringArray(raw.selectedRoleIds),
    comparisonRoleIds: asStringArray(raw.comparisonRoleIds).slice(0, 4),
    comparisonDimensions:
      asStringArray(raw.comparisonDimensions).length > 0
        ? (asStringArray(raw.comparisonDimensions) as ComparisonDimension[])
        : initial.comparisonDimensions,
    preferences: {
      region: typeof rawPreferences.region === 'string' ? rawPreferences.region : '',
      workStyle: typeof rawPreferences.workStyle === 'string' ? rawPreferences.workStyle : '',
      contentFocus:
        typeof rawPreferences.contentFocus === 'string' ? rawPreferences.contentFocus : '',
      learningInvestment:
        typeof rawPreferences.learningInvestment === 'string'
          ? rawPreferences.learningInvestment
          : '',
      incomeImportance:
        typeof rawPreferences.incomeImportance === 'string'
          ? rawPreferences.incomeImportance
          : '',
      unknowns: asStringArray(rawPreferences.unknowns),
    },
    constraints: {
      mustHave: asStringArray(rawConstraints.mustHave),
      avoid: asStringArray(rawConstraints.avoid),
    },
    savedFindings: Array.isArray(raw.savedFindings)
      ? (raw.savedFindings as SavedFinding[])
      : [],
    preparationItems: Array.isArray(raw.preparationItems)
      ? (raw.preparationItems as PreparationItem[])
      : [],
    interviewAttempts: Array.isArray(raw.interviewAttempts)
      ? (raw.interviewAttempts as InterviewAttempt[])
      : [],
    activeStage,
    focusedRoleId: typeof raw.focusedRoleId === 'string' ? raw.focusedRoleId : null,
    targetRoleId: typeof raw.targetRoleId === 'string' ? raw.targetRoleId : null,
    stageMeta,
    activeTask: {
      module: isStageId(raw.activeTask && (raw.activeTask as Record<string, unknown>).module)
        ? ((raw.activeTask as Record<string, unknown>).module as StageId)
        : activeStage,
      intent:
        raw.activeTask && typeof (raw.activeTask as Record<string, unknown>).intent === 'string'
          ? ((raw.activeTask as Record<string, unknown>).intent as string)
          : 'resume_workspace',
      surfaceId:
        raw.activeTask && typeof (raw.activeTask as Record<string, unknown>).surfaceId === 'string'
          ? ((raw.activeTask as Record<string, unknown>).surfaceId as string)
          : null,
      narrative:
        raw.activeTask && typeof (raw.activeTask as Record<string, unknown>).narrative === 'string'
          ? ((raw.activeTask as Record<string, unknown>).narrative as string)
          : initial.activeTask.narrative,
      updatedAt:
        raw.activeTask && typeof (raw.activeTask as Record<string, unknown>).updatedAt === 'string'
          ? ((raw.activeTask as Record<string, unknown>).updatedAt as string)
          : now,
    },
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : now,
  };
}

export function isWorkspaceState(value: unknown): value is WorkspaceState {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<WorkspaceState>;
  return (
    candidate.schemaVersion === 2 &&
    Array.isArray(candidate.selectedRoleIds) &&
    Array.isArray(candidate.comparisonRoleIds) &&
    Array.isArray(candidate.comparisonDimensions) &&
    Boolean(candidate.preferences) &&
    typeof candidate.preferences === 'object' &&
    Boolean(candidate.constraints) &&
    typeof candidate.constraints === 'object' &&
    Array.isArray(candidate.savedFindings) &&
    Array.isArray(candidate.preparationItems) &&
    Array.isArray(candidate.interviewAttempts) &&
    Boolean(candidate.activeTask) &&
    typeof candidate.activeTask === 'object' &&
    isStageId(candidate.activeStage) &&
    typeof candidate.updatedAt === 'string'
  );
}

function hashString(input: string): string {
  let hash = 5381;
  for (let index = 0; index < input.length; index += 1) {
    hash = (hash * 33) ^ input.charCodeAt(index);
  }
  return (hash >>> 0).toString(36);
}

/**
 * Fingerprint of the inputs a stage surface is generated from. Used to show
 * "待更新" without deleting any user output.
 */
export function stageFingerprint(workspace: WorkspaceState, stage: StageId): string {
  switch (stage) {
    case 'explore':
      return hashString(
        JSON.stringify({ focusedRoleId: workspace.focusedRoleId, selected: workspace.selectedRoleIds }),
      );
    case 'compare':
      return hashString(
        JSON.stringify({
          roles: workspace.comparisonRoleIds,
          dimensions: workspace.comparisonDimensions,
        }),
      );
    case 'decide':
      return hashString(
        JSON.stringify({
          roles: workspace.comparisonRoleIds,
          preferences: workspace.preferences,
          constraints: workspace.constraints,
        }),
      );
    case 'prepare':
      return hashString(
        JSON.stringify({
          targetRoleId: workspace.targetRoleId,
          preferences: workspace.preferences,
          items: workspace.preparationItems.map((item) => item.id),
        }),
      );
  }
}

/* ------------------------------------------------------------------ */
/* Action contract                                                     */
/* ------------------------------------------------------------------ */

export const ACTION_WHITELIST = [
  'select_role',
  'focus_role',
  'add_to_compare',
  'remove_from_compare',
  'set_comparison_roles',
  'change_dimension',
  'set_stage',
  'navigate_stage',
  'update_preference',
  'update_constraints',
  'set_target_role',
  'save_decision_note',
  'toggle_preparation_item',
  'generate_plan',
  'submit_interview_answer',
] as const;

export type ActionName = (typeof ACTION_WHITELIST)[number];

export interface ActionDefinition {
  requiredContext: readonly string[];
  implemented: boolean;
}

export const ACTION_DEFINITIONS: Record<ActionName, ActionDefinition> = {
  select_role: { requiredContext: ['roleId'], implemented: true },
  focus_role: { requiredContext: ['roleId'], implemented: true },
  add_to_compare: { requiredContext: ['roleId'], implemented: true },
  remove_from_compare: { requiredContext: ['roleId'], implemented: true },
  set_comparison_roles: { requiredContext: ['roleIds'], implemented: true },
  change_dimension: { requiredContext: ['dimension'], implemented: true },
  set_stage: { requiredContext: ['stage'], implemented: true },
  navigate_stage: { requiredContext: ['stage'], implemented: true },
  update_preference: { requiredContext: ['key', 'value'], implemented: true },
  update_constraints: { requiredContext: ['key', 'value'], implemented: true },
  set_target_role: { requiredContext: ['roleId'], implemented: true },
  save_decision_note: { requiredContext: [], implemented: true },
  toggle_preparation_item: { requiredContext: ['itemId'], implemented: true },
  generate_plan: { requiredContext: ['roleId'], implemented: false },
  submit_interview_answer: { requiredContext: ['roleId', 'answer'], implemented: false },
};

export function isActionName(value: unknown): value is ActionName {
  return typeof value === 'string' && (ACTION_WHITELIST as readonly string[]).includes(value);
}

/**
 * Envelope the browser sends after an A2UI action reaches the app shell.
 * `surfaceId` and `sourceComponentId` come straight from A2UI's ActionPayload.
 */
export interface A2uiActionRequest {
  sessionId: string;
  surfaceId: string;
  name: ActionName;
  sourceComponentId: string;
  context: Record<string, unknown>;
  timestamp: string;
  /** Idempotency key for retries and duplicate clicks. */
  actionId?: string;
  /** Workspace revision the action was derived from. */
  baseRevision?: number;
  /** Surface generation this action belongs to. */
  surfaceEpoch?: number;
  /** Snapshot the mock agent uses to stay aligned with the client. */
  workspace?: WorkspaceState;
}

export interface A2uiActionResponse {
  ok: boolean;
  messages: A2uiMessage[];
  workspace: WorkspaceState;
  serverRevision?: number;
  surfaceEpoch?: number;
  deduplicated?: boolean;
  error?: {
    code: string;
    message: string;
  };
}

/* ------------------------------------------------------------------ */
/* Stage surface transport                                             */
/* ------------------------------------------------------------------ */

export interface A2uiSurfaceRequest {
  sessionId: string;
  stage: StageId;
  surfaceEpoch: number;
  fingerprint: string;
  workspace: WorkspaceState;
}

export interface A2uiSurfaceResponse {
  ok: boolean;
  sessionId: string;
  stage: StageId;
  surfaceId: string;
  surfaceEpoch: number;
  fingerprint: string;
  messages: A2uiMessage[];
  mode: 'mock' | 'live';
  serverRevision?: number;
  error?: {
    code: string;
    message: string;
  };
}

export interface IntentRequest {
  sessionId?: string;
  text: string;
  workspace: WorkspaceState;
}

export interface IntentResponse {
  ok: boolean;
  intent: RoutedIntent;
}

/* ------------------------------------------------------------------ */
/* Phase 2 agent transport                                             */
/* ------------------------------------------------------------------ */

export type AgentMode = 'mock' | 'live';

export type SurfaceDraftViewType =
  | 'profile'
  | 'skill_comparison'
  | 'overlap'
  | 'condition_decision'
  | 'agent_summary'
  | 'custom';

/**
 * Structured output requested from the model. The model never emits wire
 * messages directly; the server validates this draft and compiles it to A2UI.
 */
export interface SurfaceDraft {
  viewType: SurfaceDraftViewType;
  title: string;
  components: A2uiComponent[];
  dataModel: Record<string, unknown>;
  /** All fact-bearing source IDs referenced by the draft. */
  sourceIds: string[];
  notes?: string;
  /** AI hypotheses extracted from the current conversation; never confirmed facts. */
  understandingSuggestions?: UnderstandingSuggestion[];
  /** Explainable basis shown next to the conclusion. */
  basis?: {
    usedProfile?: string[];
    usedUnderstanding?: string[];
    assumptions?: string[];
    unknowns?: string[];
    sensitivity?: string[];
  };
}

export interface AgentUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface AgentRunMeta {
  runId: string;
  mode: AgentMode;
  model: string;
  stage: StageId;
  viewType: SurfaceDraftViewType | null;
  responseType?: AnalysisResponseType;
  componentCount?: number;
  componentBudget?: number;
  budgetExceeded?: boolean;
  latencyMs: number;
  usage: AgentUsage;
  repaired: boolean;
  repairCount: number;
  validationErrors: string[];
  sourceIds: string[];
  liveConfigured: boolean;
}

export type AnalysisResponseType = 'visual' | 'answer';

export const STAGE_COMPONENT_BUDGET: Record<StageId, number> = {
  explore: 28,
  compare: 34,
  decide: 30,
  prepare: 24,
};

export interface AnalysisNarrativeSection {
  heading: string;
  body: string;
}

export interface AnalysisFact {
  statement: string;
  sourceIds: string[];
}

export interface AnalysisBasis {
  usedProfile: string[];
  usedUnderstanding: string[];
  assumptions: string[];
  unknowns: string[];
  sensitivity: string[];
}

export interface AnalysisNarrative {
  summary: string;
  sections: AnalysisNarrativeSection[];
  nextSteps: string[];
}

/**
 * The single structured result shared by the visual and narrative views.
 * The client never calls the model again when switching between them.
 */
export interface AnalysisResult {
  runId: string;
  taskId: string;
  stage: StageId;
  responseType: AnalysisResponseType;
  title: string;
  conclusion: string;
  narrative: AnalysisNarrative;
  facts: AnalysisFact[];
  sourceIds: string[];
  basis: AnalysisBasis;
  visual?: SurfaceDraft;
  understandingSuggestions?: UnderstandingSuggestion[];
  meta: AgentRunMeta;
  budgetExceeded?: boolean;
}

export interface AnalysisDraft {
  responseType: AnalysisResponseType;
  title: string;
  conclusion: string;
  narrative: AnalysisNarrative;
  facts: AnalysisFact[];
  sourceIds: string[];
  basis: AnalysisBasis;
  understandingSuggestions?: UnderstandingSuggestion[];
  visual?: {
    viewType: SurfaceDraftViewType;
    components: A2uiComponent[];
    dataModel: Record<string, unknown>;
    notes?: string;
  };
}

export interface AgentTaskRequest {
  sessionId: string;
  /** Client task id, used to tie AnalysisResult to the conversation. */
  taskId?: string;
  mode: AgentMode;
  stage: StageId;
  task: string;
  workspace: WorkspaceState;
  /** Long-term user profile. Kept separate from Workspace State. */
  profile?: UserProfile;
  /** Long-term Agent understanding; rejected items are filtered server-side. */
  understanding?: UserUnderstanding;
  /** Answers/skips to the current task's clarification questions. */
  clarifications?: ClarificationAnswer[];
  /** Recent user feedback on analysis conclusions. */
  feedback?: AnalysisFeedback[];
  surfaceEpoch: number;
  /** Optional client-side context; server also keeps recent actions in session. */
  recentActions?: Array<{ name: string; at: string; context: Record<string, unknown> }>;
}

export interface AgentTaskError {
  code:
    | 'LIVE_NOT_CONFIGURED'
    | 'LLM_HTTP_ERROR'
    | 'LLM_NETWORK_ERROR'
    | 'LLM_TIMEOUT'
    | 'LLM_EMPTY_CONTENT'
    | 'INVALID_JSON'
    | 'INVALID_DRAFT'
    | 'INVALID_A2UI'
    | 'UNKNOWN_SOURCE'
    | 'INVALID_ACTION'
    | 'REPAIR_FAILED'
    | 'INTERNAL_ERROR';
  message: string;
  retryable: boolean;
}

export interface AgentTaskResponse {
  ok: boolean;
  mode: AgentMode;
  stage: StageId;
  surfaceId: string;
  surfaceEpoch: number;
  messages: A2uiMessage[];
  meta: AgentRunMeta;
  responseType?: AnalysisResponseType;
  analysis?: AnalysisResult;
  /** Validated draft is included for local evidence/audit; never includes prompts or keys. */
  draft?: SurfaceDraft;
  error?: AgentTaskError;
}

/** JD extraction is extraction only; it never produces or fills a score. */
export interface JdExtractionFields {
  title: string | null;
  company: string | null;
  city: string | null;
  salaryText: string | null;
  education: string | null;
  experience: string | null;
  workMode: string | null;
  responsibilities: string[];
  skills: string[];
}

export interface JdExtractRequest {
  text: string;
  mode: AgentMode;
  sourceLabel?: string;
  sourceUrl?: string;
}

export interface JdExtractResponse {
  ok: boolean;
  mode: AgentMode;
  extraction: JdExtractionFields;
  meta: {
    model: string;
    latencyMs: number;
    usage: { promptTokens: number; completionTokens: number; totalTokens: number };
    extractionOnly: true;
    validationWarnings: string[];
  };
  error?: { code: string; message: string; retryable: boolean };
}
