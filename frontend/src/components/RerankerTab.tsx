import React, { useMemo, useState } from 'react';
import { CheckCircle2, Sliders } from 'lucide-react';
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
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Visual Metric Cards with Progress Bars */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {(['hybrid', 'pairwise_margin', 'pointwise_bce'] as const).map((cfg) => {
          const stats = pubAvg[cfg];
          const selected = cfg === pref;
          return (
            <div
              key={cfg}
              className={`rounded-2xl border bg-[var(--surface)] p-5 shadow-card ${
                selected ? 'border-[var(--brand)] ring-1 ring-[var(--brand-border)]' : 'border-[var(--border)]'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-medium text-[var(--muted)]">
                <span className="capitalize">{cfg.replace('_', ' ')}</span>
                {selected && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--brand-text)]">
                    <CheckCircle2 className="h-3 w-3" />
                    Selected
                  </span>
                )}
              </div>

              <div className="tabular mt-2 flex items-baseline gap-4">
                <span className="font-display text-2xl font-bold text-[var(--ink)]">
                  {stats.doc_mrr_at_5.toFixed(4)}
                </span>
                <span className="text-xs text-[var(--muted)]">Doc MRR@5</span>
              </div>

              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                <div
                  className={`h-full rounded-full ${selected ? 'bg-[var(--brand)]' : 'bg-slate-400'}`}
                  style={{ width: `${Math.round(stats.doc_mrr_at_5 * 100)}%` }}
                />
              </div>

              <div className="tabular mt-2 flex justify-between text-[11px] text-[var(--muted)]">
                <span>Doc R@5: {stats.doc_recall_at_5.toFixed(2)}</span>
                <span>Passage R@5: {stats.passage_recall_at_5.toFixed(2)}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Query Pills + Side-by-Side Comparison */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {data.public_eval_10_queries.per_query.map((q) => (
              <button
                key={q.query_id}
                type="button"
                onClick={() => setSelectedQid(q.query_id)}
                className={`rounded-lg px-2.5 py-1 font-mono text-xs font-medium transition ${
                  selectedQid === q.query_id
                    ? 'bg-[var(--brand)] text-white'
                    : 'bg-[var(--surface-muted)] text-[var(--ink-2)] hover:text-[var(--ink)]'
                }`}
              >
                {q.query_id}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--brand-text)] hover:bg-[var(--brand-soft)]"
          >
            <Sliders className="h-3.5 w-3.5" />
            <span>Ablation, Logs &amp; 70 Pairs</span>
          </button>
        </div>

        <div className="py-3 font-legal text-[15px] font-medium text-[var(--ink)]">
          {sideBySide.question}
        </div>

        <div className="mt-2 grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Hybrid Column */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4">
            <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
              Baseline Hybrid (RRF)
            </div>
            <div className="space-y-2.5">
              {sideBySide.hybridTop5.map((h) => (
                <div
                  key={`h-${h.chunk_id}`}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--ink)]">
                      #{h.rank} · {h.title || h.document_id}
                    </span>
                    <span className="tabular shrink-0 rounded bg-[var(--surface-muted)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--muted)]">
                      {h.score.toFixed(4)}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 font-legal text-[13.5px] leading-relaxed text-[var(--ink-2)]">
                    {h.text}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Reranked Column */}
          <div className="rounded-xl border border-[var(--brand-border)] bg-[var(--brand-soft)]/50 p-4">
            <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--brand-text)]">
              Reranked ({pref})
            </div>
            <div className="space-y-2.5">
              {sideBySide.rerankedTop5.map((r) => (
                <div
                  key={`r-${r.chunk_id}`}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--ink)]">
                      #{r.rank} · {r.title || r.document_id}
                    </span>
                    <span className="tabular shrink-0 rounded bg-[var(--brand-soft)] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[var(--brand-text)]">
                      {r.score.toFixed(4)}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 font-legal text-[13.5px] leading-relaxed text-[var(--ink-2)]">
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
        title="Ablation, Validation Logs & 70 Checked Pairs"
        subtitle="Train-only splits across disjoint case families · Zero public leakage"
      >
        <div className="space-y-6 text-xs">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 text-[var(--ink-2)]">
            {data.ablation_description}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-[var(--border)] p-3.5">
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
            <div className="rounded-xl border border-[var(--brand-border)] bg-[var(--brand-soft)]/50 p-3.5">
              <div className="mb-2 font-semibold text-[var(--brand-text)]">Pointwise BCE</div>
              <div className="tabular space-y-1 font-mono text-[11px] text-[var(--ink-2)]">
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
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold text-[var(--ink)]">
                Checked Pairs ({filteredPairs.length})
              </span>
              <div className="flex gap-1">
                {(['all', 'train', 'val'] as const).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setSplitFilter(sp)}
                    className={`rounded-lg px-2.5 py-1 font-medium ${
                      splitFilter === sp
                        ? 'bg-[var(--brand)] text-white'
                        : 'bg-[var(--surface-muted)] text-[var(--ink-2)]'
                    }`}
                  >
                    {sp}
                  </button>
                ))}
              </div>
            </div>
            <div className="max-h-72 divide-y divide-[var(--border)] overflow-y-auto rounded-xl border border-[var(--border)] px-3">
              {filteredPairs.map((p) => (
                <div key={p.pair_id} className="py-2">
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="font-semibold text-[var(--ink)]">
                      {p.pair_id} · {p.question_id} · {p.document_id}
                    </span>
                    <span className="text-[var(--muted)]">
                      {p.split} · {p.label === 1 ? 'POS' : p.hard_negative ? 'HARD NEG' : 'NEG'}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--muted)]">{p.reason}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Drawer>
    </div>
  );
};
