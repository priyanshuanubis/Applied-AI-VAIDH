import { useEffect, useMemo, useState } from 'react';
import {
  MatterId,
  ReplyVersion,
  SearchResponse,
  SimulationFlags,
  TabKey,
} from './types/vaidh';
import { detectBackendMode, getLibraryStats } from './api/vaidhClient';
import { Rail } from './components/Rail';
import { TopBar } from './components/TopBar';
import { Drawer } from './components/Drawer';
import { DocumentsTab } from './components/DocumentsTab';
import { SearchTab } from './components/SearchTab';
import { RerankerTab } from './components/RerankerTab';
import { MatterTab } from './components/MatterTab';
import { SystemTab } from './components/SystemTab';

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'paper'>('dark');
  const [matterId, setMatterId] = useState<MatterId>('matter-a');
  const [replyVersion, setReplyVersion] = useState<ReplyVersion>('v1');
  const [simulation, setSimulation] = useState<SimulationFlags>({
    unreadablePdf: false,
    unavailableModel: false,
  });
  const [activeTab, setActiveTab] = useState<TabKey>('documents');
  const [persistedSearch, setPersistedSearch] = useState<SearchResponse | null>(null);
  const [auditOpen, setAuditOpen] = useState(false);
  const [backendMode, setBackendMode] = useState<'local-adapter' | 'fastapi'>('local-adapter');

  const libraryStats = useMemo(() => getLibraryStats(), []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    void detectBackendMode().then(setBackendMode);
  }, []);

  const handleChangeMatter = (nextMatter: MatterId) => {
    if (nextMatter !== matterId) {
      setPersistedSearch(null);
      setMatterId(nextMatter);
    }
  };

  const handleReset = () => {
    setMatterId('matter-a');
    setReplyVersion('v1');
    setSimulation({ unreadablePdf: false, unavailableModel: false });
    setPersistedSearch(null);
    setActiveTab('documents');
  };

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[var(--bg)] text-[var(--ink)]">
      <Rail
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'paper' : 'dark'))}
        simulation={simulation}
        onChangeSimulation={setSimulation}
        onReset={handleReset}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar
          matterId={matterId}
          onChangeMatter={handleChangeMatter}
          replyVersion={replyVersion}
          onChangeReplyVersion={setReplyVersion}
          simulation={simulation}
          onOpenAudit={() => setAuditOpen(true)}
        />

        <main className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-10">
          {activeTab === 'documents' && (
            <DocumentsTab
              matterId={matterId}
              replyVersion={replyVersion}
              simulation={simulation}
            />
          )}
          {activeTab === 'search' && (
            <SearchTab
              matterId={matterId}
              simulation={simulation}
              persistedResult={persistedSearch}
              onPersistResult={setPersistedSearch}
            />
          )}
          {activeTab === 'reranker' && <RerankerTab />}
          {activeTab === 'matter' && (
            <MatterTab
              matterId={matterId}
              replyVersion={replyVersion}
              onChangeReplyVersion={setReplyVersion}
              simulation={simulation}
            />
          )}
          {activeTab === 'system' && <SystemTab simulation={simulation} />}
        </main>
      </div>

      {/* Global Audit Drawer */}
      <Drawer
        open={auditOpen}
        onClose={() => setAuditOpen(false)}
        title="Workspace Audit & Controls"
        subtitle={
          matterId === 'matter-a'
            ? `Client A · Aster Components (${replyVersion})`
            : 'Client B · Malabar Trading (Isolated)'
        }
      >
        <div className="space-y-6 text-xs">
          <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4">
            <div className="font-semibold text-[var(--ink)]">Library &amp; Adapter State</div>
            <div className="tabular font-mono text-[11px] text-[var(--muted)]">
              Corpus: {libraryStats.docs} records · {libraryStats.words.toLocaleString()} words ·{' '}
              {libraryStats.chunks.toLocaleString()} chunks
            </div>
            <div className="font-mono text-[11px] text-[var(--muted)]">
              Backend Adapter: {backendMode === 'fastapi' ? 'Python API (:8000)' : 'Bundled Artifacts'}
            </div>
          </div>

          <div className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4">
            <div className="font-semibold text-[var(--ink)]">Fault Simulation</div>
            <label className="flex cursor-pointer items-center gap-2 text-[var(--ink-body)]">
              <input
                type="checkbox"
                checked={simulation.unreadablePdf}
                onChange={(e) =>
                  setSimulation({ ...simulation, unreadablePdf: e.target.checked })
                }
                className="rounded accent-indigo-500"
              />
              <span>Simulate unreadable PDF (PDF_READ_ERROR)</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-[var(--ink-body)]">
              <input
                type="checkbox"
                checked={simulation.unavailableModel}
                onChange={(e) =>
                  setSimulation({ ...simulation, unavailableModel: e.target.checked })
                }
                className="rounded accent-indigo-500"
              />
              <span>Simulate unavailable model (MODEL_UNAVAILABLE_ERROR)</span>
            </label>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'paper' : 'dark'))}
              className="rounded-lg border border-[var(--border)] bg-[var(--panel-alt)] px-3.5 py-2 font-medium text-[var(--ink)]"
            >
              Theme: {theme === 'dark' ? 'Dark Studio' : 'Warm Paper'}
            </button>
            <button
              type="button"
              onClick={() => {
                handleReset();
                setAuditOpen(false);
              }}
              className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 font-medium text-[var(--muted)] hover:text-[var(--ink)]"
            >
              Reset All State
            </button>
          </div>
        </div>
      </Drawer>
    </div>
  );
}
