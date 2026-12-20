import React, { useState } from 'react';
import {
  Scale,
  ChevronsLeft,
  ChevronsRight,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
  AlertTriangle,
  Database,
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
  libraryStats,
}) => {
  const [simOpen, setSimOpen] = useState(false);

  if (collapsed) {
    return (
      <aside className="flex w-14 shrink-0 flex-col items-center justify-between border-r border-[#E2E8F0] bg-[#FFFFFF] py-4">
        <div className="flex flex-col items-center gap-4">
          <button
            onClick={onToggleCollapse}
            title="Expand sidebar"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] transition hover:bg-slate-50 hover:text-[#0F172A]"
          >
            <ChevronsRight className="h-4 w-4" />
          </button>
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB]">
            <Scale className="h-4 w-4" />
          </div>
        </div>
        <div className="flex flex-col items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
          <span>{matterId === 'matter-a' ? 'A' : 'B'}</span>
          {(simulation.unreadablePdf || simulation.unavailableModel) && (
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          )}
        </div>
      </aside>
    );
  }

  return (
    <aside className="flex w-[260px] shrink-0 flex-col justify-between border-r border-[#E2E8F0] bg-[#FFFFFF]">
      <div className="overflow-y-auto px-4 py-4">
        {/* Brand Header */}
        <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2563EB] text-white">
              <Scale className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight text-[#0F172A]">Vaidh</div>
              <div className="text-[11px] text-[#64748B]">Matter Workspace</div>
            </div>
          </div>
          <button
            onClick={onToggleCollapse}
            title="Collapse sidebar"
            className="rounded-md px-2 py-1 text-xs font-medium text-[#64748B] transition hover:bg-slate-100 hover:text-[#0F172A]"
          >
            <span className="inline-flex items-center gap-0.5">
              <ChevronsLeft className="h-3.5 w-3.5" />
            </span>
          </button>
        </div>

        {/* Client Workspace Radio List */}
        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Client Workspace
            </span>
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          </div>
          <div className="space-y-1.5">
            {(
              [
                { id: 'matter-a', label: 'Client A', sub: 'matter-a · Aster vs Horizon' },
                { id: 'matter-b', label: 'Client B', sub: 'matter-b · Malabar Trading' },
              ] as const
            ).map((opt) => {
              const active = matterId === opt.id;
              return (
                <label
                  key={opt.id}
                  onClick={() => onChangeMatter(opt.id)}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 transition ${
                    active
                      ? 'border-[#2563EB]/40 bg-[#EFF6FF]/70 text-[#0F172A]'
                      : 'border-[#E2E8F0] bg-[#FFFFFF] text-[#475569] hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="client-workspace"
                    checked={active}
                    onChange={() => onChangeMatter(opt.id)}
                    className="mt-1 accent-[#2563EB]"
                  />
                  <div>
                    <div className="text-xs font-semibold text-[#0F172A]">{opt.label}</div>
                    <div className="text-[11px] text-[#64748B]">{opt.sub}</div>
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        {/* Reply Version Radio List */}
        <div className="mt-5">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Reply Version
          </div>
          {matterId === 'matter-a' ? (
            <div className="space-y-1.5">
              {(
                [
                  { id: 'v1', label: 'v1 Original', sub: '28 March 2026' },
                  { id: 'v2', label: 'v2 Corrected', sub: '30 March 2026' },
                ] as const
              ).map((ver) => {
                const active = replyVersion === ver.id;
                return (
                  <label
                    key={ver.id}
                    onClick={() => onChangeReplyVersion(ver.id)}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 transition ${
                      active
                        ? 'border-[#2563EB]/40 bg-[#EFF6FF]/70'
                        : 'border-[#E2E8F0] bg-[#FFFFFF] hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="reply-version"
                      checked={active}
                      onChange={() => onChangeReplyVersion(ver.id)}
                      className="mt-1 accent-[#2563EB]"
                    />
                    <div>
                      <div className="text-xs font-semibold text-[#0F172A]">{ver.label}</div>
                      <div className="text-[11px] text-[#64748B]">{ver.sub}</div>
                    </div>
                  </label>
                );
              })}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-[11px] leading-relaxed text-[#64748B]">
              Client A reply revisions and transcripts are isolated from Client B (`matter-b`).
            </div>
          )}
        </div>

        {/* Expandable System Simulation */}
        <div className="mt-5 border-t border-[#E2E8F0] pt-4">
          <button
            onClick={() => setSimOpen((s) => !s)}
            className="flex w-full items-center justify-between text-left text-xs font-semibold text-[#334155] hover:text-[#0F172A]"
          >
            <span>System Simulation</span>
            {simOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          </button>
          {simOpen && (
            <div className="mt-2.5 space-y-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#334155]">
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
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#334155]">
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
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="border-t border-[#E2E8F0] px-4 py-3 text-[11px] text-[#64748B]">
        <div className="flex items-center gap-1.5">
          <Database className="h-3.5 w-3.5 text-[#94A3B8]" />
          <span>
            Library: {libraryStats.docs} docs · {libraryStats.words.toLocaleString()} words
          </span>
        </div>
      </div>
    </aside>
  );
};
