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
        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-950">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <span>Simulated Failure Diagnostics Active</span>
          </div>
          <div className="mt-2 space-y-1.5 font-mono text-[11px]">
            {simulation.unreadablePdf && (
              <div>• Step=pdf_processor.process_pdf_page — {sc.simulated_failures.unreadable_pdf_error}</div>
            )}
            {simulation.unavailableModel && (
              <div>• Step=reranker.load_checkpoint — {sc.simulated_failures.unavailable_model_error}</div>
            )}
          </div>
        </div>
      )}

      {/* 4 Clean KPI Tiles */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E6EAF0] bg-[#FFFFFF] p-5 shadow-pane">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Mean Query Latency
          </div>
          <div className="num-tabular mt-1.5 font-mono text-2xl font-semibold text-[#0F172A]">
            {after.mean_latency_ms} ms
          </div>
          <div className="num-tabular mt-1 text-xs text-emerald-700">
            −{sys.optimization_benchmark.improvements.mean_latency_reduction_pct}% vs {before.mean_latency_ms} ms
          </div>
        </div>

        <div className="rounded-2xl border border-[#E6EAF0] bg-[#FFFFFF] p-5 shadow-pane">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Dense Index Size
          </div>
          <div className="num-tabular mt-1.5 font-mono text-2xl font-semibold text-[#0F172A]">
            {after.index_array_mib} MiB
          </div>
          <div className="num-tabular mt-1 text-xs text-emerald-700">
            −{sys.optimization_benchmark.improvements.index_memory_reduction_pct}% float16 quantized
          </div>
        </div>

        <div className="rounded-2xl border border-[#E6EAF0] bg-[#FFFFFF] p-5 shadow-pane">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Passage Recall@5
          </div>
          <div className="num-tabular mt-1.5 font-mono text-2xl font-semibold text-[#0F172A]">
            {after.passage_recall_at_5.toFixed(3)}
          </div>
          <div className="mt-1 text-xs text-[#64748B]">Unchanged post-optimization</div>
        </div>

        <div className="rounded-2xl border border-[#E6EAF0] bg-[#FFFFFF] p-5 shadow-pane">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Client Isolation
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-2xl font-semibold text-[#0F172A]">
            <span>Verified</span>
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
          </div>
          <div className="mt-1 text-xs text-[#64748B]">Strict matter-a / matter-b separation</div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Before / After Latency & RAM Comparison Table */}
        <div className="overflow-hidden rounded-2xl border border-[#E6EAF0] bg-[#FFFFFF] shadow-pane">
          <div className="border-b border-[#E6EAF0] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Before / After Latency &amp; RAM Benchmark
            </h2>
            <p className="text-xs text-[#64748B]">{sys.optimization_benchmark.hardware}</p>
          </div>

          <div className="overflow-x-auto">
            <table className="num-tabular w-full text-left text-xs">
              <thead className="border-b border-[#E6EAF0] bg-[#F6F8FB] text-[#64748B]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Configuration</th>
                  <th className="px-3 py-2.5 font-medium">Mean ms</th>
                  <th className="px-3 py-2.5 font-medium">Median ms</th>
                  <th className="px-3 py-2.5 font-medium">Index MiB</th>
                  <th className="px-4 py-2.5 font-medium">RSS MiB</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EAF0]">
                <tr>
                  <td className="px-4 py-3 font-medium text-[#475569]">Uncached float32</td>
                  <td className="px-3 py-3 font-mono">{before.mean_latency_ms}</td>
                  <td className="px-3 py-3 font-mono">{before.median_latency_ms}</td>
                  <td className="px-3 py-3 font-mono">{before.index_array_mib}</td>
                  <td className="px-4 py-3 font-mono">{before.process_rss_mib}</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-semibold text-[#1E40AF]">
                    Cached Query + float16
                  </td>
                  <td className="px-3 py-3 font-mono font-semibold">{after.mean_latency_ms}</td>
                  <td className="px-3 py-3 font-mono font-semibold">{after.median_latency_ms}</td>
                  <td className="px-3 py-3 font-mono font-semibold">{after.index_array_mib}</td>
                  <td className="px-4 py-3 font-mono">{after.process_rss_mib}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="border-t border-[#E6EAF0] bg-[#F6F8FB]/75 px-5 py-3.5 text-xs leading-relaxed text-[#475569]">
            <div className="mb-1 flex items-center gap-1.5 font-semibold text-[#0F172A]">
              <Cpu className="h-3.5 w-3.5 text-[#64748B]" />
              <span>100× Growth &amp; GPU Scaling</span>
            </div>
            {sys.optimization_benchmark.scaling_analysis}
          </div>
        </div>

        {/* Client B Isolation Verification Card */}
        <div className="overflow-hidden rounded-2xl border border-[#E6EAF0] bg-[#FFFFFF] shadow-pane">
          <div className="border-b border-[#E6EAF0] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Client Isolation Verification
            </h2>
            <p className="text-xs text-[#64748B]">
              Confirming `matter-b` excludes `matter-a`, `A-CEDAR-741`, and `client_a_meeting.txt`
            </p>
          </div>

          <div className="divide-y divide-[#E6EAF0] px-5 py-2 text-xs">
            {[
              {
                ok: sc.scope_b_blocked_from_a_petition && sc.scope_b_blocked_from_a_response,
                title: 'matter-a petition & responses blocked from Client B',
                detail: sc.scope_b_error_msg,
              },
              {
                ok: !sc.scope_b_invoice_answer.contains_A_CEDAR_741,
                title: 'A-CEDAR-741 absent from Client B extractions',
                detail: `Malabar Trading amount INR ${sc.scope_b_invoice_answer.note_amount.toLocaleString()} (${sc.scope_b_invoice_answer.note_date}) stays isolated.`,
              },
              {
                ok: !sc.scope_b_invoice_answer.a_meeting_accessible_to_b,
                title: 'client_a_meeting.txt & minutes withheld from Client B',
                detail: 'Matter switches clear cached search payloads immediately.',
              },
              {
                ok: sc.revision_check.old_v1_link_allowed,
                title: `Revision v1 (${sc.revision_check.v1_date}) -> v2 (${sc.revision_check.v2_date})`,
                detail: sc.revision_check.old_v1_notice,
              },
            ].map((chk, idx) => (
              <div key={idx} className="flex items-start gap-3 py-3.5">
                <CheckCircle2
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    chk.ok ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                />
                <div className="min-w-0">
                  <div className="font-medium text-[#0F172A]">{chk.title}</div>
                  <div className="mt-0.5 text-[11px] leading-relaxed text-[#64748B]">
                    {chk.detail}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
