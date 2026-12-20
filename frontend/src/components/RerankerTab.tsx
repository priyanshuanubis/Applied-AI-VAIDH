import React, { useMemo, useState } from 'react';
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

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* Clean Recall@5 & MRR@5 Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {(['hybrid', 'pairwise_margin', 'pointwise_bce'] as const).map((cfg) => {
          const stats = pubAvg[cfg];
          const selected = cfg === pref;
          return (
            <div
              key={cfg}
              className={`rounded-2xl border bg-[var(--panel)] p-5 ${
                selected ? 'border-indigo-500/40' : 'border-[var(--border)]'
              }`}
            >
              <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                <span className="capitalize">{cfg.replace('_', ' ')}</span>
                {selected && <span className="font-medium text-indigo-400">Selected</span>}
              </div>
              <div className="tabular mt-2 flex items-baseline gap-6 font-mono">
                <div>
                  <span className="text-2xl font-semibold text-[var(--ink)]">
                    {stats.doc_mrr_at_5.toFixed(4)}
                  </span>
                  <span className="ml-1.5 font-sans text-xs text-[var(--muted)]">Doc MRR@5</span>
                </div>
                <div>
                  <span className="text-base text-[var(--ink-body)]">
                    {stats.passage_recall_at_5.toFixed(2)}
                  </span>
                  <span className="ml-1 font-sans text-xs text-[var(--muted)]">P-R@5</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Side-by-Side Hybrid vs Reranked Columns */}
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <select
              aria-label="Query selector"
              value={selectedQid}
              onChange={(e) => setSelectedQid(e.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 py-1.5 font-mono text-xs text-[var(--ink)] focus:outline-none"
            >
              {data.public_eval_10_queries.per_query.map((q) => (
                <option key={q.query_id} value={q.query_id} className="bg-[var(--panel)]">
                  {q.query_id}
                </option>
              ))}
            </select>
            <span className="truncate font-serif text-[15px] text-[var(--ink-body)]">
              {sideBySide.question}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="shrink-0 text-xs font-medium text-indigo-400 hover:underline"
          >
            Checkpoints, Ablation &amp; Logs
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-5">
            <div className="mb-4 text-xs font-medium uppercase tracking-wider text-[var(--muted)]">
              Baseline Hybrid (RRF)
            </div>
            <div className="divide-y divide-[var(--border)]">
              {sideBySide.hybridTop5.map((h) => (
                <div key={`h-${h.chunk_id}`} className="py-3.5">
                  <div className="tabular flex justify-between font-mono text-xs">
                    <span className="text-[var(--ink)]">
                      {h.rank}. {h.document_id}
                    </span>
                    <span className="text-[var(--muted)]">{h.score.toFixed(4)}</span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 font-serif text-[14px] leading-relaxed text-[var(--muted)]">
                    {h.text}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-indigo-500/30 bg-[var(--panel)] p-5">
            <div className="mb-4 text-xs font-medium uppercase tracking-wider text-indigo-400">
              Reranked ({pref})
            </div>
            <div className="divide-y divide-[var(--border)]">
              {sideBySide.rerankedTop5.map((r) => (
                <div key={`r-${r.chunk_id}`} className="py-3.5">
                  <div className="tabular flex justify-between font-mono text-xs">
                    <span className="text-[var(--ink)]">
                      {r.rank}. {r.document_id}
                    </span>
                    <span className="text-indigo-400">{r.score.toFixed(4)}</span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 font-serif text-[14px] leading-relaxed text-[var(--ink-body)]">
                    {r.text}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Checkpoints, Ablation & Logs"
        subtitle={`${data.dataset_summary.total_pairs} train-only pairs · Zero leakage`}
      >
        <div className="space-y-6 text-xs">
          <p className="leading-relaxed text-[var(--ink-body)]">{data.ablation_description}</p>

          <div className="grid grid-cols-2 gap-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4">
            <div>
              <div className="mb-2 font-semibold text-[var(--ink)]">Pairwise Margin</div>
              <div className="tabular space-y-1 font-mono text-[11px] text-[var(--muted)]">
                {data.validation_selection.pairwise_margin_logs.map((l) => (
                  <div key={l.epoch} className="flex justify-between">
                    <span>Ep {l.epoch}</span>
                    <span>
                      loss {l.avg_loss.toFixed(3)} · val {l.val_mrr_at_5.toFixed(3)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-2 font-semibold text-indigo-400">Pointwise BCE</div>
              <div className="tabular space-y-1 font-mono text-[11px] text-[var(--muted)]">
                {data.validation_selection.pointwise_bce_logs.map((l) => (
                  <div key={l.epoch} className="flex justify-between">
                    <span>Ep {l.epoch}</span>
                    <span>
                      loss {l.avg_loss.toFixed(3)} · val {l.val_mrr_at_5.toFixed(3)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div>
            <div className="mb-3 flex items-center justify-between">
              <span className="font-semibold text-[var(--ink)]">
                Checked Pairs ({filteredPairs.length})
              </span>
              <div className="flex gap-2">
                {(['all', 'train', 'val'] as const).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setSplitFilter(sp)}
                    className={`px-2 py-0.5 ${
                      splitFilter === sp ? 'font-semibold text-indigo-400' : 'text-[var(--muted)]'
                    }`}
                  >
                    {sp}
                  </button>
                ))}
              </div>
            </div>
            <div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
              {filteredPairs.slice(0, 40).map((p) => (
                <div key={p.pair_id} className="flex items-center justify-between py-2 font-mono text-[11px]">
                  <span className="text-[var(--ink-body)]">
                    {p.pair_id} · {p.document_id}
                  </span>
                  <span className="text-[var(--muted)]">
                    {p.split} · {p.label === 1 ? 'pos' : p.hard_negative ? 'hard-neg' : 'neg'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Drawer>
    </div>
  );
};
