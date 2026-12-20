import React, { useEffect, useMemo, useState } from 'react';
import { FileText, Search, Layers, Scale, ShieldCheck } from 'lucide-react';
import {
  MatterId,
  ReplyVersion,
  SearchResponse,
  SimulationFlags,
  TabKey,
} from './types/vaidh';
import { detectBackendMode, getLibraryStats } from './api/vaidhClient';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { DocumentsTab } from './components/DocumentsTab';
import { SearchTab } from './components/SearchTab';
import { RerankerTab } from './components/RerankerTab';
import { MatterTab } from './components/MatterTab';
import { SystemTab } from './components/SystemTab';

const TABS: Array<{ key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'documents', label: 'Documents & OCR', icon: FileText },
  { key: 'search', label: 'Legal Search', icon: Search },
  { key: 'reranker', label: 'Reranker & Ablation', icon: Layers },
  { key: 'matter', label: 'Matter & Minutes', icon: Scale },
  { key: 'system', label: 'System & Benchmarks', icon: ShieldCheck },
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
  const [backendMode, setBackendMode] = useState<'local-adapter' | 'fastapi'>('local-adapter');
  const [persistedSearch, setPersistedSearch] = useState<SearchResponse | null>(null);
  const [q10Token, setQ10Token] = useState(0);

  const libraryStats = useMemo(() => getLibraryStats(), []);

  useEffect(() => {
    void detectBackendMode().then(setBackendMode);
  }, []);

  const handleChangeMatter = (nextMatter: MatterId) => {
    if (nextMatter !== matterId) {
      setPersistedSearch(null);
      setMatterId(nextMatter);
    }
  };

  const handleQuickPetition = () => {
    setActiveTab('search');
    setQ10Token((n) => n + 1);
  };

  const handleResetWorkspace = () => {
    setMatterId('matter-a');
    setReplyVersion('v1');
    setSimulation({ unreadablePdf: false, unavailableModel: false });
    setPersistedSearch(null);
    setActiveTab('documents');
  };

  const handleExportSession = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      matterId,
      replyVersion,
      simulation,
      activeTab,
      lastSearch: persistedSearch,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vaidh_session_${matterId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex min-h-screen bg-[#F6F8FB] text-[#0F172A]">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        matterId={matterId}
        onChangeMatter={handleChangeMatter}
        replyVersion={replyVersion}
        onChangeReplyVersion={setReplyVersion}
        simulation={simulation}
        onChangeSimulation={setSimulation}
        onResetWorkspace={handleResetWorkspace}
        libraryStats={libraryStats}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          matterId={matterId}
          replyVersion={replyVersion}
          simulation={simulation}
          backendMode={backendMode}
          onQuickSearch={() => setActiveTab('search')}
          onQuickPetition={handleQuickPetition}
          onResetWorkspace={handleResetWorkspace}
          onExportSession={handleExportSession}
        />

        {/* 5 Primary Workspace Tabs */}
        <nav className="border-b border-[#E6EAF0] bg-[#FFFFFF] px-6">
          <div className="flex gap-6 overflow-x-auto">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setActiveTab(t.key)}
                  className={`inline-flex shrink-0 items-center gap-2 border-b-2 py-3 text-[13.5px] font-medium transition focus:outline-none ${
                    active
                      ? 'border-[#1E40AF] font-semibold text-[#0F172A]'
                      : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'text-[#1E40AF]' : 'text-[#64748B]'}`} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Main Workspace Canvas */}
        <main className="mx-auto w-full max-w-[1280px] flex-1 px-6 py-6">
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
              autoTriggerQ10Token={q10Token}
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
