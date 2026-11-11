/**
 * Shared, framework-free contracts for the Tessera Career Lab Phase 0 spike.
 *
 * Nothing in this package renders UI. It fixes the wire shapes that the mock
 * agent server emits and the browser renderer consumes, plus the Workspace
 * State vocabulary that both sides reason about.
 */

/** A2UI wire version actually exercised by the React renderer in this repo. */
export const A2UI_WIRE_VERSION = 'v0.9' as const;

/** Catalog ID registered by both the mock agent and the browser renderer. */
export const TESSERA_CATALOG_ID = 'https://tessera.local/catalogs/career/v1.json';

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
/* Workspace State                                                     */
/* ------------------------------------------------------------------ */

export type ModuleId = 'explore' | 'compare' | 'decide' | 'prepare';

export type ComparisonDimension =
  | 'responsibilities'
  | 'skills'
  | 'deliverables'
  | 'growth'
  | 'evidence';

export interface ActiveTask {
  module: ModuleId;
  intent: string;
  surfaceId: string | null;
}

export interface SavedFinding {
  id: string;
  module: ModuleId;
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
}

export interface InterviewAttempt {
  id: string;
  roleId: string;
  question: string;
  answer: string;
  feedback: string[];
  createdAt: string;
}

/**
 * Single authoritative application state. It deliberately contains no A2UI
 * component payloads: surfaces are projections that can be regenerated.
 */
export interface WorkspaceState {
  schemaVersion: 1;
  selectedRoleIds: string[];
  comparisonRoleIds: string[];
  comparisonDimensions: ComparisonDimension[];
  preferences: {
    region: string;
    workStyle: string;
    contentFocus: string;
  };
  constraints: {
    mustHave: string[];
    avoid: string[];
  };
  savedFindings: SavedFinding[];
  preparationItems: PreparationItem[];
  interviewAttempts: InterviewAttempt[];
  activeTask: ActiveTask;
  updatedAt: string;
}

export function createInitialWorkspace(now: string = new Date().toISOString()): WorkspaceState {
  return {
    schemaVersion: 1,
    selectedRoleIds: [],
    comparisonRoleIds: [],
    comparisonDimensions: ['responsibilities', 'skills'],
    preferences: {
      region: '',
      workStyle: '',
      contentFocus: '',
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
    },
    updatedAt: now,
  };
}

/* ------------------------------------------------------------------ */
/* Action contract                                                     */
/* ------------------------------------------------------------------ */

export const ACTION_WHITELIST = [
  'select_role',
  'add_to_compare',
  'remove_from_compare',
  'change_dimension',
  'update_preference',
  'generate_plan',
  'submit_interview_answer',
] as const;

export type ActionName = (typeof ACTION_WHITELIST)[number];

export interface ActionDefinition {
  /** Context keys the mock agent requires before it will execute the action. */
  requiredContext: readonly string[];
  /** Whether this Phase 0 spike implements the action. */
  implemented: boolean;
}

export const ACTION_DEFINITIONS: Record<ActionName, ActionDefinition> = {
  select_role: { requiredContext: ['roleId'], implemented: true },
  add_to_compare: { requiredContext: ['roleId'], implemented: true },
  remove_from_compare: { requiredContext: ['roleId'], implemented: true },
  change_dimension: { requiredContext: ['dimension'], implemented: false },
  update_preference: { requiredContext: ['key', 'value'], implemented: true },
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
  /**
   * Snapshot of the authoritative client Workspace State. A2UI's v0.9
   * ActionPayload does not carry the data model, so the app shell attaches it
   * explicitly. The mock agent uses it to stay aligned; it never treats it as
   * a replacement for server-side validation in later phases.
   */
  workspace?: WorkspaceState;
}

export function isWorkspaceState(value: unknown): value is WorkspaceState {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<WorkspaceState>;
  return (
    candidate.schemaVersion === 1 &&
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
    typeof candidate.updatedAt === 'string'
  );
}

export interface A2uiActionResponse {
  ok: boolean;
  messages: A2uiMessage[];
  workspace: WorkspaceState;
  error?: {
    code: string;
    message: string;
  };
}
