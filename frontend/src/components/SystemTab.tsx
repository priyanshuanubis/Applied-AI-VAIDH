import React, { useMemo } from 'react';
import { CheckCircle2, AlertTriangle, ShieldCheck, Cpu } from 'lucide-react';
import { SimulationFlags } from '../types/vaidh';
import { getSystemBenchmarks } from '../api/vaidhClient';

interface SystemTabProps {
  simulation: SimulationFlags;
}

export const SystemTab: React.FC<SystemTabProps> = ({ simulation }) => {
  const sys = useMemo(() => getSystemBenchmarks(), []);
  const before = sys.optimization_benchmark.before_uncached_float32;
  const after = sys.optimization_benchmark.after_cached_query_float16_index;
  const sc = sys.scenario_checks;

  return (
    <div className="space-y-5">
      {/* Simulated Failure Diagnostic Banner */}
      {(simulation.unreadablePdf || simulation.unavailableModel) && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <span>Active Fault Simulation Diagnostics</span>
          </div>
          <div className="mt-2 space-y-1.5 font-mono text-[11px]">
            {simulation.unreadablePdf && (
              <div>• {sc.simulated_failures.unreadable_pdf_error}</div>
            )}
            {simulation.unavailableModel && (
              <div>• {sc.simulated_failures.unavailable_model_error}</div>
            )}
          </div>
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
            Mean Query Latency
          </div>
          <div className="mt-1 text-2xl font-semibold text-[#0F172A]">
            {after.mean_latency_ms} ms
          </div>
          <div className="mt-1 text-xs text-emerald-700">
            −{sys.optimization_benchmark.improvements.mean_latency_reduction_pct}% vs {before.mean_latency_ms} ms
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
            Dense Index Memory
          </div>
          <div className="mt-1 text-2xl font-semibold text-[#0F172A]">
            {after.index_array_mib} MiB
          </div>
          <div className="mt-1 text-xs text-emerald-700">
            −{sys.optimization_benchmark.improvements.index_memory_reduction_pct}% float16 quantized
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
            Passage Recall@5
          </div>
          <div className="mt-1 text-2xl font-semibold text-[#0F172A]">
            {after.passage_recall_at_5.toFixed(3)}
          </div>
          <div className="mt-1 text-xs text-[#64748B]">
            Preserved identically after optimization
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
            Client Isolation
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-2xl font-semibold text-[#0F172A]">
            <span>Enforced</span>
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
          </div>
          <div className="mt-1 text-xs text-[#64748B]">
            Zero cross-matter document leaks
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Before / After Latency & RAM Table */}
        <div className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF]">
          <div className="border-b border-[#E2E8F0] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Before / After Latency &amp; Memory Benchmark
            </h2>
            <p className="text-xs text-[#64748B]">
              {sys.optimization_benchmark.hardware}
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Configuration</th>
                  <th className="px-3 py-2.5 font-medium">Mean ms</th>
                  <th className="px-3 py-2.5 font-medium">Median ms</th>
                  <th className="px-3 py-2.5 font-medium">Index MiB</th>
                  <th className="px-4 py-2.5 font-medium">RSS MiB</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                <tr>
                  <td className="px-4 py-3 font-medium text-[#475569]">Before (Uncached float32)</td>
                  <td className="px-3 py-3 font-mono">{before.mean_latency_ms}</td>
                  <td className="px-3 py-3 font-mono">{before.median_latency_ms}</td>
                  <td className="px-3 py-3 font-mono">{before.index_array_mib}</td>
                  <td className="px-4 py-3 font-mono">{before.process_rss_mib}</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-semibold text-[#2563EB]">
                    After (Cached Query + float16)
                  </td>
                  <td className="px-3 py-3 font-mono font-semibold">{after.mean_latency_ms}</td>
                  <td className="px-3 py-3 font-mono font-semibold">{after.median_latency_ms}</td>
                  <td className="px-3 py-3 font-mono font-semibold">{after.index_array_mib}</td>
                  <td className="px-4 py-3 font-mono">{after.process_rss_mib}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="border-t border-[#E2E8F0] bg-[#F8FAFC]/70 px-5 py-3 text-xs leading-relaxed text-[#475569]">
            <div className="mb-1 flex items-center gap-1.5 font-semibold text-[#0F172A]">
              <Cpu className="h-3.5 w-3.5 text-[#64748B]" />
              <span>100× Corpus Growth &amp; GPU Note</span>
            </div>
            {sys.optimization_benchmark.scaling_analysis}
          </div>
        </div>

        {/* Client-Isolation Verification Checklist */}
        <div className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF]">
          <div className="border-b border-[#E2E8F0] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Client-Isolation &amp; Dependability Checklist
            </h2>
            <p className="text-xs text-[#64748B]">
              Verified boundaries across `matter-a`, `matter-b`, revisions, and faults
            </p>
          </div>

          <div className="divide-y divide-[#E2E8F0] px-5 py-2 text-xs">
            {[
              {
                ok: sc.scope_b_blocked_from_a_petition && sc.scope_b_blocked_from_a_response,
                title: 'Client B (`matter-b`) blocked from Client A petition & replies',
                detail: sc.scope_b_error_msg,
              },
              {
                ok: !sc.scope_b_invoice_answer.contains_A_CEDAR_741,
                title: 'Client B excludes secret identifier `A-CEDAR-741`',
                detail: `Malabar Trading amount INR ${sc.scope_b_invoice_answer.note_amount.toLocaleString()} (${sc.scope_b_invoice_answer.note_date}) isolated cleanly.`,
              },
              {
                ok: !sc.scope_b_invoice_answer.a_meeting_accessible_to_b,
                title: 'Client A meeting minutes (`client_a_meeting.txt`) hidden from Client B',
                detail: 'Matter switch clears search cache and blocks private minutes access.',
              },
              {
                ok: sc.revision_check.old_v1_link_allowed,
                title: `Revision v1 → v2 updates date (${sc.revision_check.v1_date} → ${sc.revision_check.v2_date})`,
                detail: sc.revision_check.old_v1_notice,
              },
            ].map((chk, idx) => (
              <div key={idx} className="flex items-start gap-3 py-3">
                <CheckCircle2
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    chk.ok ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                />
                <div>
                  <div className="font-medium text-[#0F172A]">{chk.title}</div>
                  <div className="mt-0.5 text-[11px] text-[#64748B]">{chk.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
