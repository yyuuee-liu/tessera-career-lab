import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MessageProcessor, type SurfaceModel } from '@a2ui/web_core/v0_9';
import { A2uiSurface, MarkdownComponentContext, type ReactCatalogComponent } from '@a2ui/react/v0_9';
import { injectStyles } from '@a2ui/react/styles';
import { injectBasicCatalogStyles } from '@a2ui/web_core/v0_9/basic_catalog';
import { tesseraCatalog } from './a2ui/catalog';
import './product/product.css';

injectStyles();
injectBasicCatalogStyles();

declare global {
  interface Window {
    __PHASE2A_PREVIEW__?: {
      ok: boolean;
      mode: string;
      draft: { viewType: string; title: string; componentCount: number; sourceIds: string[] } | null;
      text: string;
      error?: string;
    };
  }
}

function PlainMarkdown({ markdown }: { markdown: string }) {
  return <span style={{ whiteSpace: 'pre-line' }}>{markdown}</span>;
}

function PreviewApp() {
  const [surface, setSurface] = useState<SurfaceModel<ReactCatalogComponent> | null>(null);
  const [draft, setDraft] = useState<{ viewType: string; title: string; componentCount: number; sourceIds: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/agent/preview')
      .then(async (response) => {
        const body = (await response.json()) as {
          ok: boolean;
          mode: string;
          draft: typeof draft;
          messages: unknown[];
          message?: string;
        };
        if (!response.ok || !body.ok) throw new Error(body.message ?? 'Preview request failed');
        const processor = new MessageProcessor<ReactCatalogComponent>([tesseraCatalog], undefined, {
          version: 'v0.9',
          reportErrorsOnly: true,
          errorHandler: (processingError) => console.error(processingError),
        });
        processor.processMessages(body.messages as never);
        const first = [...processor.model.surfacesMap.values()][0];
        if (!first) throw new Error('Preview did not create a surface');
        if (!cancelled) {
          setSurface(first);
          setDraft(body.draft);
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : String(cause));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!surface && !error) return;
    window.setTimeout(() => {
      window.__PHASE2A_PREVIEW__ = {
        ok: Boolean(surface),
        mode: 'stub',
        draft,
        text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 1600),
        ...(error ? { error } : {}),
      };
    }, 400);
  }, [surface, error, draft]);

  return (
    <main className="preview-wrap">
      <div className="preview-head">
        <h1>Phase 2A · SurfaceDraft render check</h1>
        <p>Stub SurfaceDraft → server validation/compiler → official A2UI React Renderer. Not a Live model call.</p>
      </div>
      <div className="preview-note">
        This is an evidence-only page. It exercises the same Zod/catalog/compiler path as Live, but the draft is a
        deterministic stub. Live requires a server-side key.
      </div>
      {error ? <div className="preview-error">Preview failed: {error}</div> : null}
      {surface ? (
        <div className="preview-surface" data-testid="phase2a-preview-surface">
          <MarkdownComponentContext.Provider value={PlainMarkdown}>
            <A2uiSurface surface={surface} />
          </MarkdownComponentContext.Provider>
        </div>
      ) : null}
      <div className="preview-meta">
        {draft ? `${draft.viewType} · ${draft.componentCount} components · ${draft.sourceIds.join(', ')}` : 'loading…'}
      </div>
    </main>
  );
}

createRoot(document.getElementById('agent-preview-root')!).render(<PreviewApp />);
