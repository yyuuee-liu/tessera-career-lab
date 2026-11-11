import { z } from 'zod';
import {
  Catalog,
  CommonSchemas,
  MessageProcessor,
  type ComponentApi,
} from '@a2ui/web_core/v0_9';
import { basicCatalog } from '@a2ui/web_core/v0_9/basic_catalog';
import { TESSERA_CATALOG_ID, type A2uiMessage } from '@tessera/protocol';

const EvidenceChipApi: ComponentApi = {
  name: 'EvidenceChip',
  schema: z.object({
    label: CommonSchemas.DynamicString,
    sourceId: CommonSchemas.DynamicString,
    status: z.enum(['verified', 'unverified']).default('unverified'),
  }),
  allowedParents: ['Column', 'Row', 'Card', 'List'],
};

const baseCatalog = basicCatalog as unknown as Catalog<ComponentApi>;

/**
 * Server-side schema catalog. It mirrors the browser catalog ID and the
 * custom EvidenceChip API, but only needs schemas for validation.
 */
export const agentCatalog = baseCatalog.derive({
  catalogId: TESSERA_CATALOG_ID,
  components: [...baseCatalog.components.values(), EvidenceChipApi],
});

export const AGENT_COMPONENT_NAMES = [...agentCatalog.components.keys()];

export interface MessageValidation {
  ok: boolean;
  errors: string[];
  surfaceCount: number;
}

export function validateA2uiMessages(messages: A2uiMessage[]): MessageValidation {
  const errors: string[] = [];
  let surfaceCount = 0;
  const processor = new MessageProcessor([agentCatalog], undefined, {
    version: 'v0.9',
    reportErrorsOnly: true,
    errorHandler: (error) => {
      const candidate = error as { error?: { message?: string }; message?: string };
      errors.push(candidate.error?.message ?? candidate.message ?? JSON.stringify(error));
    },
  });

  try {
    processor.processMessages(messages);
    surfaceCount = processor.model.surfacesMap.size;
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  } finally {
    processor.dispose();
  }

  return { ok: errors.length === 0 && surfaceCount > 0, errors, surfaceCount };
}
