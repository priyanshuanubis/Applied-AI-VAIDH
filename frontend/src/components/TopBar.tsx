import React, { useState } from 'react';
import { MoreHorizontal, RotateCcw, Download, Server } from 'lucide-react';
import { MatterId, ReplyVersion, SimulationFlags } from '../types/vaidh';

interface TopBarProps {
  matterId: MatterId;
  replyVersion: ReplyVersion;
  simulation: SimulationFlags;
  backendMode: 'local-adapter' | 'fastapi';
  onResetWorkspace: () => void;
  onExportSession: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  matterId,
  replyVersion,
  simulation,
  backendMode,
  onResetWorkspace,
  onExportSession,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const degraded = simulation.unreadablePdf || simulation.unavailableModel;

  return (
    <header className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#FFFFFF] px-6 py-3.5">
      <div>
        <h1 className="text-base font-semibold tracking-tight text-[#0F172A]">
          Legal Research &amp; Matter Workspace
        </h1>
        <p className="text-xs text-[#64748B]">
          Source-linked intake, hybrid precedent search, and matter verification
        </p>
      </div>

      <div className="flex items-center gap-2.5">
        <span className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs font-medium text-[#0F172A]">
          {matterId === 'matter-a' ? 'Client A · matter-a' : 'Client B · matter-b'}
        </span>
        <span className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs font-medium text-[#475569]">
          {matterId === 'matter-a' ? `Reply ${replyVersion}` : 'Matter-A Isolated'}
        </span>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
            degraded
              ? 'border-amber-200 bg-amber-50 text-amber-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${degraded ? 'bg-amber-500' : 'bg-emerald-500'}`} />
          {degraded ? 'Simulated Fault' : 'Ready'}
        </span>

        {/* Overflow Actions */}
        <div className="relative">
          <button
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="Workspace actions"
            className="rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] p-1.5 text-[#475569] transition hover:bg-slate-50 hover:text-[#0F172A]"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
          {menuOpen && (
            <div
              onMouseLeave={() => setMenuOpen(false)}
              className="absolute right-0 z-30 mt-1.5 w-52 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-1.5 shadow-lg"
            >
              <button
                onClick={() => {
                  setMenuOpen(false);
                  onResetWorkspace();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#334155] hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#64748B]" />
                Reset Demo State
              </button>
              <button
                onClick={() => {
                  setMenuOpen(false);
                  onExportSession();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#334155] hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5 text-[#64748B]" />
                Export Session JSON
              </button>
              <div className="mt-1 border-t border-[#E2E8F0] px-3 py-1.5 text-[11px] text-[#64748B]">
                <span className="inline-flex items-center gap-1.5">
                  <Server className="h-3 w-3" />
                  Adapter: {backendMode === 'fastapi' ? 'Local Python API' : 'Typed Static Bundle'}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
