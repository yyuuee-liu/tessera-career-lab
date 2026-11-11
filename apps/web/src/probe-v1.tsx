/**
 * Evidence-only probe: can the current React renderer mount a v1.0 surface?
 *
 * This page is not part of the Tessera product. It exists because the PRD
 * requires the v1.0 support question to be resolved with a running check
 * rather than from package marketing copy.
 */
import { Component, StrictMode, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { injectStyles } from '@a2ui/react/styles';
import { A2uiSurface } from '@a2ui/react/v0_9';
import { MessageProcessor } from '@a2ui/web_core/v0_9';
import { basicCatalog as v1BasicCatalog } from '@a2ui/web_core/catalogs/basic/v1';

injectStyles();

interface ProbeResult {
  status: 'pending' | 'surface-created' | 'rendered' | 'render-failed' | 'process-failed';
  catalogId: string;
  catalogVersion: string;
  surfaceId: string | null;
  surfaceProtocolVersion: string | null;
  rootComponentId: string | null;
  renderedText: string;
  errors: string[];
  compat: Array<{ label: string; rejected: boolean; errors: string[] }>;
}

const result: ProbeResult = {
  status: 'pending',
  catalogId: v1BasicCatalog.id,
  catalogVersion: String(v1BasicCatalog.protocolVersion),
  surfaceId: null,
  surfaceProtocolVersion: null,
  rootComponentId: null,
  renderedText: '',
  errors: [],
  compat: [],
};

declare global {
  interface Window {
    __PROBE_RESULT__?: ProbeResult;
  }
}
window.__PROBE_RESULT__ = result;

const surfaceId = 'probe-v1';

const messages = [
  {
    version: '1.0' as const,
    createSurface: {
      surfaceId,
      catalogId: v1BasicCatalog.id,
      sendDataModel: true,
      components: [
        { id: 'root', component: 'Column', children: ['probeTitle', 'probeBody'] },
        {
          id: 'probeTitle',
          component: 'Text',
          text: 'A2UI v1.0 basic surface',
          variant: 'body',
        },
        {
          id: 'probeBody',
          component: 'Text',
          text: 'If this text is visible, the v0.9 React renderer mounted a v1.0 surface.',
          variant: 'body',
        },
      ],
      dataModel: {},
    },
  },
];

const processor = new MessageProcessor([v1BasicCatalog as never], undefined, {
  version: '1.0',
  reportErrorsOnly: true,
  errorHandler: (error) => {
    result.errors.push(JSON.stringify(error));
    result.status = 'process-failed';
  },
});

try {
  processor.processMessages(messages);
  result.status = result.errors.length > 0 ? 'process-failed' : 'surface-created';
} catch (error) {
  result.status = 'process-failed';
  result.errors.push(error instanceof Error ? error.message : String(error));
}

const surface = processor.getSurface(surfaceId);
result.surfaceId = surface?.id ?? null;
result.surfaceProtocolVersion = surface?.protocolVersion ?? null;
result.rootComponentId = surface?.rootId ?? null;

/**
 * Mixed-field check: feed v0.9-shaped component payloads to a v1.0 surface.
 * Both cases must be rejected; otherwise the pinned versions would be lying
 * about which fields are legal.
 */
function probeCompat(label: string, components: Array<Record<string, unknown>>): void {
  const errors: unknown[] = [];
  const candidate = new MessageProcessor([v1BasicCatalog as never], undefined, {
    version: '1.0',
    reportErrorsOnly: true,
    errorHandler: (error) => {
      errors.push(error);
    },
  });
  candidate.processMessages([
    {
      version: '1.0',
      createSurface: {
        surfaceId: `compat-${result.compat.length}`,
        catalogId: v1BasicCatalog.id,
        components,
        dataModel: {},
      },
    },
  ]);
  result.compat.push({
    label,
    rejected: errors.length > 0,
    errors: errors.map((error) => {
      const typed = error as { error?: { message?: string } };
      return typed.error?.message ?? JSON.stringify(error);
    }),
  });
  candidate.dispose();
}

probeCompat('v0.9 hyphenated component id', [
  { id: 'root', component: 'Column', children: ['probe-title'] },
  { id: 'probe-title', component: 'Text', text: 'legacy id', variant: 'body' },
]);

probeCompat('v0.9 Text variant h2', [
  { id: 'root', component: 'Column', children: ['probeTitle'] },
  { id: 'probeTitle', component: 'Text', text: 'legacy variant', variant: 'h2' },
]);

class ProbeBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error.message : String(error) };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    result.status = 'render-failed';
    result.errors.push(`${error.message} ${info.componentStack ?? ''}`);
    window.__PROBE_RESULT__ = { ...result };
  }

  render() {
    if (this.state.error) return <pre id="probe-error">{this.state.error}</pre>;
    return this.props.children;
  }
}

function describeSurface(): void {
  const surfaceNode = document.querySelector('[data-testid="probe-surface"]');
  const text = (surfaceNode?.textContent ?? '').replace(/\s+/g, ' ').trim();
  result.renderedText = text.slice(0, 600);
  if (!text.includes('A2UI v1.0 basic surface')) {
    result.errors.push('Rendered DOM does not contain the v1.0 Text payload.');
    if (result.status === 'surface-created') result.status = 'render-failed';
  } else if (result.status === 'surface-created') {
    result.status = 'rendered';
  }
  window.__PROBE_RESULT__ = { ...result };
  const statusNode = document.querySelector('[data-testid="probe-status"]');
  if (statusNode) statusNode.textContent = `status: ${result.status}`;
  const rawNode = document.getElementById('probe-raw');
  if (rawNode) rawNode.textContent = JSON.stringify(result, null, 2);
}

createRoot(document.getElementById('probe-root')!).render(
  <StrictMode>
    <main style={{ fontFamily: 'sans-serif', padding: 24 }}>
      <h1>A2UI v1.0 compatibility probe</h1>
      <p data-testid="probe-status">status: {result.status}</p>
      <p>catalog: {result.catalogId}</p>
      <p>surface protocol: {result.surfaceProtocolVersion}</p>
      <div data-testid="probe-surface">
        <ProbeBoundary>{surface ? <A2uiSurface surface={surface as never} /> : null}</ProbeBoundary>
      </div>
      <pre id="probe-raw" style={{ background: '#f4f4f4', padding: 12 }}>
        {JSON.stringify(result, null, 2)}
      </pre>
    </main>
  </StrictMode>,
);

window.setTimeout(describeSurface, 1500);
