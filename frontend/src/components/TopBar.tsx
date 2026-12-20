import React from 'react';
import { MatterId, ReplyVersion, SimulationFlags } from '../types/vaidh';

interface TopBarProps {
  matterId: MatterId;
  onChangeMatter: (m: MatterId) => void;
  replyVersion: ReplyVersion;
  onChangeReplyVersion: (v: ReplyVersion) => void;
  simulation: SimulationFlags;
  onOpenAudit: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  matterId,
  onChangeMatter,
  replyVersion,
  onChangeReplyVersion,
  simulation,
  onOpenAudit,
}) => {
  const degraded = simulation.unreadablePdf || simulation.unavailableModel;

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-[var(--border)] bg-[var(--panel)] px-6">
      {/* Left: Matter Dropdown + Revision Pill */}
      <div className="flex min-w-0 items-center gap-4">
        <select
          aria-label="Active client matter"
          value={matterId}
          onChange={(e) => onChangeMatter(e.target.value as MatterId)}
          className="cursor-pointer bg-transparent text-[13px] font-medium text-[var(--ink)] focus:outline-none"
        >
          <option value="matter-a" className="bg-[var(--panel)] text-[var(--ink)]">
            Client A · Aster Components
          </option>
          <option value="matter-b" className="bg-[var(--panel)] text-[var(--ink)]">
            Client B · Malabar Trading
          </option>
        </select>

        {matterId === 'matter-a' ? (
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--bg)] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => onChangeReplyVersion('v1')}
                className={`rounded-md px-2.5 py-0.5 font-medium transition ${
                  replyVersion === 'v1'
                    ? 'bg-[var(--panel-alt)] text-[var(--ink)]'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                v1 Original
              </button>
              <button
                type="button"
                onClick={() => onChangeReplyVersion('v2')}
                className={`rounded-md px-2.5 py-0.5 font-medium transition ${
                  replyVersion === 'v2'
                    ? 'bg-[var(--panel-alt)] text-[var(--ink)]'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                v2 Corrected
              </button>
            </div>
            {replyVersion === 'v2' && (
              <span className="rounded-md bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-400 ring-1 ring-amber-500/25">
                v1 Superseded
              </span>
            )}
          </div>
        ) : (
          <span className="text-[11px] text-[var(--muted)]">Isolated workspace</span>
        )}
      </div>

      {/* Right: One Status Dot + Single Audit Drawer Trigger */}
      <div className="flex shrink-0 items-center gap-5">
        <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
          <span
            className={`h-2 w-2 rounded-full ${degraded ? 'bg-amber-400' : 'bg-emerald-400'}`}
          />
          <span>{degraded ? 'Degraded' : 'Ready'}</span>
        </div>

        <button
          type="button"
          onClick={onOpenAudit}
          className="rounded-lg border border-[var(--border)] bg-[var(--panel-alt)] px-3 py-1 text-xs font-medium text-[var(--ink)] transition hover:border-indigo-500/40"
        >
          Audit
        </button>
      </div>
    </header>
  );
};
