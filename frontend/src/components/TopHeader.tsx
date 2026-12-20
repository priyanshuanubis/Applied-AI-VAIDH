import React from 'react';
import { Menu, RotateCcw } from 'lucide-react';
import { MatterId, ReplyVersion, SimulationFlags, TabKey } from '../types/vaidh';

interface TopHeaderProps {
  activeTab: TabKey;
  matterId: MatterId;
  replyVersion: ReplyVersion;
  simulation: SimulationFlags;
  onOpenMobileNav: () => void;
  onOpenAudit: () => void;
  onReset: () => void;
}

const TAB_TITLES: Record<TabKey, { title: string; subtitle: string }> = {
  documents: {
    title: 'Documents & OCR Intake',
    subtitle: 'Side-by-side PDF verification, Hindi/English OCR fallback, and clickable entity provenance',
  },
  search: {
    title: 'Legal Research',
    subtitle: 'Search 244 Supreme Court judgments & statutory extracts with source-grounded answers',
  },
  reranker: {
    title: 'Reranker & Ablation',
    subtitle: 'Compare Hybrid retrieval against fine-tuned MiniLM cross-encoder checkpoints',
  },
  matter: {
    title: 'Matter Comparison & Minutes',
    subtitle: 'Track conflicting party payment assertions, counterfactual claims, and meeting minutes',
  },
  system: {
    title: 'System & Isolation',
    subtitle: 'CPU latency/memory optimizations, strict client barriers, and fault simulation guards',
  },
};

export const TopHeader: React.FC<TopHeaderProps> = ({
  activeTab,
  matterId,
  replyVersion,
  simulation,
  onOpenMobileNav,
  onOpenAudit,
  onReset,
}) => {
  const meta = TAB_TITLES[activeTab];
  const degraded = simulation.unreadablePdf || simulation.unavailableModel;

  return (
    <header className="flex min-h-[56px] shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 sm:px-6">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation"
          className="rounded-lg border border-[var(--border)] p-1.5 text-[var(--ink-2)] hover:bg-[var(--surface-muted)] lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="min-w-0">
          <h1 className="font-display truncate text-[15px] font-bold tracking-tight text-[var(--ink)]">
            {meta.title}
          </h1>
          <p className="hidden truncate text-xs text-[var(--muted)] sm:block">{meta.subtitle}</p>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <span
          className={`whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium ${
            matterId === 'matter-a'
              ? 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink-2)]'
              : 'border-[var(--brand-border)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
          }`}
        >
          {matterId === 'matter-a' ? (
            <>
              <span>Client A</span>
              <span className="hidden sm:inline"> · Reply {replyVersion}</span>
              <span className="sm:hidden"> · {replyVersion}</span>
            </>
          ) : (
            'Client B'
          )}
        </span>

        <button
          type="button"
          onClick={onOpenAudit}
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-1 text-xs font-medium transition sm:px-2.5 ${
            degraded
              ? 'border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber-text)]'
              : 'border-[var(--emerald-border)] bg-[var(--emerald-soft)] text-[var(--emerald-text)]'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              degraded ? 'bg-amber-500' : 'bg-emerald-500'
            }`}
          />
          <span className="hidden sm:inline">{degraded ? 'Fault Simulated' : 'Ready'}</span>
        </button>

        <button
          type="button"
          onClick={onReset}
          title="Reset workspace"
          className="inline-flex items-center gap-1 whitespace-nowrap rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
        >
          <RotateCcw className="h-3 w-3" />
          <span className="hidden sm:inline">Reset</span>
        </button>
      </div>
    </header>
  );
};
