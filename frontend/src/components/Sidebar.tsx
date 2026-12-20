import React, { useState } from 'react';
import { PanelLeftClose, PanelLeftOpen, Scale } from 'lucide-react';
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
      <aside className="flex w-12 shrink-0 flex-col items-center justify-between border-r border-[#ECEEF2] bg-[#F7F8FA] py-4">
        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Expand sidebar"
            className="rounded-md p-1.5 text-[#6B7280] transition hover:bg-[#ECEEF2]/60 hover:text-[#111827]"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onChangeMatter('matter-a')}
            className={`h-7 w-7 rounded-md text-xs font-medium transition ${
              matterId === 'matter-a' ? 'bg-[#FFFFFF] text-[#111827] ring-1 ring-[#ECEEF2]' : 'text-[#6B7280]'
            }`}
          >
            A
          </button>
          <button
            type="button"
            onClick={() => onChangeMatter('matter-b')}
            className={`h-7 w-7 rounded-md text-xs font-medium transition ${
              matterId === 'matter-b' ? 'bg-[#FFFFFF] text-[#111827] ring-1 ring-[#ECEEF2]' : 'text-[#6B7280]'
            }`}
          >
            B
          </button>
        </div>
        <span className="tabular text-[10px] text-[#6B7280]">{libraryStats.docs}</span>
      </aside>
    );
  }

  return (
    <aside className="flex w-[220px] shrink-0 flex-col justify-between border-r border-[#ECEEF2] bg-[#F7F8FA]">
      <div className="px-4 py-5">
        {/* Vaidh Logo */}
        <div className="flex items-center justify-between pb-5">
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-[#1D4ED8]" />
            <span className="text-[15px] font-semibold tracking-tight text-[#111827]">Vaidh</span>
          </div>
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Collapse sidebar"
            className="rounded-md p-1 text-[#6B7280] transition hover:bg-[#ECEEF2]/70 hover:text-[#111827]"
          >
            <PanelLeftClose className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Minimal Matter Switcher */}
        <div className="space-y-1">
          <div className="px-2 pb-1 text-[11px] font-medium text-[#6B7280]">Workspace</div>
          {(
            [
              { id: 'matter-a', label: 'Client A' },
              { id: 'matter-b', label: 'Client B' },
            ] as const
          ).map((item) => {
            const active = matterId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeMatter(item.id)}
                className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-[13px] transition ${
                  active
                    ? 'bg-[#FFFFFF] font-medium text-[#111827] ring-1 ring-[#ECEEF2]'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                <span>{item.label}</span>
                <span className="text-[11px] text-[#9CA3AF]">{item.id}</span>
              </button>
            );
          })}
        </div>

        {/* Compact Reply Toggle */}
        {matterId === 'matter-a' ? (
          <div className="mt-6">
            <div className="mb-1.5 flex items-center justify-between px-2">
              <span className="text-[11px] font-medium text-[#6B7280]">Reply</span>
              {replyVersion === 'v1' && (
                <button
                  type="button"
                  onClick={() => onChangeReplyVersion('v2')}
                  className="text-[11px] font-medium text-[#1D4ED8] hover:underline"
                >
                  v2 available
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 rounded-md border border-[#ECEEF2] bg-[#FFFFFF] p-0.5 text-xs">
              {(['v1', 'v2'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => onChangeReplyVersion(v)}
                  className={`rounded py-1 font-medium transition ${
                    replyVersion === v
                      ? 'bg-[#F7F8FA] text-[#111827]'
                      : 'text-[#6B7280] hover:text-[#111827]'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
            <div className="tabular mt-1.5 px-2 text-[11px] text-[#6B7280]">
              {replyVersion === 'v1' ? '28 Mar 2026 (Original)' : '30 Mar 2026 (Corrected)'}
            </div>
          </div>
        ) : (
          <div className="mt-6 px-2 text-[11px] leading-relaxed text-[#6B7280]">
            Client A records isolated.
          </div>
        )}

        {/* Quiet Simulation Controls */}
        <div className="mt-6 border-t border-[#ECEEF2] pt-4">
          <button
            type="button"
            onClick={() => setSimOpen((s) => !s)}
            className="px-2 text-[11px] font-medium text-[#6B7280] hover:text-[#111827]"
          >
            {simOpen ? 'Hide simulation' : 'Fault simulation…'}
          </button>
          {simOpen && (
            <div className="mt-2.5 space-y-2 px-2 text-xs text-[#4B5563]">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={simulation.unreadablePdf}
                  onChange={(e) =>
                    onChangeSimulation({ ...simulation, unreadablePdf: e.target.checked })
                  }
                  className="rounded accent-[#1D4ED8]"
                />
                <span>Unreadable PDF</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={simulation.unavailableModel}
                  onChange={(e) =>
                    onChangeSimulation({ ...simulation, unavailableModel: e.target.checked })
                  }
                  className="rounded accent-[#1D4ED8]"
                />
                <span>Unavailable model</span>
              </label>
            </div>
          )}
        </div>
      </div>

      {/* One-line corpus count */}
      <div className="border-t border-[#ECEEF2] px-6 py-3.5 text-[11px] text-[#6B7280]">
        <span className="tabular">{libraryStats.docs} records</span>
      </div>
    </aside>
  );
};
