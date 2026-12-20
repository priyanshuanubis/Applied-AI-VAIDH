import React from 'react';
import {
  Scale,
  FileText,
  Search,
  Sparkles,
  Briefcase,
  Activity,
  Sun,
  Moon,
  Lock,
  ShieldCheck,
  PanelLeftClose,
  PanelLeftOpen,
  SlidersHorizontal,
} from 'lucide-react';
import { MatterId, ReplyVersion, SimulationFlags, TabKey } from '../types/vaidh';

interface SidebarNavProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  activeTab: TabKey;
  onSelectTab: (t: TabKey) => void;
  matterId: MatterId;
  onChangeMatter: (m: MatterId) => void;
  replyVersion: ReplyVersion;
  onChangeReplyVersion: (v: ReplyVersion) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  simulation: SimulationFlags;
  onOpenAudit: () => void;
  libraryStats: { docs: number; words: number };
}

const NAV_ITEMS: Array<{
  key: TabKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'documents', label: 'Documents & OCR', icon: FileText },
  { key: 'search', label: 'Legal Research', icon: Search },
  { key: 'reranker', label: 'Model Reranking', icon: Sparkles },
  { key: 'matter', label: 'Matter & Minutes', icon: Briefcase },
  { key: 'system', label: 'System & Isolation', icon: Activity },
];

export const SidebarNav: React.FC<SidebarNavProps> = ({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  activeTab,
  onSelectTab,
  matterId,
  onChangeMatter,
  replyVersion,
  onChangeReplyVersion,
  theme,
  onToggleTheme,
  simulation,
  onOpenAudit,
  libraryStats,
}) => {
  const hasFault = simulation.unreadablePdf || simulation.unavailableModel;

  const content = (isMobile: boolean) => (
    <div className="flex h-full flex-col justify-between bg-[var(--surface)] text-[var(--ink)]">
      <div className="overflow-y-auto px-3 py-4">
        {/* Brand Header */}
        <div className="flex items-center justify-between gap-2 px-1 pb-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm">
              <Scale className="h-4 w-4" />
            </div>
            {(!collapsed || isMobile) && (
              <div className="min-w-0">
                <div className="font-display text-[15px] font-bold tracking-tight text-[var(--ink)]">
                  Vaidh
                </div>
                <div className="text-[11px] font-medium text-[var(--muted)]">Legal AI Studio</div>
              </div>
            )}
          </div>

          {!isMobile && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="rounded-lg p-1.5 text-[var(--muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="mt-2 space-y-1" aria-label="Workspace navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  onSelectTab(item.key);
                  if (isMobile) onCloseMobile();
                }}
                title={collapsed && !isMobile ? item.label : undefined}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium transition ${
                  active
                    ? 'bg-[var(--brand-soft)] text-[var(--brand-text)]'
                    : 'text-[var(--ink-2)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]'
                } ${collapsed && !isMobile ? 'justify-center px-0' : ''}`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Client Workspace Switcher */}
        {(!collapsed || isMobile) && (
          <div className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3">
            <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-[var(--muted)]">
              <span>Active Client</span>
              {matterId === 'matter-b' ? (
                <Lock className="h-3.5 w-3.5 text-[var(--brand-text)]" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--emerald-text)]" />
              )}
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--surface-muted)] p-1 text-xs">
              <button
                type="button"
                onClick={() => onChangeMatter('matter-a')}
                className={`rounded-lg py-1.5 font-medium transition ${
                  matterId === 'matter-a'
                    ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                Client A
              </button>
              <button
                type="button"
                onClick={() => onChangeMatter('matter-b')}
                className={`rounded-lg py-1.5 font-medium transition ${
                  matterId === 'matter-b'
                    ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                Client B
              </button>
            </div>

            <div className="mt-2 text-[11px] font-medium text-[var(--ink-2)]">
              {matterId === 'matter-a' ? 'Aster Components Dispute' : 'Malabar Trading (Isolated)'}
            </div>

            {matterId === 'matter-a' && (
              <div className="mt-3 border-t border-[var(--border)] pt-2.5">
                <div className="mb-1.5 flex items-center justify-between text-[11px] text-[var(--muted)]">
                  <span>Reply Copy</span>
                  {replyVersion === 'v1' ? (
                    <button
                      type="button"
                      onClick={() => onChangeReplyVersion('v2')}
                      className="font-medium text-[var(--amber-text)] hover:underline"
                    >
                      v2 ready →
                    </button>
                  ) : (
                    <span className="font-medium text-[var(--emerald-text)]">Latest</span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--surface-muted)] p-1 text-[11px]">
                  <button
                    type="button"
                    onClick={() => onChangeReplyVersion('v1')}
                    className={`rounded-lg py-1 font-medium transition ${
                      replyVersion === 'v1'
                        ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                        : 'text-[var(--muted)]'
                    }`}
                  >
                    v1 · 28 Mar
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeReplyVersion('v2')}
                    className={`rounded-lg py-1 font-medium transition ${
                      replyVersion === 'v2'
                        ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                        : 'text-[var(--muted)]'
                    }`}
                  >
                    v2 · 30 Mar
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Controls */}
      <div className="border-t border-[var(--border)] px-3 py-3">
        {(!collapsed || isMobile) ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onToggleTheme}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] py-1.5 text-xs font-medium text-[var(--ink-2)] transition hover:bg-[var(--surface-muted)]"
              >
                {theme === 'light' ? (
                  <>
                    <Moon className="h-3.5 w-3.5" />
                    <span>Dark</span>
                  </>
                ) : (
                  <>
                    <Sun className="h-3.5 w-3.5" />
                    <span>Light</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onOpenAudit}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-1.5 text-xs font-medium transition ${
                  hasFault
                    ? 'border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber-text)]'
                    : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink-2)] hover:bg-[var(--surface-muted)]'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Controls</span>
              </button>
            </div>
            <div className="tabular text-center text-[11px] text-[var(--muted)]">
              {libraryStats.docs} docs · {(libraryStats.words / 1_000_000).toFixed(1)}M words
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={onToggleTheme}
              title="Toggle theme"
              className="rounded-xl p-2 text-[var(--muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onOpenAudit}
              title="Workspace controls & simulation"
              className="rounded-xl p-2 text-[var(--muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-[var(--border)] lg:block ${
          collapsed ? 'w-[68px]' : 'w-[244px]'
        } transition-[width] duration-150`}
      >
        {content(false)}
      </aside>

      {/* Mobile Slide-Out Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/40" onClick={onCloseMobile} />
          <aside className="relative z-10 w-[264px] border-r border-[var(--border)] bg-[var(--surface)] shadow-2xl">
            {content(true)}
          </aside>
        </div>
      )}
    </>
  );
};
