import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Cpu, ShieldCheck } from 'lucide-react';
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
    <div className="mx-auto max-w-6xl space-y-6">
      {hasFault && (
        <div className="rounded-2xl border border-[var(--amber-border)] bg-[var(--amber-soft)] p-4 text-xs text-[var(--amber-text)]">
          <div className="flex items-center gap-2 font-semibold">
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

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-card">
          <div className="text-xs font-medium text-[var(--muted)]">Mean Latency</div>
          <div className="tabular mt-1.5 font-display text-2xl font-bold text-[var(--ink)]">
            {after.mean_latency_ms} ms
          </div>
          <div className="tabular mt-1 text-xs font-medium text-[var(--emerald-text)]">
            −{sys.optimization_benchmark.improvements.mean_latency_reduction_pct}% vs uncached
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-card">
          <div className="text-xs font-medium text-[var(--muted)]">Dense Index</div>
          <div className="tabular mt-1.5 font-display text-2xl font-bold text-[var(--ink)]">
            {after.index_array_mib} MiB
          </div>
          <div className="tabular mt-1 text-xs font-medium text-[var(--emerald-text)]">
            −{sys.optimization_benchmark.improvements.index_memory_reduction_pct}% float16
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-card">
          <div className="text-xs font-medium text-[var(--muted)]">Passage Recall@5</div>
          <div className="tabular mt-1.5 font-display text-2xl font-bold text-[var(--ink)]">
            {after.passage_recall_at_5.toFixed(3)}
          </div>
          <div className="mt-1 text-xs text-[var(--muted)]">Quality preserved</div>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-card">
          <div className="text-xs font-medium text-[var(--muted)]">Client Isolation</div>
          <div className="mt-1.5 flex items-center gap-2 font-display text-2xl font-bold text-[var(--ink)]">
            <span>Enforced</span>
            <ShieldCheck className="h-5 w-5 text-[var(--emerald-text)]" />
          </div>
          <div className="mt-1 text-xs text-[var(--muted)]">Zero cross-matter leaks</div>
        </div>
      </div>

      {/* Benchmark + Isolation Cards */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-card">
          <div className="mb-4 flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
            <Cpu className="h-4 w-4 text-[var(--brand-text)]" />
            <span>Latency &amp; Memory Benchmark</span>
          </div>
          <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
            <table className="tabular w-full text-left text-xs">
              <thead className="bg-[var(--bg)] text-[var(--muted)]">
                <tr>
                  <th className="px-3 py-2.5 font-medium">Mode</th>
                  <th className="px-3 py-2.5 font-medium">Mean ms</th>
                  <th className="px-3 py-2.5 font-medium">Median ms</th>
                  <th className="px-3 py-2.5 font-medium">Index MiB</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] font-mono">
                <tr>
                  <td className="px-3 py-3 font-sans text-[var(--muted)]">Before (float32)</td>
                  <td className="px-3 py-3">{before.mean_latency_ms}</td>
                  <td className="px-3 py-3">{before.median_latency_ms}</td>
                  <td className="px-3 py-3">{before.index_array_mib}</td>
                </tr>
                <tr className="bg-[var(--brand-soft)]/50">
                  <td className="px-3 py-3 font-sans font-semibold text-[var(--brand-text)]">
                    After (Cached + float16)
                  </td>
                  <td className="px-3 py-3 font-semibold">{after.mean_latency_ms}</td>
                  <td className="px-3 py-3 font-semibold">{after.median_latency_ms}</td>
                  <td className="px-3 py-3 font-semibold">{after.index_array_mib}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-[var(--muted)]">
            {sys.optimization_benchmark.scaling_analysis}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-card">
          <div className="mb-4 flex items-center justify-between">
            <span className="text-sm font-bold text-[var(--ink)]">Client B Isolation Checks</span>
            <button
              type="button"
              onClick={() => setDiagOpen(true)}
              className="text-xs font-semibold text-[var(--brand-text)] hover:underline"
            >
              Failure diagnostics →
            </button>
          </div>

          <div className="space-y-3 text-xs">
            {[
              {
                title: 'Matter A petition & replies blocked for Client B',
                detail: sc.scope_b_error_msg,
              },
              {
                title: 'A-CEDAR-741 & client_a_meeting.txt excluded',
                detail: `Client B invoice: INR ${sc.scope_b_invoice_answer.note_amount.toLocaleString()} (${sc.scope_b_invoice_answer.note_date})`,
              },
              {
                title: 'Revision v1 → v2 updates reply while preserving v1 link notice',
                detail: sc.revision_check.old_v1_notice,
              },
            ].map((item, idx) => (
              <div
                key={idx}
                className="flex items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--emerald-text)]" />
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--ink)]">{item.title}</div>
                  <div className="mt-0.5 break-all text-[11px] text-[var(--muted)]">
                    {item.detail}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Diagnostics Drawer */}
      <Drawer
        open={diagOpen}
        onClose={() => setDiagOpen(false)}
        title="Failure Simulation Diagnostics"
        subtitle={hasFault ? 'Simulated fault active' : 'Nominal — all guards standing by'}
      >
        <div className="space-y-4 text-xs">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4">
            <div className="font-semibold text-[var(--ink)]">Unreadable PDF Guard</div>
            <div className="mt-1 text-[var(--muted)]">
              State: {simulation.unreadablePdf ? 'Active' : 'Standby'}
            </div>
            <div className="mt-2 font-mono text-[11px] text-[var(--ink-2)]">
              {sc.simulated_failures.unreadable_pdf_error}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4">
            <div className="font-semibold text-[var(--ink)]">Unavailable Model Guard</div>
            <div className="mt-1 text-[var(--muted)]">
              State: {simulation.unavailableModel ? 'Active' : 'Standby'}
            </div>
            <div className="mt-2 font-mono text-[11px] text-[var(--ink-2)]">
              {sc.simulated_failures.unavailable_model_error}
            </div>
          </div>
        </div>
      </Drawer>
    </div>
  );
};
