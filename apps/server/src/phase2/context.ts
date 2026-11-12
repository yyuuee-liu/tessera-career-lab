import type { StageId, WorkspaceState } from '@tessera/protocol';
import { summarizeProfile, type ProfileSummary, type UserProfile } from '@tessera/user-profile';
import {
  effectiveUnderstandingItems,
  type AnalysisFeedback,
  type ClarificationAnswer,
  type UnderstandingItem,
  type UserUnderstanding,
} from '@tessera/user-understanding';
import {
  DATASET_META,
  getProfile,
  getRole,
  getSourcesForRole,
  getSalaryObservations,
} from '@tessera/career-data';

export interface RecentAction {
  name: string;
  at: string;
  context: Record<string, unknown>;
}

export interface AgentContext {
  stage: StageId;
  task: string;
  profile: ProfileSummary | null;
  understanding: UnderstandingItem[];
  clarifications: ClarificationAnswer[];
  feedback: AnalysisFeedback[];
  dataset: {
    datasetId: string;
    label: string;
    dataStatus: string;
    note: string;
  };
  workspace: {
    selectedRoleIds: string[];
    comparisonRoleIds: string[];
    comparisonDimensions: string[];
    focusedRoleId: string | null;
    targetRoleId: string | null;
    preferences: WorkspaceState['preferences'];
    constraints: WorkspaceState['constraints'];
    savedFindings: Array<{ title: string; body: string; createdAt: string }>;
    preparation: Array<{ roleId: string; label: string; done: boolean }>;
  };
  roles: Array<{
    roleId: string;
    displayName: string;
    aliases: string[];
    category: string;
    completeness: string;
    dataStatus: string;
    summary: string;
    responsibilities: string[];
    skills: string[];
    deliverables: string[];
    collaborators: string[];
    growthPaths: string[];
    sources: Array<{ sourceId: string; publisher: string; verification: string; note: string }>;
    salaryObservations: number;
  }>;
  recentActions: RecentAction[];
}

/**
 * Builds the fact-bearing context sent to the model. The model may explain and
 * lay out these facts but must cite sourceIds; it must not invent missing ones.
 */
export function buildAgentContext(input: {
  stage: StageId;
  task: string;
  workspace: WorkspaceState;
  profile?: UserProfile | null;
  understanding?: UserUnderstanding | null;
  clarifications?: ClarificationAnswer[];
  feedback?: AnalysisFeedback[];
  recentActions?: RecentAction[];
}): AgentContext {
  const { stage, task, workspace } = input;
  const orderedIds = [...new Set([
    workspace.focusedRoleId,
    ...workspace.comparisonRoleIds,
    ...workspace.selectedRoleIds,
    workspace.targetRoleId,
  ].filter((value): value is string => Boolean(value)))].slice(0, 4);

  const roles = orderedIds.flatMap((roleId) => {
    const role = getRole(roleId);
    if (!role) return [];
    const profile = getProfile(roleId);
    return [{
      roleId: role.roleId,
      displayName: role.displayName,
      aliases: role.aliases,
      category: role.category,
      completeness: role.completeness,
      dataStatus: role.dataStatus,
      summary: profile?.summary ?? role.shortDescription,
      responsibilities: profile?.responsibilities ?? [],
      skills: profile?.skills ?? [],
      deliverables: profile?.deliverables ?? [],
      collaborators: profile?.collaborators ?? [],
      growthPaths: profile?.growthPaths ?? [],
      sources: getSourcesForRole(roleId).map((source) => ({
        sourceId: source.sourceId,
        publisher: source.publisher,
        verification: source.verification,
        note: source.note,
      })),
      salaryObservations: getSalaryObservations(roleId).length,
    }];
  });

  return {
    stage,
    task,
    profile: input.profile ? summarizeProfile(input.profile) : null,
    understanding: input.understanding ? effectiveUnderstandingItems(input.understanding) : [],
    clarifications: input.clarifications ?? [],
    feedback: input.feedback?.slice(-3) ?? [],
    dataset: {
      datasetId: DATASET_META.datasetId,
      label: DATASET_META.label,
      dataStatus: DATASET_META.dataStatus,
      note: DATASET_META.note,
    },
    workspace: {
      selectedRoleIds: workspace.selectedRoleIds,
      comparisonRoleIds: workspace.comparisonRoleIds,
      comparisonDimensions: workspace.comparisonDimensions,
      focusedRoleId: workspace.focusedRoleId,
      targetRoleId: workspace.targetRoleId,
      preferences: workspace.preferences,
      constraints: workspace.constraints,
      savedFindings: workspace.savedFindings.slice(-3).map((finding) => ({
        title: finding.title,
        body: finding.body.slice(0, 300),
        createdAt: finding.createdAt,
      })),
      preparation: workspace.preparationItems.slice(0, 10).map((item) => ({
        roleId: item.roleId,
        label: item.label,
        done: item.done,
      })),
    },
    roles,
    recentActions: (input.recentActions ?? []).slice(-8),
  };
}
