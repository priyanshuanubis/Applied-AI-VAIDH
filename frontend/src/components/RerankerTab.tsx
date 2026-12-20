import React, { useMemo, useState } from 'react';
import { Sliders, CheckCircle2 } from 'lucide-react';
import { getRerankerData, getRerankerSideBySide } from '../api/vaidhClient';
import { Drawer } from './Drawer';

export const RerankerTab: React.FC = () => {
  const data = useMemo(() => getRerankerData(), []);
  const [selectedQid, setSelectedQid] = useState('Q01');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [splitFilter, setSplitFilter] = useState<'all' | 'train' | 'val'>('all');

  const sideBySide = useMemo(() => getRerankerSideBySide(selectedQid), [selectedQid]);
  const pubAvg = data.public_eval_10_queries.averages_10_queries;
  const pref = data.public_eval_10_queries.preferred_config_from_validation;

  const filteredPairs = useMemo(
    () => data.checked_pairs.filter((p) => splitFilter === 'all' || p.split === splitFilter),
    [data.checked_pairs, splitFilter]
  );

  const metricBar = (value: number) => (
    <div className="h-1.5 w-24 overflow-hidden rounded-full bg-[#F6F8FB] ring-1 ring-[#E6EAF0]">
      <div
        className="h-full rounded-full bg-[#1E40AF]"
        style={{ width: `${Math.min(100, Math.round(value * 100))}%` }}
      />
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Recall@5 & MRR@5 Comparison Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E6EAF0] bg-[#FFFFFF] p-4 shadow-pane">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Frozen Selection
          </div>
          <div className="mt-1 flex items-center gap-2 text-base font-semibold text-[#0F172A]">
            <span>{pref}</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="num-tabular mt-1 font-mono text-[11px] text-[#64748B]">
            Val MRR@5: {data.validation_selection.best_pointwise_val_mrr_at_5} (epoch{' '}
            {data.validation_selection.chosen_epochs})
          </div>
        </div>

        {(['hybrid', 'pairwise_margin', 'pointwise_bce'] as const).map((cfg) => {
          const stats = pubAvg[cfg];
          return (
            <div key={cfg} className="rounded-2xl border border-[#E6EAF0] bg-[#FFFFFF] p-4 shadow-pane">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <span>{cfg.replace('_', ' ')}</span>
                {cfg === pref && (
                  <span className="rounded-full bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-semibold text-[#1E40AF]">
                    Selected
                  </span>
                )}
              </div>
              <div className="num-tabular mt-1.5 flex items-baseline gap-2.5">
                <span className="font-mono text-lg font-semibold text-[#0F172A]">
                  {stats.doc_mrr_at_5.toFixed(4)}
                </span>
                <span className="text-xs text-[#64748B]">Doc MRR@5</span>
              </div>
              <div className="num-tabular mt-2 flex items-center justify-between text-[11px] text-[#475569]">
                <span className="font-mono">P-R@5: {stats.passage_recall_at_5.toFixed(2)}</span>
                {metricBar(stats.doc_mrr_at_5)}
              </div>
            </div>
          );
        })}
      </div>

      {/* Side-by-Side Hybrid vs Reranked Passage List */}
      <div className="rounded-2xl border border-[#E6EAF0] bg-[#FFFFFF] shadow-pane">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6EAF0] px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Hybrid vs Reranked Passages
              </h2>
              <p className="text-xs text-[#64748B]">
                Identical Hybrid top-20 pools scored on {data.dataset_summary.total_pairs} train pairs
              </p>
            </div>
            <select
              value={selectedQid}
              onChange={(e) => setSelectedQid(e.target.value)}
              className="rounded-xl border border-[#E6EAF0] bg-[#F6F8FB] px-3 py-1.5 text-xs font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
            >
              {data.public_eval_10_queries.per_query.map((q) => (
                <option key={q.query_id} value={q.query_id}>
                  {q.query_id}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6EAF0] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-medium text-[#0F172A] transition hover:bg-[#F6F8FB]"
          >
            <Sliders className="h-3.5 w-3.5 text-[#1E40AF]" />
            <span>Checkpoints, Pairs &amp; Logs</span>
          </button>
        </div>

        <div className="border-b border-[#E6EAF0] bg-[#F6F8FB]/70 px-5 py-2.5 text-xs font-medium text-[#475569]">
          <span className="mr-2 font-mono font-semibold text-[#0F172A]">{sideBySide.queryId}:</span>
          {sideBySide.question}
        </div>

        <div className="grid grid-cols-1 divide-y divide-[#E6EAF0] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
          {/* Hybrid Top-5 */}
          <div className="p-5">
            <div className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Baseline Hybrid (RRF Top-5)
            </div>
            <div className="space-y-2.5">
              {sideBySide.hybridTop5.map((h) => (
                <div
                  key={`h-${h.chunk_id}`}
                  className="rounded-xl border border-[#E6EAF0] bg-[#F6F8FB]/60 p-3.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="num-tabular font-mono font-semibold text-[#0F172A]">
                      #{h.rank} · {h.document_id}
                    </span>
                    <span className="num-tabular font-mono text-[11px] text-[#64748B]">
                      {h.score.toFixed(4)}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[12px] leading-relaxed text-[#475569]">
                    {h.text}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Reranked Top-5 */}
          <div className="p-5">
            <div className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-[#1E40AF]">
              Reranked ({pref} Top-5)
            </div>
            <div className="space-y-2.5">
              {sideBySide.rerankedTop5.map((r) => (
                <div
                  key={`r-${r.chunk_id}`}
                  className="rounded-xl border border-[#E6EAF0] bg-[#FFFFFF] p-3.5 text-xs shadow-pane"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="num-tabular font-mono font-semibold text-[#0F172A]">
                      #{r.rank} · {r.document_id}
                    </span>
                    <span className="num-tabular rounded bg-[#EFF6FF] px-1.5 py-0.5 font-mono text-[11px] text-[#1E40AF]">
                      {r.score.toFixed(4)}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[12px] leading-relaxed text-[#475569]">
                    {r.text}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Drawer: Checkpoints, Checked Pairs & Training Logs */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Frozen Checkpoints, Pairs & Training Logs"
        subtitle="Controlled single-change ablation · Zero public leakage"
      >
        <div className="space-y-6 text-xs">
          <div className="rounded-xl border border-[#E6EAF0] bg-[#F6F8FB] p-4 leading-relaxed text-[#475569]">
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Ablation Design
            </div>
            {data.ablation_description}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-[#E6EAF0] p-3.5">
              <div className="mb-2 font-semibold text-[#0F172A]">Pairwise Margin</div>
              <div className="num-tabular space-y-1 font-mono text-[11px] text-[#475569]">
                {data.validation_selection.pairwise_margin_logs.map((l) => (
                  <div key={l.epoch} className="flex justify-between">
                    <span>Ep {l.epoch}</span>
                    <span>loss {l.avg_loss.toFixed(3)} · val {l.val_mrr_at_5.toFixed(3)}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-xl border border-[#E6EAF0] p-3.5">
              <div className="mb-2 font-semibold text-[#1E40AF]">Pointwise BCE (Selected)</div>
              <div className="num-tabular space-y-1 font-mono text-[11px] text-[#475569]">
                {data.validation_selection.pointwise_bce_logs.map((l) => (
                  <div key={l.epoch} className="flex justify-between">
                    <span>Ep {l.epoch}</span>
                    <span>loss {l.avg_loss.toFixed(3)} · val {l.val_mrr_at_5.toFixed(3)}</span>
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
                        ? 'bg-[#1E40AF] text-white'
                        : 'border border-[#E6EAF0] bg-[#FFFFFF] text-[#475569]'
                    }`}
                  >
                    {sp}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-72 overflow-y-auto rounded-xl border border-[#E6EAF0]">
              <table className="w-full text-left">
                <thead className="sticky top-0 bg-[#F6F8FB] text-[#64748B]">
                  <tr>
                    <th className="px-3 py-2">ID</th>
                    <th className="px-3 py-2">Split</th>
                    <th className="px-3 py-2">Label</th>
                    <th className="px-3 py-2">Document</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6EAF0]">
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
                      <td className="px-3 py-2 font-mono text-[11px] text-[#475569]">
                        {p.document_id}
                      </td>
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
