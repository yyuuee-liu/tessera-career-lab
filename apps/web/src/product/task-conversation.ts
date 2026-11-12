export const TASK_CONVERSATION_KEY = 'tessera.career-lab.task-conversation.v1';

export type ConversationRole = 'user' | 'agent' | 'action' | 'system';
export type ConversationKind = 'message' | 'intent' | 'action' | 'generation' | 'answer' | 'system';

export interface ConversationEvent {
  id: string;
  role: ConversationRole;
  kind: ConversationKind;
  text: string;
  at: string;
  meta?: Record<string, unknown>;
}

export interface TaskConversation {
  taskId: string;
  events: ConversationEvent[];
  createdAt: string;
  updatedAt: string;
}

function id(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function createTaskConversation(now = new Date().toISOString()): TaskConversation {
  return { taskId: id(), events: [], createdAt: now, updatedAt: now };
}

export function loadTaskConversation(storage: Pick<Storage, 'getItem'>): TaskConversation | null {
  const raw = storage.getItem(TASK_CONVERSATION_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as TaskConversation;
    if (!parsed || typeof parsed.taskId !== 'string' || !Array.isArray(parsed.events)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveTaskConversation(
  storage: Pick<Storage, 'setItem'>,
  conversation: TaskConversation,
): void {
  storage.setItem(TASK_CONVERSATION_KEY, JSON.stringify(conversation));
}

export function appendConversationEvent(
  conversation: TaskConversation,
  event: Omit<ConversationEvent, 'id' | 'at'> & { at?: string },
): TaskConversation {
  const next: ConversationEvent = {
    ...event,
    id: id(),
    at: event.at ?? new Date().toISOString(),
  };
  return {
    ...conversation,
    events: [...conversation.events, next].slice(-60),
    updatedAt: next.at,
  };
}
