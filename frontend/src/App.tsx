import { useEffect, useMemo, useState } from 'react';
import {
  MatterId,
  ReplyVersion,
  SearchResponse,
  SimulationFlags,
  TabKey,
} from './types/vaidh';
import { detectBackendMode, getLibraryStats } from './api/vaidhClient';
import { SidebarNav } from './components/SidebarNav';
import { TopHeader } from './components/TopHeader';
import { Drawer } from './components/Drawer';
import { DocumentsTab } from './components/DocumentsTab';
import { SearchTab } from './components/SearchTab';
import { RerankerTab } from './components/RerankerTab';
import { MatterTab } from './components/MatterTab';
import { SystemTab } from './components/SystemTab';

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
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
      <SidebarNav
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        matterId={matterId}
        onChangeMatter={handleChangeMatter}
        replyVersion={replyVersion}
        onChangeReplyVersion={setReplyVersion}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        simulation={simulation}
        onOpenAudit={() => setAuditOpen(true)}
        libraryStats={libraryStats}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopHeader
          activeTab={activeTab}
          matterId={matterId}
          replyVersion={replyVersion}
          simulation={simulation}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onOpenAudit={() => setAuditOpen(true)}
          onReset={handleReset}
        />

        <main className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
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

      {/* Controls & Audit Drawer */}
      <Drawer
        open={auditOpen}
        onClose={() => setAuditOpen(false)}
        title="Workspace Controls & Fault Simulation"
        subtitle={
          matterId === 'matter-a'
            ? `Client A · Aster Components (${replyVersion})`
            : 'Client B · Malabar Trading (Isolated)'
        }
      >
        <div className="space-y-5 text-xs">
          <div className="space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
            <div className="font-semibold text-[var(--ink)]">Library &amp; Backend</div>
            <div className="tabular font-mono text-[11px] text-[var(--muted)]">
              {libraryStats.docs} records · {libraryStats.words.toLocaleString()} words ·{' '}
              {libraryStats.chunks.toLocaleString()} chunks
            </div>
            <div className="font-mono text-[11px] text-[var(--muted)]">
              Adapter: {backendMode === 'fastapi' ? 'Python API (:8000)' : 'Verified Static Bundle'}
            </div>
          </div>

          <div className="space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
            <div className="font-semibold text-[var(--ink)]">Task 5 Fault Simulation</div>
            <label className="flex cursor-pointer items-center gap-2 text-[var(--ink-2)]">
              <input
                type="checkbox"
                checked={simulation.unreadablePdf}
                onChange={(e) =>
                  setSimulation({ ...simulation, unreadablePdf: e.target.checked })
                }
                className="rounded accent-blue-600"
              />
              <span>Simulate unreadable PDF (PDF_READ_ERROR)</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-[var(--ink-2)]">
              <input
                type="checkbox"
                checked={simulation.unavailableModel}
                onChange={(e) =>
                  setSimulation({ ...simulation, unavailableModel: e.target.checked })
                }
                className="rounded accent-blue-600"
              />
              <span>Simulate unavailable model (MODEL_UNAVAILABLE_ERROR)</span>
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 font-medium text-[var(--ink)]"
            >
              Switch to {theme === 'light' ? 'Dark' : 'Light'} Mode
            </button>
            <button
              type="button"
              onClick={() => {
                handleReset();
                setAuditOpen(false);
              }}
              className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-2 font-medium text-[var(--muted)] hover:text-[var(--ink)]"
            >
              Reset Demo
            </button>
          </div>
        </div>
      </Drawer>
    </div>
  );
}
