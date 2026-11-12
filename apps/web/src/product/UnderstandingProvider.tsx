import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  addOrMergeSuggestion,
  addUserItem,
  confirmItem,
  createEmptyUnderstanding,
  deleteItem,
  loadUnderstanding,
  mergeItems,
  rejectItem,
  saveUnderstanding,
  updateItem,
  type UnderstandingDimension,
  type UnderstandingItem,
  type UnderstandingSuggestion,
  type UserUnderstanding,
} from '@tessera/user-understanding';

interface UnderstandingContextValue {
  understanding: UserUnderstanding;
  items: UnderstandingItem[];
  reviewCount: number;
  open: boolean;
  openUnderstanding(): void;
  closeUnderstanding(): void;
  addSuggestions(suggestions: UnderstandingSuggestion[], sourceRefs: string[]): number;
  addItem(input: { dimension: UnderstandingDimension; statement: string; impact?: 'high' | 'medium' | 'low' }): void;
  confirm(id: string): void;
  reject(id: string): void;
  remove(id: string): void;
  edit(id: string, patch: { statement?: string; dimension?: UnderstandingDimension; status?: 'confirmed' | 'hypothesis' | 'open' | 'rejected'; impact?: 'high' | 'medium' | 'low'; userNote?: string }): void;
  merge(sourceId: string, targetId: string): void;
}

const UnderstandingContext = createContext<UnderstandingContextValue | null>(null);

export function UnderstandingProvider({ children }: { children: ReactNode }) {
  const [understanding, setUnderstanding] = useState<UserUnderstanding>(
    () => loadUnderstanding(localStorage) ?? createEmptyUnderstanding(),
  );
  const [open, setOpen] = useState(false);

  useEffect(() => {
    saveUnderstanding(localStorage, understanding);
  }, [understanding]);

  const addSuggestions = useCallback((suggestions: UnderstandingSuggestion[], sourceRefs: string[]) => {
    let added = 0;
    setUnderstanding((current) => {
      let next = current;
      for (const suggestion of suggestions) {
        const result = addOrMergeSuggestion(next, suggestion, sourceRefs);
        next = result.understanding;
        if (result.added) added += 1;
      }
      return next;
    });
    return added;
  }, []);

  const addItem = useCallback(
    (input: { dimension: UnderstandingDimension; statement: string; impact?: 'high' | 'medium' | 'low' }) => {
      setUnderstanding((current) => addUserItem(current, input).understanding);
    },
    [],
  );

  const confirm = useCallback((id: string) => {
    setUnderstanding((current) => confirmItem(current, id));
  }, []);

  const reject = useCallback((id: string) => {
    setUnderstanding((current) => rejectItem(current, id));
  }, []);

  const remove = useCallback((id: string) => {
    setUnderstanding((current) => deleteItem(current, id));
  }, []);

  const edit = useCallback(
    (id: string, patch: { statement?: string; dimension?: UnderstandingDimension; status?: 'confirmed' | 'hypothesis' | 'open' | 'rejected'; impact?: 'high' | 'medium' | 'low'; userNote?: string }) => {
      setUnderstanding((current) => updateItem(current, id, patch));
    },
    [],
  );

  const merge = useCallback((sourceId: string, targetId: string) => {
    setUnderstanding((current) => mergeItems(current, sourceId, targetId));
  }, []);

  const value = useMemo<UnderstandingContextValue>(
    () => ({
      understanding,
      items: understanding.items,
      reviewCount: understanding.items.filter((item) => item.status === 'hypothesis' || item.status === 'open').length,
      open,
      openUnderstanding: () => setOpen(true),
      closeUnderstanding: () => setOpen(false),
      addSuggestions,
      addItem,
      confirm,
      reject,
      remove,
      edit,
      merge,
    }),
    [understanding, open, addSuggestions, addItem, confirm, reject, remove, edit, merge],
  );

  return <UnderstandingContext.Provider value={value}>{children}</UnderstandingContext.Provider>;
}

export function useUnderstanding(): UnderstandingContextValue {
  const value = useContext(UnderstandingContext);
  if (!value) throw new Error('useUnderstanding must be used inside UnderstandingProvider');
  return value;
}
