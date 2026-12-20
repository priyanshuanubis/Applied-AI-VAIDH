import React, { useMemo, useState } from 'react';
import { Sliders, CheckCircle2, ArrowRight } from 'lucide-react';
import { getRerankerData } from '../api/vaidhClient';
import { Drawer } from './Drawer';

export const RerankerTab: React.FC = () => {
  const data = useMemo(() => getRerankerData(), []);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [splitFilter, setSplitFilter] = useState<'all' | 'train' | 'val'>('all');

  const pubAvg = data.public_eval_10_queries.averages_10_queries;
  const pref = data.public_eval_10_queries.preferred_config_from_validation;

  const filteredPairs = useMemo(
    () =>
      data.checked_pairs.filter(
        (p) => splitFilter === 'all' || p.split === splitFilter
      ),
    [data.checked_pairs, splitFilter]
  );

  const metricBar = (value: number) => (
    <div className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-100">
      <div
        className="h-full rounded-full bg-[#2563EB]"
        style={{ width: `${Math.min(100, Math.round(value * 100))}%` }}
      />
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Compact Recall@5 & MRR@5 Metric Bar */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
            Selected Checkpoint
          </div>
          <div className="mt-1 flex items-center gap-2 text-base font-semibold text-[#0F172A]">
            <span>{pref}</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1 text-xs text-[#64748B]">
            Val MRR@5: {data.validation_selection.best_pointwise_val_mrr_at_5} (epoch{' '}
            {data.validation_selection.chosen_epochs})
          </div>
        </div>

        {(['hybrid', 'pairwise_margin', 'pointwise_bce'] as const).map((cfg) => {
          const stats = pubAvg[cfg];
          return (
            <div key={cfg} className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-4">
              <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
                <span>{cfg.replace('_', ' ')}</span>
                {cfg === pref && (
                  <span className="rounded bg-[#EFF6FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#2563EB]">
                    Selected
                  </span>
                )}
              </div>
              <div className="mt-1.5 flex items-baseline gap-3">
                <span className="text-lg font-semibold text-[#0F172A]">
                  {stats.doc_mrr_at_5.toFixed(4)}
                </span>
                <span className="text-xs text-[#64748B]">Doc MRR@5</span>
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-[#475569]">
                <span>Doc R@5: {stats.doc_recall_at_5.toFixed(2)}</span>
                {metricBar(stats.doc_mrr_at_5)}
              </div>
            </div>
          );
        })}
      </div>

      {/* Hybrid vs Reranked Comparison Card */}
      <div className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Hybrid vs Reranked Comparison (Q01–Q10)
            </h2>
            <p className="text-xs text-[#64748B]">
              Scored on identical Hybrid top-20 candidate pools · Checked on {data.dataset_summary.total_pairs} leakage-free train pairs
            </p>
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0F172A] transition hover:bg-slate-100"
          >
            <Sliders className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>Ablation, Training Logs &amp; Pairs</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
              <tr>
                <th className="px-5 py-2.5 font-medium">Query</th>
                <th className="px-4 py-2.5 font-medium">Hybrid Top-1 Doc</th>
                <th className="px-4 py-2.5 font-medium">Pointwise Top-1 Doc</th>
                <th className="px-4 py-2.5 font-medium">Hybrid Doc MRR@5</th>
                <th className="px-4 py-2.5 font-medium">Pointwise Doc MRR@5</th>
                <th className="px-5 py-2.5 font-medium">Passage MRR@5 (H → P)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {data.public_eval_10_queries.per_query.map((q) => (
                <tr key={q.query_id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3 font-semibold text-[#0F172A]">{q.query_id}</td>
                  <td className="px-4 py-3 font-mono text-[11px] text-[#475569]">{q.hybrid_top1 || '—'}</td>
                  <td className="px-4 py-3 font-mono text-[11px] text-[#0F172A]">{q.reranked_top1 || '—'}</td>
                  <td className="px-4 py-3 font-mono">{q.hybrid.doc_mrr_at_k.toFixed(3)}</td>
                  <td className="px-4 py-3 font-mono font-medium text-[#2563EB]">
                    {q.pointwise_bce.doc_mrr_at_k.toFixed(3)}
                  </td>
                  <td className="px-5 py-3 font-mono text-[#475569]">
                    <span className="inline-flex items-center gap-1.5">
                      {q.hybrid.passage_mrr_at_k.toFixed(3)}
                      <ArrowRight className="h-3 w-3 text-[#94A3B8]" />
                      {q.pointwise_bce.passage_mrr_at_k.toFixed(3)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Drawer for Ablation Config, Training Logs & Checked Pairs */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Ablation Config, Training Logs & Checked Pairs"
        subtitle="Strict train-only split · Zero public evaluation leakage"
      >
        <div className="space-y-6 text-xs">
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 leading-relaxed text-[#334155]">
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Controlled Ablation Change
            </div>
            {data.ablation_description}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-[#E2E8F0] p-3.5">
              <div className="mb-2 font-semibold text-[#0F172A]">Pairwise Margin Logs</div>
              <div className="space-y-1 font-mono text-[11px] text-[#475569]">
                {data.validation_selection.pairwise_margin_logs.map((l) => (
                  <div key={l.epoch} className="flex justify-between">
                    <span>Epoch {l.epoch}</span>
                    <span>loss {l.avg_loss.toFixed(3)} · val MRR {l.val_mrr_at_5.toFixed(3)}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] p-3.5">
              <div className="mb-2 font-semibold text-[#0F172A]">Pointwise BCE Logs</div>
              <div className="space-y-1 font-mono text-[11px] text-[#475569]">
                {data.validation_selection.pointwise_bce_logs.map((l) => (
                  <div key={l.epoch} className="flex justify-between">
                    <span>Epoch {l.epoch}</span>
                    <span>loss {l.avg_loss.toFixed(3)} · val MRR {l.val_mrr_at_5.toFixed(3)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold uppercase tracking-wider text-[#64748B]">
                Checked Pairs ({filteredPairs.length})
              </span>
              <div className="flex gap-1">
                {(['all', 'train', 'val'] as const).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setSplitFilter(sp)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                      splitFilter === sp
                        ? 'bg-[#2563EB] text-white'
                        : 'border border-[#E2E8F0] bg-[#FFFFFF] text-[#475569]'
                    }`}
                  >
                    {sp}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-72 overflow-y-auto rounded-lg border border-[#E2E8F0]">
              <table className="w-full text-left">
                <thead className="sticky top-0 bg-[#F8FAFC] text-[#64748B]">
                  <tr>
                    <th className="px-3 py-2">ID</th>
                    <th className="px-3 py-2">Split</th>
                    <th className="px-3 py-2">Label</th>
                    <th className="px-3 py-2">Document</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filteredPairs.map((p) => (
                    <tr key={p.pair_id}>
                      <td className="px-3 py-2 font-mono text-[11px]">{p.pair_id}</td>
                      <td className="px-3 py-2">{p.split}</td>
                      <td className="px-3 py-2">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            p.label === 1
                              ? 'bg-emerald-50 text-emerald-700'
                              : p.hard_negative
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-slate-100 text-[#475569]'
                          }`}
                        >
                          {p.label === 1 ? 'POS' : p.hard_negative ? 'HARD NEG' : 'NEG'}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px] text-[#475569]">{p.document_id}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </Drawer>
    </div>
  );
};
