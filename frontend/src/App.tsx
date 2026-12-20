import { useMemo, useState } from 'react';
import {
  MatterId,
  ReplyVersion,
  SearchResponse,
  SimulationFlags,
  TabKey,
} from './types/vaidh';
import { getLibraryStats } from './api/vaidhClient';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { DocumentsTab } from './components/DocumentsTab';
import { SearchTab } from './components/SearchTab';
import { RerankerTab } from './components/RerankerTab';
import { MatterTab } from './components/MatterTab';
import { SystemTab } from './components/SystemTab';

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'documents', label: 'Documents & OCR' },
  { key: 'search', label: 'Legal Search' },
  { key: 'reranker', label: 'Reranker & Ablation' },
  { key: 'matter', label: 'Matter & Minutes' },
  { key: 'system', label: 'System & Benchmarks' },
];

export default function App() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [matterId, setMatterId] = useState<MatterId>('matter-a');
  const [replyVersion, setReplyVersion] = useState<ReplyVersion>('v1');
  const [simulation, setSimulation] = useState<SimulationFlags>({
    unreadablePdf: false,
    unavailableModel: false,
  });
  const [activeTab, setActiveTab] = useState<TabKey>('documents');
  const [persistedSearch, setPersistedSearch] = useState<SearchResponse | null>(null);

  const libraryStats = useMemo(() => getLibraryStats(), []);

  const handleChangeMatter = (nextMatter: MatterId) => {
    if (nextMatter !== matterId) {
      setPersistedSearch(null);
      setMatterId(nextMatter);
    }
  };

  const handleResetWorkspace = () => {
    setMatterId('matter-a');
    setReplyVersion('v1');
    setSimulation({ unreadablePdf: false, unavailableModel: false });
    setPersistedSearch(null);
    setActiveTab('documents');
  };

  return (
    <div className="flex min-h-screen bg-[#FFFFFF] text-[#111827]">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        matterId={matterId}
        onChangeMatter={handleChangeMatter}
        replyVersion={replyVersion}
        onChangeReplyVersion={setReplyVersion}
        simulation={simulation}
        onChangeSimulation={setSimulation}
        libraryStats={libraryStats}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          matterId={matterId}
          replyVersion={replyVersion}
          simulation={simulation}
          onResetWorkspace={handleResetWorkspace}
        />

        {/* Minimal Underlined Tab Strip */}
        <nav className="border-b border-[#ECEEF2] bg-[#FFFFFF] px-8">
          <div className="flex gap-8 overflow-x-auto">
            {TABS.map((t) => {
              const active = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setActiveTab(t.key)}
                  className={`shrink-0 border-b-2 py-3 text-[13.5px] transition focus:outline-none ${
                    active
                      ? 'border-[#1D4ED8] font-medium text-[#111827]'
                      : 'border-transparent text-[#6B7280] hover:text-[#111827]'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Spacious Editorial Canvas */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-8 py-8">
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
    </div>
  );
}
