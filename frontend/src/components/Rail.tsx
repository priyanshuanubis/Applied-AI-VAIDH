import React, { useEffect, useRef, useState } from 'react';
import {
  Scale,
  FileText,
  Search,
  Layers,
  BookOpenCheck,
  ShieldCheck,
  Sun,
  Moon,
  SlidersHorizontal,
  RotateCcw,
} from 'lucide-react';
import { SimulationFlags, TabKey } from '../types/vaidh';

interface RailProps {
  activeTab: TabKey;
  onSelectTab: (t: TabKey) => void;
  theme: 'dark' | 'paper';
  onToggleTheme: () => void;
  simulation: SimulationFlags;
  onChangeSimulation: (s: SimulationFlags) => void;
  onReset: () => void;
}

const NAV_ITEMS: Array<{
  key: TabKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'documents', label: 'Documents & OCR', icon: FileText },
  { key: 'search', label: 'Legal Search', icon: Search },
  { key: 'reranker', label: 'Reranker & Ablation', icon: Layers },
  { key: 'matter', label: 'Matter & Minutes', icon: BookOpenCheck },
  { key: 'system', label: 'System & Benchmarks', icon: ShieldCheck },
];

export const Rail: React.FC<RailProps> = ({
  activeTab,
  onSelectTab,
  theme,
  onToggleTheme,
  simulation,
  onChangeSimulation,
  onReset,
}) => {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!settingsOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, [settingsOpen]);

  return (
    <aside className="relative z-20 flex w-[60px] shrink-0 flex-col items-center justify-between border-r border-[var(--border)] bg-[var(--panel)] py-3.5">
      <div className="flex flex-col items-center gap-5">
        <div
          title="Vaidh Legal AI Studio"
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-indigo-500/30"
        >
          <Scale className="h-4 w-4" />
        </div>

        <nav className="flex flex-col items-center gap-1.5" aria-label="Primary Views">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectTab(item.key)}
                title={item.label}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                className={`group relative flex h-10 w-10 items-center justify-center rounded-xl transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-indigo-500/35'
                    : 'text-[var(--muted)] hover:bg-[var(--panel-alt)] hover:text-[var(--ink)]'
                }`}
              >
                <Icon className="h-[18px] w-[18px]" />
                <span className="pointer-events-none absolute left-14 z-50 whitespace-nowrap rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink)] opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Theme, Simulation & Reset */}
      <div ref={popRef} className="relative flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Switch to Warm Paper' : 'Switch to Dark Studio'}
          aria-label="Toggle theme"
          className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--muted)] transition hover:bg-[var(--panel-alt)] hover:text-[var(--ink)]"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={() => setSettingsOpen((o) => !o)}
          title="Simulation settings"
          aria-label="Simulation settings"
          className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
            simulation.unreadablePdf || simulation.unavailableModel
              ? 'bg-[var(--amber-soft)] text-[var(--amber-text)] ring-1 ring-[var(--amber-border)]'
              : 'text-[var(--muted)] hover:bg-[var(--panel-alt)] hover:text-[var(--ink)]'
          }`}
        >
          <SlidersHorizontal className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onReset}
          title="Reset workspace"
          aria-label="Reset workspace"
          className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--muted)] transition hover:bg-[var(--panel-alt)] hover:text-[var(--ink)]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        {settingsOpen && (
          <div className="absolute bottom-2 left-14 z-50 w-56 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-3.5 text-xs shadow-2xl">
            <div className="mb-2.5 font-semibold text-[var(--ink)]">Fault Simulation</div>
            <div className="space-y-2.5 text-[var(--muted)]">
              <label className="flex cursor-pointer items-center gap-2 hover:text-[var(--ink)]">
                <input
                  type="checkbox"
                  checked={simulation.unreadablePdf}
                  onChange={(e) =>
                    onChangeSimulation({ ...simulation, unreadablePdf: e.target.checked })
                  }
                  className="rounded accent-indigo-500"
                />
                <span>Simulate unreadable PDF</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 hover:text-[var(--ink)]">
                <input
                  type="checkbox"
                  checked={simulation.unavailableModel}
                  onChange={(e) =>
                    onChangeSimulation({ ...simulation, unavailableModel: e.target.checked })
                  }
                  className="rounded accent-indigo-500"
                />
                <span>Simulate unavailable model</span>
              </label>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
