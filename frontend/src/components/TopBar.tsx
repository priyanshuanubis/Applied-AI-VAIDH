import React from 'react';
import { ChevronDown } from 'lucide-react';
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
    <header className="flex min-h-[48px] shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[var(--border)] bg-[var(--panel)] px-4 py-2 sm:px-6">
      {/* Left: Matter Dropdown + Revision Pill (wrap-safe, zero vertical/horizontal clipping) */}
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <div className="relative flex min-w-0 max-w-full items-center">
          <select
            aria-label="Active client matter"
            value={matterId}
            onChange={(e) => onChangeMatter(e.target.value as MatterId)}
            className="min-w-0 max-w-full cursor-pointer appearance-none truncate rounded-lg py-1 pl-1.5 pr-6 text-[13px] font-medium text-[var(--ink)] transition hover:bg-[var(--panel-alt)] focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          >
            <option value="matter-a" className="bg-[var(--panel)] text-[var(--ink)]">
              Client A · Aster Components
            </option>
            <option value="matter-b" className="bg-[var(--panel)] text-[var(--ink)]">
              Client B · Malabar Trading
            </option>
          </select>
          <ChevronDown className="pointer-events-none absolute right-1.5 h-3.5 w-3.5 text-[var(--muted)]" />
        </div>

        {matterId === 'matter-a' ? (
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex shrink-0 items-center rounded-lg border border-[var(--border)] bg-[var(--bg)] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => onChangeReplyVersion('v1')}
                className={`whitespace-nowrap rounded-md px-2.5 py-0.5 font-medium transition ${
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
                className={`whitespace-nowrap rounded-md px-2.5 py-0.5 font-medium transition ${
                  replyVersion === 'v2'
                    ? 'bg-[var(--panel-alt)] text-[var(--ink)]'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                v2 Corrected
              </button>
            </div>
            {replyVersion === 'v2' && (
              <span className="whitespace-nowrap rounded-md border border-[var(--amber-border)] bg-[var(--amber-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--amber-text)]">
                v1 Superseded
              </span>
            )}
          </div>
        ) : (
          <span className="whitespace-nowrap text-[11px] text-[var(--muted)]">
            Isolated workspace
          </span>
        )}
      </div>

      {/* Right: Single Status Dot + Audit Drawer Button */}
      <div className="flex shrink-0 items-center gap-4">
        <div className="flex items-center gap-2 whitespace-nowrap text-xs text-[var(--muted)]">
          <span
            className={`h-2 w-2 rounded-full ${degraded ? 'bg-amber-500' : 'bg-emerald-500'}`}
          />
          <span>{degraded ? 'Degraded' : 'Ready'}</span>
        </div>

        <button
          type="button"
          onClick={onOpenAudit}
          className="whitespace-nowrap rounded-lg border border-[var(--border)] bg-[var(--panel-alt)] px-3 py-1 text-xs font-medium text-[var(--ink)] transition hover:border-indigo-500/40 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
        >
          Audit
        </button>
      </div>
    </header>
  );
};
