import {
  TESSERA_CATALOG_ID,
  createSurface,
  updateComponents,
  updateDataModel,
  type A2uiMessage,
  type SurfaceDraft,
} from '@tessera/protocol';
import { validateA2uiMessages } from './catalog';
import { DraftError } from './draft';

/**
 * The model produces a SurfaceDraft. Only this compiler emits official A2UI
 * v0.9 wire messages, so the model cannot spoof envelopes or arbitrary events.
 */
export function compileDraft(draft: SurfaceDraft, surfaceId: string): A2uiMessage[] {
  const messages: A2uiMessage[] = [
    createSurface(surfaceId, TESSERA_CATALOG_ID, {
      sendDataModel: true,
      theme: { primaryColor: '#171A17' },
    }),
    updateComponents(surfaceId, draft.components),
    updateDataModel(surfaceId, '/', draft.dataModel),
  ];

  const validation = validateA2uiMessages(messages);
  if (!validation.ok) {
    throw new DraftError('INVALID_A2UI', validation.errors);
  }
  return messages;
}
