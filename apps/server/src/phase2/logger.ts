import type { AgentMode, AgentUsage, StageId } from '@tessera/protocol';

export interface AgentRunLog {
  runId: string;
  mode: AgentMode;
  model: string;
  stage: StageId;
  status: 'success' | 'error';
  errorCode?: string;
  latencyMs: number;
  usage: AgentUsage;
  repaired: boolean;
  repairCount: number;
  validationErrors: string[];
  viewType: string | null;
  componentCount: number;
  responseType?: string;
  componentBudget?: number;
  budgetExceeded?: boolean;
  finishReason?: string | null;
}

const recentRuns: AgentRunLog[] = [];

export function logAgentRun(entry: AgentRunLog): void {
  recentRuns.push(entry);
  if (recentRuns.length > 50) recentRuns.shift();
  // No prompt, no context, no API key. Safe for local structured logs.
  console.log(`[agent] ${JSON.stringify(entry)}`);
}

export function getRecentAgentRuns(): AgentRunLog[] {
  return [...recentRuns];
}
