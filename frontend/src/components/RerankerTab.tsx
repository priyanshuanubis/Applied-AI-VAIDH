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
    <div className="space-y-8">
      {/* Minimal Metric Row */}
      <div className="grid grid-cols-1 divide-y divide-[#ECEEF2] border-b border-[#ECEEF2] pb-6 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {(['hybrid', 'pairwise_margin', 'pointwise_bce'] as const).map((cfg, i) => {
          const stats = pubAvg[cfg];
          const selected = cfg === pref;
          return (
            <div key={cfg} className={`${i > 0 ? 'sm:pl-8' : ''} ${i < 2 ? 'sm:pr-8' : ''} py-2 sm:py-0`}>
              <div className="flex items-center gap-2 text-xs text-[#6B7280]">
                <span className="capitalize">{cfg.replace('_', ' ')}</span>
                {selected && <span className="font-medium text-[#1D4ED8]">· Selected</span>}
              </div>
              <div className="tabular mt-2 flex items-baseline gap-6">
                <div>
                  <span className="text-2xl font-semibold text-[#111827]">
                    {stats.doc_mrr_at_5.toFixed(4)}
                  </span>
                  <span className="ml-1.5 text-xs text-[#6B7280]">Doc MRR@5</span>
                </div>
                <div>
                  <span className="text-lg font-medium text-[#4B5563]">
                    {stats.passage_recall_at_5.toFixed(2)}
                  </span>
                  <span className="ml-1 text-xs text-[#6B7280]">P-R@5</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Side-by-Side Hybrid vs Reranked */}
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <select
              aria-label="Query selector"
              value={selectedQid}
              onChange={(e) => setSelectedQid(e.target.value)}
              className="rounded-lg border border-[#ECEEF2] bg-[#FFFFFF] px-3 py-1.5 text-[13px] font-medium text-[#111827] focus:border-[#1D4ED8] focus:outline-none"
            >
              {data.public_eval_10_queries.per_query.map((q) => (
                <option key={q.query_id} value={q.query_id}>
                  {q.query_id}
                </option>
              ))}
            </select>
            <span className="text-sm text-[#4B5563]">{sideBySide.question}</span>
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="text-[13px] font-medium text-[#1D4ED8] hover:underline"
          >
            Checkpoints &amp; Logs
          </button>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <div>
            <div className="mb-3 text-xs font-medium text-[#6B7280]">Hybrid (RRF)</div>
            <div className="divide-y divide-[#ECEEF2] border-t border-[#ECEEF2]">
              {sideBySide.hybridTop5.map((h) => (
                <div key={`h-${h.chunk_id}`} className="py-3.5 text-xs">
                  <div className="tabular flex justify-between text-[#111827]">
                    <span className="font-medium">
                      {h.rank}. {h.document_id}
                    </span>
                    <span className="text-[#6B7280]">{h.score.toFixed(4)}</span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 leading-relaxed text-[#6B7280]">{h.text}</p>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-3 text-xs font-medium text-[#1D4ED8]">
              Reranked ({pref})
            </div>
            <div className="divide-y divide-[#ECEEF2] border-t border-[#ECEEF2]">
              {sideBySide.rerankedTop5.map((r) => (
                <div key={`r-${r.chunk_id}`} className="py-3.5 text-xs">
                  <div className="tabular flex justify-between text-[#111827]">
                    <span className="font-medium">
                      {r.rank}. {r.document_id}
                    </span>
                    <span className="font-medium text-[#1D4ED8]">{r.score.toFixed(4)}</span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 leading-relaxed text-[#6B7280]">{r.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Drawer: Checkpoints, Ablation & Pairs */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Checkpoints, Ablation & Checked Pairs"
        subtitle={`${data.dataset_summary.total_pairs} train-only pairs · Zero public leakage`}
      >
        <div className="space-y-6 text-xs">
          <p className="leading-relaxed text-[#4B5563]">{data.ablation_description}</p>

          <div className="grid grid-cols-2 gap-6 border-y border-[#ECEEF2] py-5">
            <div>
              <div className="mb-2 font-semibold text-[#111827]">Pairwise Margin</div>
              <div className="tabular space-y-1 text-[#6B7280]">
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
              <div className="mb-2 font-semibold text-[#1D4ED8]">Pointwise BCE</div>
              <div className="tabular space-y-1 text-[#6B7280]">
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
              <span className="font-semibold text-[#111827]">
                Checked Pairs ({filteredPairs.length})
              </span>
              <div className="flex gap-2">
                {(['all', 'train', 'val'] as const).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setSplitFilter(sp)}
                    className={`px-2 py-0.5 text-xs ${
                      splitFilter === sp ? 'font-semibold text-[#1D4ED8]' : 'text-[#6B7280]'
                    }`}
                  >
                    {sp}
                  </button>
                ))}
              </div>
            </div>
            <div className="divide-y divide-[#ECEEF2] border-t border-[#ECEEF2]">
              {filteredPairs.slice(0, 40).map((p) => (
                <div key={p.pair_id} className="flex items-center justify-between py-2">
                  <span className="text-[#111827]">
                    {p.pair_id} · {p.document_id}
                  </span>
                  <span className="text-[#6B7280]">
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
