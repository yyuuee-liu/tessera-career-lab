import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { loadJds, saveJds, type JdRecord } from './jd-model';

interface JdContextValue {
  records: JdRecord[];
  addRecord(record: JdRecord): boolean;
  updateRecord(id: string, patch: Partial<JdRecord>): void;
  removeRecord(id: string): void;
  isImportOpen: boolean;
  openImport(): void;
  closeImport(): void;
}

const JdContext = createContext<JdContextValue | null>(null);

export function JdProvider({ children }: { children: ReactNode }) {
  const [records, setRecords] = useState<JdRecord[]>(() => loadJds());
  const [isImportOpen, setImportOpen] = useState(false);

  useEffect(() => {
    saveJds(records);
  }, [records]);

  const addRecord = useCallback((record: JdRecord) => {
    const allowed = records.length < 4;
    if (!allowed) return false;
    setRecords((current) => [...current, record].slice(0, 4));
    return true;
  }, [records.length]);

  const updateRecord = useCallback((id: string, patch: Partial<JdRecord>) => {
    setRecords((current) => current.map((record) => (record.id === id ? { ...record, ...patch, updatedAt: new Date().toISOString() } : record)));
  }, []);

  const removeRecord = useCallback((id: string) => {
    setRecords((current) => current.filter((record) => record.id !== id));
  }, []);

  return (
    <JdContext.Provider
      value={{
        records,
        addRecord,
        updateRecord,
        removeRecord,
        isImportOpen,
        openImport: () => setImportOpen(true),
        closeImport: () => setImportOpen(false),
      }}
    >
      {children}
    </JdContext.Provider>
  );
}

export function useJds(): JdContextValue {
  const context = useContext(JdContext);
  if (!context) throw new Error('useJds must be used inside JdProvider');
  return context;
}
