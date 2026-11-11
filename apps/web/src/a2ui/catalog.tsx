import { z } from 'zod';
import type { Catalog } from '@a2ui/web_core/v0_9';
import { CommonSchemas } from '@a2ui/web_core/v0_9';
import { basicCatalog } from '@a2ui/web_core/v0_9/basic_catalog';
import {
  createComponentImplementation,
  type ReactCatalogComponent,
} from '@a2ui/react/v0_9';
import { TESSERA_CATALOG_ID } from '@tessera/protocol';

/**
 * Phase 0 domain component. It is deliberately small: the point is to prove
 * that a custom Zod schema + React implementation can live beside the official
 * Basic Catalog and be driven by ordinary A2UI messages.
 */
const EvidenceChipApi = {
  name: 'EvidenceChip',
  schema: z.object({
    label: CommonSchemas.DynamicString,
    sourceId: CommonSchemas.DynamicString,
    status: z.enum(['verified', 'unverified']).default('unverified'),
  }),
  allowedParents: ['Column', 'Row', 'Card', 'List'],
};

export const EvidenceChip = createComponentImplementation(
  EvidenceChipApi,
  ({ props }) => {
    const statusLabel = props.status === 'verified' ? '已核实' : '未核实';
    return (
      <span
        className={`evidence-chip evidence-chip--${props.status}`}
        title={`source: ${props.sourceId}`}
        data-source-id={props.sourceId}
      >
        <span className="evidence-chip__dot" aria-hidden="true" />
        <span>{props.label}</span>
        <span className="evidence-chip__status">{statusLabel}</span>
      </span>
    );
  },
);

const baseCatalog = basicCatalog as unknown as Catalog<ReactCatalogComponent>;

/**
 * Official Basic Catalog + one custom component. The server and the client
 * must agree on this catalog ID; the mock agent uses `TESSERA_CATALOG_ID` in
 * every `createSurface` message.
 */
export const tesseraCatalog: Catalog<ReactCatalogComponent> = baseCatalog.derive({
  catalogId: TESSERA_CATALOG_ID,
  components: [...baseCatalog.components.values(), EvidenceChip],
});

export const TESSERA_CATALOG_COMPONENTS = [...tesseraCatalog.components.keys()];
