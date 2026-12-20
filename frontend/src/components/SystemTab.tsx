import React, { useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { SimulationFlags } from '../types/vaidh';
import { getSystemBenchmarks } from '../api/vaidhClient';
import { Drawer } from './Drawer';

interface SystemTabProps {
  simulation: SimulationFlags;
}

export const SystemTab: React.FC<SystemTabProps> = ({ simulation }) => {
  const sys = useMemo(() => getSystemBenchmarks(), []);
  const before = sys.optimization_benchmark.before_uncached_float32;
  const after = sys.optimization_benchmark.after_cached_query_float16_index;
  const sc = sys.scenario_checks;
  const [diagOpen, setDiagOpen] = useState(false);

  const hasFault = simulation.unreadablePdf || simulation.unavailableModel;

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* Inline Diagnostic Banner when Simulation Active */}
      {hasFault && (
        <div className="rounded-2xl border border-[var(--amber-border)] bg-[var(--amber-soft)] p-4 text-xs text-[var(--amber-body)]">
          <div className="flex items-center gap-2 font-semibold text-[var(--amber-text)]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Simulated Failure Diagnostics Active</span>
          </div>
          <div className="mt-2 space-y-1 font-mono text-[11px]">
            {simulation.unreadablePdf && (
              <div>• Step=pdf_processor.process_pdf_page — {sc.simulated_failures.unreadable_pdf_error}</div>
            )}
            {simulation.unavailableModel && (
              <div>• Step=reranker.load_checkpoint — {sc.simulated_failures.unavailable_model_error}</div>
            )}
          </div>
        </div>
      )}

      {/* Minimal 4-Metric Row */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-5">
          <div className="text-xs text-[var(--muted)]">Mean Latency</div>
          <div className="tabular mt-1.5 font-mono text-2xl font-semibold text-[var(--ink)]">
            {after.mean_latency_ms} ms
          </div>
          <div className="tabular mt-1 text-xs text-[var(--emerald-text)]">
            −{sys.optimization_benchmark.improvements.mean_latency_reduction_pct}% vs uncached
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-5">
          <div className="text-xs text-[var(--muted)]">Dense Index</div>
          <div className="tabular mt-1.5 font-mono text-2xl font-semibold text-[var(--ink)]">
            {after.index_array_mib} MiB
          </div>
          <div className="tabular mt-1 text-xs text-[var(--emerald-text)]">
            −{sys.optimization_benchmark.improvements.index_memory_reduction_pct}% float16
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-5">
          <div className="text-xs text-[var(--muted)]">Passage Recall@5</div>
          <div className="tabular mt-1.5 font-mono text-2xl font-semibold text-[var(--ink)]">
            {after.passage_recall_at_5.toFixed(3)}
          </div>
          <div className="mt-1 text-xs text-[var(--muted)]">Preserved identically</div>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-5">
          <div className="text-xs text-[var(--muted)]">Client Isolation</div>
          <div className="mt-1.5 text-2xl font-semibold text-[var(--ink)]">Enforced</div>
          <div className="mt-1 text-xs text-[var(--muted)]">Zero cross-matter leaks</div>
        </div>
      </div>

      {/* Before/After Table + Client B Isolation Card */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-6">
          <h2 className="mb-4 text-sm font-semibold text-[var(--ink)]">
            Latency &amp; Memory Optimization
          </h2>
          <div className="overflow-x-auto">
            <table className="tabular w-full text-left text-[13px]">
              <thead className="border-b border-[var(--border)] text-xs text-[var(--muted)]">
                <tr>
                  <th className="py-2 pr-3 font-medium">Mode</th>
                  <th className="py-2 px-3 font-medium">Mean ms</th>
                  <th className="py-2 px-3 font-medium">Median ms</th>
                  <th className="py-2 pl-3 font-medium">Index MiB</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] font-mono">
                <tr>
                  <td className="py-3 pr-3 font-sans text-[var(--muted)]">Before (float32)</td>
                  <td className="py-3 px-3">{before.mean_latency_ms}</td>
                  <td className="py-3 px-3">{before.median_latency_ms}</td>
                  <td className="py-3 pl-3">{before.index_array_mib}</td>
                </tr>
                <tr>
                  <td className="py-3 pr-3 font-sans font-medium text-[var(--accent-text)]">
                    After (Cached + float16)
                  </td>
                  <td className="py-3 px-3 font-medium">{after.mean_latency_ms}</td>
                  <td className="py-3 px-3 font-medium">{after.median_latency_ms}</td>
                  <td className="py-3 pl-3 font-medium">{after.index_array_mib}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-[var(--muted)]">
            {sys.optimization_benchmark.scaling_analysis}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--ink)]">Client B Isolation Card</h2>
            <button
              type="button"
              onClick={() => setDiagOpen(true)}
              className="shrink-0 text-xs font-medium text-[var(--accent-text)] hover:underline"
            >
              {hasFault ? 'Active fault diagnostics' : 'Failure diagnostics'}
            </button>
          </div>

          <div className="divide-y divide-[var(--border)] text-[13px]">
            <div className="py-3">
              <div className="font-medium text-[var(--ink)]">
                Matter A petition &amp; replies blocked for Client B
              </div>
              <div className="mt-0.5 break-all font-mono text-[11px] text-[var(--muted)]">
                {sc.scope_b_error_msg}
              </div>
            </div>
            <div className="py-3">
              <div className="font-medium text-[var(--ink)]">
                A-CEDAR-741 &amp; client_a_meeting.txt excluded
              </div>
              <div className="tabular mt-0.5 font-mono text-[11px] text-[var(--muted)]">
                Client B invoice: INR {sc.scope_b_invoice_answer.note_amount.toLocaleString()} (
                {sc.scope_b_invoice_answer.note_date})
              </div>
            </div>
            <div className="py-3">
              <div className="font-medium text-[var(--ink)]">
                Revision v1 → v2 preserves old link notice
              </div>
              <div className="mt-0.5 text-xs text-[var(--muted)]">
                {sc.revision_check.old_v1_notice}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Failure Simulation Drawer */}
      <Drawer
        open={diagOpen}
        onClose={() => setDiagOpen(false)}
        title="Failure Simulation Diagnostics"
        subtitle={hasFault ? 'Simulated fault active' : 'Nominal — all guards standing by'}
      >
        <div className="space-y-5 text-xs">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4">
            <div className="font-semibold text-[var(--ink)]">Unreadable PDF Guard</div>
            <div className="mt-1 text-[var(--muted)]">
              State: {simulation.unreadablePdf ? 'Active' : 'Standby'}
            </div>
            <div className="mt-2 font-mono text-[11px] text-[var(--ink-body)]">
              {sc.simulated_failures.unreadable_pdf_error}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4">
            <div className="font-semibold text-[var(--ink)]">Unavailable Model Guard</div>
            <div className="mt-1 text-[var(--muted)]">
              State: {simulation.unavailableModel ? 'Active' : 'Standby'}
            </div>
            <div className="mt-2 font-mono text-[11px] text-[var(--ink-body)]">
              {sc.simulated_failures.unavailable_model_error}
            </div>
          </div>
        </div>
      </Drawer>
    </div>
  );
};
