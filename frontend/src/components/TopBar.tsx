import React, { useState } from 'react';
import {
  MoreHorizontal,
  RotateCcw,
  Download,
  Server,
  Sparkles,
  Search,
  ShieldCheck,
  Lock,
} from 'lucide-react';
import { MatterId, ReplyVersion, SimulationFlags } from '../types/vaidh';

interface TopBarProps {
  matterId: MatterId;
  replyVersion: ReplyVersion;
  simulation: SimulationFlags;
  backendMode: 'local-adapter' | 'fastapi';
  onQuickSearch: () => void;
  onQuickPetition: () => void;
  onResetWorkspace: () => void;
  onExportSession: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  matterId,
  replyVersion,
  simulation,
  backendMode,
  onQuickSearch,
  onQuickPetition,
  onResetWorkspace,
  onExportSession,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const degraded = simulation.unreadablePdf || simulation.unavailableModel;

  return (
    <header className="border-b border-[#E6EAF0] bg-[#FFFFFF] px-6 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        {/* Title & Subtitle — safeguarded against clipping */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            <h1 className="truncate text-[16px] font-semibold leading-snug tracking-tight text-[#0F172A]">
              Legal Research &amp; Matter Workspace
            </h1>
            <span className="hidden rounded-md border border-[#E6EAF0] bg-[#F6F8FB] px-2 py-0.5 text-[10px] font-medium text-[#64748B] sm:inline-block">
              IIT Kanpur · Exploration Lab
            </span>
          </div>
          <p className="mt-0.5 truncate text-xs leading-normal text-[#64748B]">
            Source-verified OCR, hybrid precedent search, and isolated client review
          </p>
        </div>

        {/* Status Pills & Quick Command Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
              matterId === 'matter-a'
                ? 'border-[#E6EAF0] bg-[#F6F8FB] text-[#0F172A]'
                : 'border-indigo-200 bg-indigo-50/70 text-indigo-900'
            }`}
          >
            {matterId === 'matter-b' ? (
              <Lock className="h-3 w-3 text-indigo-600" />
            ) : (
              <ShieldCheck className="h-3 w-3 text-emerald-600" />
            )}
            <span>
              {matterId === 'matter-a' ? 'Client A · matter-a' : 'Restricted · matter-b'}
            </span>
          </span>

          {matterId === 'matter-a' && (
            <span
              className={`num-tabular inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${
                replyVersion === 'v1'
                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                  : 'border-blue-200 bg-blue-50 text-[#1E40AF]'
              }`}
            >
              {replyVersion === 'v1' ? 'Superseded v1' : 'Corrected v2'}
            </span>
          )}

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
              degraded
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${degraded ? 'bg-amber-500' : 'bg-emerald-500'}`}
            />
            <span>{degraded ? 'Degraded' : 'Verified · Ready'}</span>
          </span>

          {/* Quick Search / Petition Shortcut */}
          {matterId === 'matter-a' ? (
            <button
              type="button"
              onClick={onQuickPetition}
              className="hidden items-center gap-1.5 rounded-lg border border-[#E6EAF0] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-medium text-[#1E40AF] transition hover:border-[#2563EB]/40 hover:bg-[#EFF6FF] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 md:inline-flex"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Petition Q10</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onQuickSearch}
              className="hidden items-center gap-1.5 rounded-lg border border-[#E6EAF0] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-medium text-[#475569] transition hover:bg-[#F6F8FB] hover:text-[#0F172A] md:inline-flex"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Quick Search</span>
            </button>
          )}

          {/* Overflow Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Workspace actions"
              className="rounded-lg border border-[#E6EAF0] bg-[#FFFFFF] p-1.5 text-[#475569] transition hover:bg-[#F6F8FB] hover:text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
            {menuOpen && (
              <div
                onMouseLeave={() => setMenuOpen(false)}
                className="absolute right-0 z-30 mt-1.5 w-56 rounded-xl border border-[#E6EAF0] bg-[#FFFFFF] p-1.5 shadow-elevated"
              >
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onResetWorkspace();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#475569] transition hover:bg-[#F6F8FB] hover:text-[#0F172A]"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-[#64748B]" />
                  <span>Reset Demo State</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onExportSession();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#475569] transition hover:bg-[#F6F8FB] hover:text-[#0F172A]"
                >
                  <Download className="h-3.5 w-3.5 text-[#64748B]" />
                  <span>Export Session JSON</span>
                </button>
                <div className="mt-1 border-t border-[#E6EAF0] px-3 py-2 text-[11px] text-[#64748B]">
                  <span className="inline-flex items-center gap-1.5">
                    <Server className="h-3 w-3" />
                    <span>{backendMode === 'fastapi' ? 'Connected: FastAPI :8000' : 'Adapter: Bundled Artifacts'}</span>
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
