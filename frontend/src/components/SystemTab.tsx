import React, { useMemo, useState } from 'react';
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
    <div className="space-y-10">
      {/* 4 Frameless / Hairline KPI Numbers */}
      <div className="grid grid-cols-2 divide-y divide-[#ECEEF2] border-b border-[#ECEEF2] pb-6 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="py-2 sm:py-0 sm:pr-6">
          <div className="text-xs text-[#6B7280]">Mean Latency</div>
          <div className="tabular mt-1.5 text-2xl font-semibold text-[#111827]">
            {after.mean_latency_ms} ms
          </div>
          <div className="tabular mt-1 text-xs text-[#6B7280]">
            −{sys.optimization_benchmark.improvements.mean_latency_reduction_pct}% vs uncached
          </div>
        </div>

        <div className="py-2 sm:px-6 sm:py-0">
          <div className="text-xs text-[#6B7280]">Dense Index</div>
          <div className="tabular mt-1.5 text-2xl font-semibold text-[#111827]">
            {after.index_array_mib} MiB
          </div>
          <div className="tabular mt-1 text-xs text-[#6B7280]">
            −{sys.optimization_benchmark.improvements.index_memory_reduction_pct}% float16
          </div>
        </div>

        <div className="py-2 sm:px-6 sm:py-0">
          <div className="text-xs text-[#6B7280]">Passage Recall@5</div>
          <div className="tabular mt-1.5 text-2xl font-semibold text-[#111827]">
            {after.passage_recall_at_5.toFixed(3)}
          </div>
          <div className="mt-1 text-xs text-[#6B7280]">No quality drop</div>
        </div>

        <div className="py-2 sm:pl-6 sm:py-0">
          <div className="text-xs text-[#6B7280]">Matter Isolation</div>
          <div className="mt-1.5 text-2xl font-semibold text-[#111827]">Verified</div>
          <div className="mt-1 text-xs text-[#6B7280]">Zero cross-matter reads</div>
        </div>
      </div>

      {/* Compact Before/After Table + Matter B Isolation */}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
        <div className="space-y-4">
          <h2 className="text-sm font-semibold text-[#111827]">Latency &amp; Memory Benchmark</h2>
          <table className="tabular w-full border-y border-[#ECEEF2] text-left text-[13px]">
            <thead className="border-b border-[#ECEEF2] text-xs text-[#6B7280]">
              <tr>
                <th className="py-2.5 font-medium">Mode</th>
                <th className="py-2.5 font-medium">Mean ms</th>
                <th className="py-2.5 font-medium">Median ms</th>
                <th className="py-2.5 font-medium">Index MiB</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF2]">
              <tr>
                <td className="py-3 text-[#6B7280]">Before (float32)</td>
                <td className="py-3">{before.mean_latency_ms}</td>
                <td className="py-3">{before.median_latency_ms}</td>
                <td className="py-3">{before.index_array_mib}</td>
              </tr>
              <tr>
                <td className="py-3 font-medium text-[#1D4ED8]">After (Cached + float16)</td>
                <td className="py-3 font-medium">{after.mean_latency_ms}</td>
                <td className="py-3 font-medium">{after.median_latency_ms}</td>
                <td className="py-3 font-medium">{after.index_array_mib}</td>
              </tr>
            </tbody>
          </table>
          <p className="text-xs leading-relaxed text-[#6B7280]">
            {sys.optimization_benchmark.scaling_analysis}
          </p>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#111827]">Matter B Isolation Check</h2>
            <button
              type="button"
              onClick={() => setDiagOpen(true)}
              className="text-xs font-medium text-[#1D4ED8] hover:underline"
            >
              {hasFault ? 'Active fault diagnostics' : 'Failure diagnostics'}
            </button>
          </div>

          <div className="divide-y divide-[#ECEEF2] border-y border-[#ECEEF2] text-[13px]">
            <div className="py-3">
              <div className="font-medium text-[#111827]">
                Client B blocked from `matter-a` petition &amp; replies
              </div>
              <div className="mt-0.5 text-xs text-[#6B7280]">{sc.scope_b_error_msg}</div>
            </div>
            <div className="py-3">
              <div className="font-medium text-[#111827]">
                `A-CEDAR-741` &amp; `client_a_meeting.txt` excluded
              </div>
              <div className="tabular mt-0.5 text-xs text-[#6B7280]">
                Client B invoice: INR {sc.scope_b_invoice_answer.note_amount.toLocaleString()} (
                {sc.scope_b_invoice_answer.note_date})
              </div>
            </div>
            <div className="py-3">
              <div className="font-medium text-[#111827]">
                Revision v1 → v2 updates reply date cleanly
              </div>
              <div className="mt-0.5 text-xs text-[#6B7280]">{sc.revision_check.old_v1_notice}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Failure Simulation Diagnostics Drawer */}
      <Drawer
        open={diagOpen}
        onClose={() => setDiagOpen(false)}
        title="Failure Simulation Diagnostics"
        subtitle={hasFault ? 'Fault simulation active' : 'Nominal — all subsystems healthy'}
      >
        <div className="space-y-5 text-xs">
          <div className="border-b border-[#ECEEF2] pb-4">
            <div className="font-semibold text-[#111827]">Unreadable PDF Guard</div>
            <p className="mt-1 text-[#6B7280]">
              Status: {simulation.unreadablePdf ? 'Simulated active' : 'Standby'}
            </p>
            <p className="mt-2 rounded bg-[#F7F8FA] p-3 text-[#4B5563]">
              {sc.simulated_failures.unreadable_pdf_error}
            </p>
          </div>
          <div>
            <div className="font-semibold text-[#111827]">Unavailable Model Guard</div>
            <p className="mt-1 text-[#6B7280]">
              Status: {simulation.unavailableModel ? 'Simulated active' : 'Standby'}
            </p>
            <p className="mt-2 rounded bg-[#F7F8FA] p-3 text-[#4B5563]">
              {sc.simulated_failures.unavailable_model_error}
            </p>
          </div>
        </div>
      </Drawer>
    </div>
  );
};
