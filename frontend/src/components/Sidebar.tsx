import React, { useState } from 'react';
import {
  Scale,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  AlertTriangle,
  Database,
  RotateCcw,
  SlidersHorizontal,
  ChevronDown,
  ChevronRight,
  ArrowUpRight,
} from 'lucide-react';
import { MatterId, ReplyVersion, SimulationFlags } from '../types/vaidh';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  matterId: MatterId;
  onChangeMatter: (m: MatterId) => void;
  replyVersion: ReplyVersion;
  onChangeReplyVersion: (v: ReplyVersion) => void;
  simulation: SimulationFlags;
  onChangeSimulation: (s: SimulationFlags) => void;
  onResetWorkspace: () => void;
  libraryStats: { docs: number; words: number };
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggleCollapse,
  matterId,
  onChangeMatter,
  replyVersion,
  onChangeReplyVersion,
  simulation,
  onChangeSimulation,
  onResetWorkspace,
  libraryStats,
}) => {
  const [simOpen, setSimOpen] = useState(false);

  if (collapsed) {
    return (
      <aside className="flex w-16 shrink-0 flex-col items-center justify-between border-r border-[#E6EAF0] bg-[#FFFFFF] py-4">
        <div className="flex flex-col items-center gap-3">
          <div
            title="Vaidh Legal Intelligence"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1E40AF] text-white shadow-sm"
          >
            <Scale className="h-4 w-4" />
          </div>
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Expand navigation rail"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6EAF0] bg-[#F6F8FB] text-[#475569] transition hover:border-slate-300 hover:text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>

          <div className="my-1 h-px w-8 bg-[#E6EAF0]" />

          <button
            type="button"
            onClick={() => onChangeMatter('matter-a')}
            title="Client A (matter-a)"
            className={`flex h-8 w-8 items-center justify-center rounded-lg text-xs font-semibold transition ${
              matterId === 'matter-a'
                ? 'bg-[#EFF6FF] text-[#1E40AF] ring-1 ring-[#2563EB]/30'
                : 'text-[#64748B] hover:bg-[#F6F8FB]'
            }`}
          >
            A
          </button>
          <button
            type="button"
            onClick={() => onChangeMatter('matter-b')}
            title="Client B (matter-b)"
            className={`flex h-8 w-8 items-center justify-center rounded-lg text-xs font-semibold transition ${
              matterId === 'matter-b'
                ? 'bg-[#EFF6FF] text-[#1E40AF] ring-1 ring-[#2563EB]/30'
                : 'text-[#64748B] hover:bg-[#F6F8FB]'
            }`}
          >
            B
          </button>
        </div>

        <div className="flex flex-col items-center gap-2">
          {(simulation.unreadablePdf || simulation.unavailableModel) && (
            <span title="Simulated Fault Active" className="text-amber-500">
              <AlertTriangle className="h-4 w-4" />
            </span>
          )}
          <button
            type="button"
            onClick={onResetWorkspace}
            title="Reset workspace"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F6F8FB] hover:text-[#0F172A]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside className="flex w-64 shrink-0 flex-col justify-between border-r border-[#E6EAF0] bg-[#FFFFFF]">
      <div className="overflow-y-auto px-4 py-4">
        {/* Wordmark */}
        <div className="flex items-center justify-between gap-2 border-b border-[#E6EAF0] pb-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#1E40AF] text-white shadow-sm">
              <Scale className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold tracking-tight text-[#0F172A]">Vaidh</div>
              <div className="truncate text-[11px] text-[#64748B]">Legal Intelligence</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Collapse navigation rail"
            className="shrink-0 rounded-lg p-1.5 text-[#64748B] transition hover:bg-[#F6F8FB] hover:text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        </div>

        {/* Client Matter Switcher */}
        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between px-0.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Client Matter
            </span>
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          </div>
          <div className="space-y-1.5">
            {(
              [
                {
                  id: 'matter-a',
                  title: 'Client A',
                  code: 'matter-a',
                  desc: 'Aster Components dispute',
                },
                {
                  id: 'matter-b',
                  title: 'Client B',
                  code: 'matter-b',
                  desc: 'Malabar Trading isolated',
                },
              ] as const
            ).map((opt) => {
              const active = matterId === opt.id;
              return (
                <label
                  key={opt.id}
                  onClick={() => onChangeMatter(opt.id)}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 transition ${
                    active
                      ? 'border-[#2563EB]/35 bg-[#EFF6FF]/65 shadow-pane'
                      : 'border-[#E6EAF0] bg-[#FFFFFF] hover:bg-[#F6F8FB]'
                  }`}
                >
                  <input
                    type="radio"
                    name="matter-switcher"
                    checked={active}
                    onChange={() => onChangeMatter(opt.id)}
                    className="mt-0.5 accent-[#2563EB]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-[#0F172A]">{opt.title}</span>
                      <span className="font-mono text-[10px] text-[#64748B]">{opt.code}</span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[#64748B]">{opt.desc}</div>
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        {/* Reply Revision Selector */}
        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between px-0.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Reply Revision
            </span>
            {matterId === 'matter-a' && replyVersion === 'v1' && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800 ring-1 ring-amber-200/80">
                Newer copy exists
                <ArrowUpRight className="h-2.5 w-2.5" />
              </span>
            )}
          </div>

          {matterId === 'matter-a' ? (
            <div className="space-y-1.5">
              {(
                [
                  { id: 'v1', title: 'v1 Original', date: '28 Mar 2026' },
                  { id: 'v2', title: 'v2 Corrected', date: '30 Mar 2026' },
                ] as const
              ).map((ver) => {
                const active = replyVersion === ver.id;
                return (
                  <label
                    key={ver.id}
                    onClick={() => onChangeReplyVersion(ver.id)}
                    className={`flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2 transition ${
                      active
                        ? 'border-[#2563EB]/35 bg-[#EFF6FF]/65 shadow-pane'
                        : 'border-[#E6EAF0] bg-[#FFFFFF] hover:bg-[#F6F8FB]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="radio"
                        name="reply-revision"
                        checked={active}
                        onChange={() => onChangeReplyVersion(ver.id)}
                        className="accent-[#2563EB]"
                      />
                      <span className="text-xs font-semibold text-[#0F172A]">{ver.title}</span>
                    </div>
                    <span className="num-tabular font-mono text-[10px] text-[#64748B]">
                      {ver.date}
                    </span>
                  </label>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[#E6EAF0] bg-[#F6F8FB] px-3 py-2.5 text-[11px] leading-relaxed text-[#64748B]">
              Matter A revisions and meeting notes are restricted under client isolation.
            </div>
          )}
        </div>

        {/* Compact Simulation & Reset */}
        <div className="mt-5 border-t border-[#E6EAF0] pt-4">
          <button
            type="button"
            onClick={() => setSimOpen((s) => !s)}
            className="flex w-full items-center justify-between rounded-lg px-1 py-1 text-left text-xs font-medium text-[#475569] transition hover:text-[#0F172A]"
          >
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#64748B]" />
              <span>Simulation &amp; Reset</span>
            </span>
            {simOpen ? (
              <ChevronDown className="h-3.5 w-3.5 text-[#64748B]" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 text-[#64748B]" />
            )}
          </button>

          {simOpen && (
            <div className="mt-2 space-y-2 rounded-xl border border-[#E6EAF0] bg-[#F6F8FB] p-3">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#475569]">
                <input
                  type="checkbox"
                  checked={simulation.unreadablePdf}
                  onChange={(e) =>
                    onChangeSimulation({ ...simulation, unreadablePdf: e.target.checked })
                  }
                  className="rounded accent-[#2563EB]"
                />
                <span>Simulate unreadable PDF</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#475569]">
                <input
                  type="checkbox"
                  checked={simulation.unavailableModel}
                  onChange={(e) =>
                    onChangeSimulation({ ...simulation, unavailableModel: e.target.checked })
                  }
                  className="rounded accent-[#2563EB]"
                />
                <span>Simulate unavailable model</span>
              </label>
              <button
                type="button"
                onClick={onResetWorkspace}
                className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#E6EAF0] bg-[#FFFFFF] py-1.5 text-[11px] font-medium text-[#475569] transition hover:bg-slate-50 hover:text-[#0F172A]"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset Workspace</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Corpus Readout Footer */}
      <div className="border-t border-[#E6EAF0] bg-[#F6F8FB]/60 px-4 py-3 text-[11px] text-[#64748B]">
        <div className="flex items-center gap-2">
          <Database className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
          <span className="num-tabular truncate font-medium">
            {libraryStats.docs} records · {libraryStats.words.toLocaleString()} words
          </span>
        </div>
      </div>
    </aside>
  );
};
