import React from 'react';
import { MatterId, ReplyVersion, SimulationFlags } from '../types/vaidh';

interface TopBarProps {
  matterId: MatterId;
  replyVersion: ReplyVersion;
  simulation: SimulationFlags;
  onResetWorkspace: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  matterId,
  replyVersion,
  simulation,
  onResetWorkspace,
}) => {
  const degraded = simulation.unreadablePdf || simulation.unavailableModel;

  return (
    <header className="flex items-center justify-between gap-4 border-b border-[#ECEEF2] bg-[#FFFFFF] px-8 py-4">
      <h1 className="min-w-0 truncate text-[15px] font-semibold tracking-tight text-[#111827]">
        {matterId === 'matter-a'
          ? `Client A · Aster Components (${replyVersion})`
          : 'Client B · Malabar Trading (Isolated)'}
      </h1>

      <div className="flex shrink-0 items-center gap-5">
        <div className="flex items-center gap-2 text-xs text-[#6B7280]">
          <span
            className={`h-2 w-2 rounded-full ${degraded ? 'bg-amber-500' : 'bg-emerald-500'}`}
          />
          <span>{degraded ? 'Degraded' : 'Ready'}</span>
        </div>

        <button
          type="button"
          onClick={onResetWorkspace}
          className="rounded-md px-2.5 py-1 text-xs font-medium text-[#6B7280] transition hover:bg-[#F7F8FA] hover:text-[#111827]"
        >
          Reset
        </button>
      </div>
    </header>
  );
};
