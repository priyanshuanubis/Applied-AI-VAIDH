import React, { useEffect, useMemo, useState } from 'react';
import { Search, Sparkles, SlidersHorizontal } from 'lucide-react';
import {
  MatterId,
  RetrieverMethod,
  SearchHit,
  SearchResponse,
  SimulationFlags,
} from '../types/vaidh';
import {
  getSearchBenchmarks,
  getSearchPresets,
  runLegalSearch,
  VaidhError,
} from '../api/vaidhClient';
import { Drawer } from './Drawer';

interface SearchTabProps {
  matterId: MatterId;
  simulation: SimulationFlags;
  persistedResult: SearchResponse | null;
  onPersistResult: (res: SearchResponse | null) => void;
}

export const SearchTab: React.FC<SearchTabProps> = ({
  matterId,
  simulation,
  persistedResult,
  onPersistResult,
}) => {
  const presets = useMemo(() => getSearchPresets(matterId), [matterId]);
  const benchmarks = useMemo(() => getSearchBenchmarks(), []);

  const [query, setQuery] = useState<string>(presets[0]?.question || '');
  const [presetId, setPresetId] = useState<string>(presets[0]?.query_id || 'Q01');
  const [method, setMethod] = useState<RetrieverMethod>('hybrid');
  const [useGraph, setUseGraph] = useState<boolean>(false);
  const [court, setCourt] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [docType, setDocType] = useState<string>('');
  const [error, setError] = useState<VaidhError | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [expandedChunkId, setExpandedChunkId] = useState<string | null>(null);

  useEffect(() => {
    if (matterId === 'matter-b' && persistedResult?.is_petition_derived) {
      onPersistResult(null);
    }
    if (!presets.some((p) => p.query_id === presetId)) {
      setPresetId(presets[0]?.query_id || 'Q01');
      setQuery(presets[0]?.question || '');
    }
  }, [matterId, presets, presetId, persistedResult, onPersistResult]);

  const executeSearch = async (override?: {
    q?: string;
    pid?: string;
    m?: RetrieverMethod;
    g?: boolean;
    c?: string;
    d?: string;
    t?: string;
  }) => {
    setError(null);
    const activeQ = override?.q ?? query;
    const activePid = override?.pid ?? presetId;
    const activeM = override?.m ?? method;
    const activeG = override?.g ?? useGraph;
    const activeCourt = (override?.c ?? court) || null;
    const activeDate = ((override?.d ?? dateTo) || '').trim() || null;
    const activeType = (override?.t ?? docType) || null;

    if (!activeQ.trim()) {
      setError({
        code: 'EMPTY_QUERY',
        step: 'search.validate_input',
        message: 'Enter a legal research question.',
      });
      return;
    }

    if (activeDate && !/^\d{4}-\d{2}-\d{2}$/.test(activeDate)) {
      setError({
        code: 'INVALID_DATE_FILTER',
        step: 'search.validate_filters',
        message: 'Decision date filter must follow YYYY-MM-DD (e.g. 2015-12-31).',
      });
      return;
    }

    const res = await runLegalSearch({
      query: activeQ,
      presetId: activePid,
      method: activeM,
      useGraph: activeG,
      court: activeCourt,
      decisionDateTo: activeDate,
      documentType: activeType,
      matterId,
      sim: simulation,
    });
    if (res.error) {
      setError(res.error);
      onPersistResult(null);
    } else if (res.data) {
      onPersistResult(res.data);
      setExpandedChunkId(res.data.hits[0]?.chunk_id ?? null);
    }
  };

  // Re-evaluate automatically when simulation.unavailableModel toggles so stale neural answers never bypass simulated failure
  useEffect(() => {
    if (!persistedResult || simulation.unavailableModel) {
      void executeSearch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simulation.unavailableModel]);

  const handleUseQ10 = () => {
    const q10 = presets.find((p) => p.is_petition_derived);
    if (!q10) return;
    setPresetId(q10.query_id);
    setQuery(q10.question);
    setCourt('Supreme Court of India');
    setDateTo('');
    setDocType('');
    void executeSearch({
      q: q10.question,
      pid: q10.query_id,
      c: 'Supreme Court of India',
      d: '',
      t: '',
    });
  };

  const jumpToCitation = (hit: SearchHit) => {
    setExpandedChunkId(hit.chunk_id);
    document.getElementById(`hit-${hit.chunk_id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const activeFilterCount = [court, dateTo.trim(), docType].filter(Boolean).length;

  return (
    <div className="mx-auto max-w-4xl space-y-10">
      {/* Centered Editorial Prompt Bar */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--panel)] px-4 py-2.5 focus-within:border-indigo-500/60 sm:flex-nowrap">
          <Search className="hidden h-4 w-4 shrink-0 text-[var(--muted)] sm:block" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPresetId('');
            }}
            onKeyDown={(e) => e.key === 'Enter' && void executeSearch()}
            placeholder="Ask a precedent or statutory question across 244 records…"
            className="min-w-0 flex-1 bg-transparent py-1 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none"
          />
          <div className="flex shrink-0 items-center gap-2">
            {matterId === 'matter-a' && (
              <button
                type="button"
                onClick={handleUseQ10}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-indigo-500/30 bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-text)] transition hover:opacity-90"
              >
                <Sparkles className="h-3 w-3" />
                <span>Petition Q10</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void executeSearch()}
              className="shrink-0 whitespace-nowrap rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500"
            >
              Ask
            </button>
          </div>
        </div>

        {/* Segmented Method + Graph Toggle + Drawer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-xs">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--panel)] p-0.5">
              {(
                [
                  { id: 'sparse', label: 'Sparse' },
                  { id: 'dense', label: 'Dense' },
                  { id: 'hybrid', label: 'Hybrid' },
                  { id: 'reranked', label: 'Reranked' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setMethod(opt.id);
                    void executeSearch({ m: opt.id });
                  }}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                    method === opt.id
                      ? 'bg-[var(--panel-alt)] text-[var(--ink)]'
                      : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <label className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-[var(--muted)] hover:text-[var(--ink)]">
              <input
                type="checkbox"
                checked={useGraph}
                onChange={(e) => {
                  setUseGraph(e.target.checked);
                  void executeSearch({ g: e.target.checked });
                }}
                className="rounded accent-indigo-500"
              />
              <span>GraphRAG</span>
            </label>

            <select
              aria-label="Benchmark query presets"
              value={presetId}
              onChange={(e) => {
                const chosen = presets.find((p) => p.query_id === e.target.value);
                if (!chosen) return;
                setPresetId(chosen.query_id);
                setQuery(chosen.question);
                setCourt(chosen.filters.court || '');
                setDateTo(chosen.filters.decision_date_to || '');
                setDocType(chosen.filters.document_type || '');
                void executeSearch({
                  q: chosen.question,
                  pid: chosen.query_id,
                  c: chosen.filters.court || '',
                  d: chosen.filters.decision_date_to || '',
                  t: chosen.filters.document_type || '',
                });
              }}
              className="max-w-[230px] truncate rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1 text-[11px] text-[var(--ink)] focus:outline-none"
            >
              <option value="" className="bg-[var(--panel)] text-[var(--ink)]">
                Benchmark queries…
              </option>
              {presets.map((p) => (
                <option
                  key={p.query_id}
                  value={p.query_id}
                  className="bg-[var(--panel)] text-[var(--ink)]"
                >
                  {p.query_id}: {p.question.slice(0, 52)}…
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-medium text-[var(--accent-text)] hover:underline"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>
              Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''} &amp; Graph Diff
            </span>
          </button>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-xl border border-[var(--rose-border)] bg-[var(--rose-soft)] p-4 text-xs text-[var(--rose-text)]">
          <span className="font-mono font-semibold">[{error.code}]</span> {error.message}
        </div>
      )}

      {/* Memo-Style Grounded Output */}
      {persistedResult && !error && (
        <div className="space-y-9">
          <article className="space-y-5 rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-6 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] uppercase tracking-wider text-[var(--muted)]">
              <span>
                {persistedResult.answer.sufficient ? 'Legal Memo Synthesis' : 'Insufficient Record'}
              </span>
              {persistedResult.graph_info && (
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="font-medium text-[var(--accent-text)] hover:underline"
                >
                  {persistedResult.graph_info.examined_paths.length} graph paths →
                </button>
              )}
            </div>

            <p className="font-serif text-[17px] leading-[1.85] text-[var(--ink)]">
              {persistedResult.answer.answer_text}
            </p>
            {persistedResult.hits.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                <span className="text-[var(--muted)]">Jump to passage:</span>
                {persistedResult.hits.map((h) => (
                  <button
                    key={h.chunk_id}
                    type="button"
                    onClick={() => jumpToCitation(h)}
                    className="tabular rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--accent-text)] transition hover:border-indigo-500/40"
                    title={h.title || h.document_id}
                  >
                    [{h.rank}] {h.document_id}
                  </button>
                ))}
              </div>
            )}

            {persistedResult.answer.limiting_evidence_included && (
              <div className="rounded-xl border border-[var(--amber-border)] bg-[var(--amber-soft)] px-4 py-3 text-xs leading-relaxed text-[var(--amber-body)]">
                <strong className="font-semibold text-[var(--amber-text)]">
                  Opposing / Limiting Authority:
                </strong>{' '}
                Retrieved passages include statutory exceptions or judicial limits qualifying general relief.
              </div>
            )}
          </article>

          {/* Ranked Passage Cards */}
          {persistedResult.hits.length > 0 ? (
            <div className="space-y-3">
              <div className="px-1 text-xs font-medium text-[var(--muted)]">
                Supporting Passages ({persistedResult.hits.length})
              </div>

              {persistedResult.hits.map((hit) => {
                const isOpen = expandedChunkId === hit.chunk_id;
                return (
                  <div
                    id={`hit-${hit.chunk_id}`}
                    key={hit.chunk_id}
                    className="rounded-xl border border-[var(--border)] bg-[var(--panel)] transition hover:border-indigo-500/35"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedChunkId(isOpen ? null : hit.chunk_id)}
                      className="flex w-full items-baseline justify-between gap-4 px-5 py-4 text-left"
                    >
                      <div className="min-w-0">
                        <span className="tabular mr-2.5 font-mono text-xs text-[var(--accent-text)]">
                          [{hit.rank}]
                        </span>
                        <span className="text-sm font-medium text-[var(--ink)]">
                          {hit.title || hit.document_id}
                        </span>
                        <span className="ml-2 text-xs text-[var(--muted)]">
                          {hit.court || 'Statutory Extract'} · {hit.decision_date || 'Undated'}
                          {hit.from_graph ? ' · Graph' : ''}
                        </span>
                      </div>
                      <span className="tabular shrink-0 font-mono text-xs text-[var(--muted)]">
                        {hit.score.toFixed(4)}
                      </span>
                    </button>

                    {isOpen && (
                      <div className="border-t border-[var(--border)] px-5 py-4">
                        <p className="font-serif text-[15px] leading-[1.8] text-[var(--ink-body)]">
                          {hit.text}
                        </p>
                        <div className="tabular mt-3 font-mono text-[11px] text-[var(--muted)]">
                          {hit.document_id} · offsets {hit.offset_start}:{hit.offset_end}
                          {hit.pdf_path && hit.pdf_page
                            ? ` · ${hit.pdf_path} p.${hit.pdf_page}`
                            : ''}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--panel)] px-5 py-4 text-xs text-[var(--muted)]">
              No passages matched the active metadata filters. Open{' '}
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="font-medium text-[var(--accent-text)] hover:underline"
              >
                Filters &amp; Graph Diff
              </button>{' '}
              to reset filters.
            </div>
          )}
        </div>
      )}

      {/* Slide-Over Filters & Graph Diff Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Filters & Graph Off / On Diff"
        subtitle={`${benchmarks.graphNodes} nodes · ${benchmarks.graphEdges} edges`}
      >
        <div className="space-y-7 text-xs">
          <div className="space-y-3 border-b border-[var(--border)] pb-6">
            <div className="font-semibold text-[var(--ink)]">Metadata Filters</div>
            <select
              value={court}
              onChange={(e) => setCourt(e.target.value)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[var(--ink)]"
            >
              <option value="">Any court (includes statutory null)</option>
              <option value="Supreme Court of India">Supreme Court of India</option>
            </select>
            <input
              type="text"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              placeholder="Decision date <= YYYY-MM-DD"
              className="tabular w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-[var(--ink)]"
            />
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[var(--ink)]"
            >
              <option value="">All types</option>
              <option value="judgment">Judgment</option>
              <option value="statutory_extract">Statutory Extract</option>
            </select>
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  void executeSearch();
                }}
                className="rounded-lg bg-indigo-600 px-3.5 py-1.5 font-medium text-white"
              >
                Apply Filters
              </button>
              <button
                type="button"
                onClick={() => {
                  setCourt('');
                  setDateTo('');
                  setDocType('');
                  setDrawerOpen(false);
                  void executeSearch({ c: '', d: '', t: '' });
                }}
                className="px-2 py-1.5 text-[var(--muted)] hover:text-[var(--ink)]"
              >
                Clear
              </button>
            </div>
          </div>

          {persistedResult?.graph_info && (
            <div className="space-y-3 border-b border-[var(--border)] pb-6">
              <div className="font-semibold text-[var(--ink)]">Examined Graph Paths</div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="border-b border-[var(--border)] text-[var(--muted)]">
                    <tr>
                      <th className="py-2 font-medium">Source</th>
                      <th className="py-2 font-medium">Relation</th>
                      <th className="py-2 font-medium">Target</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)] font-mono text-[11px]">
                    {persistedResult.graph_info.examined_paths.map((p, idx) => (
                      <tr key={idx}>
                        <td className="py-2 pr-2">{p.source}</td>
                        <td className="py-2 pr-2 font-sans text-[var(--muted)]">{p.relation}</td>
                        <td className="py-2">{p.target}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="space-y-3">
            <div className="font-semibold text-[var(--ink)]">Graph Off vs On (Q01, Q09, Q10)</div>
            <div className="overflow-x-auto">
              <table className="tabular w-full text-left">
                <thead className="border-b border-[var(--border)] text-[var(--muted)]">
                  <tr>
                    <th className="py-2 font-medium">Mode</th>
                    <th className="py-2 font-medium">Passage R@5</th>
                    <th className="py-2 font-medium">Doc R@5</th>
                    <th className="py-2 font-medium">Doc MRR@5</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)] font-mono">
                  <tr>
                    <td className="py-2 font-sans">Graph OFF</td>
                    <td className="py-2">{benchmarks.graphAverages.graph_off_passage_recall_at_5.toFixed(4)}</td>
                    <td className="py-2">{benchmarks.graphAverages.graph_off_doc_recall_at_5.toFixed(4)}</td>
                    <td className="py-2">{benchmarks.graphAverages.graph_off_doc_mrr_at_5.toFixed(4)}</td>
                  </tr>
                  <tr>
                    <td className="py-2 font-sans font-semibold text-[var(--accent-text)]">
                      Graph ON
                    </td>
                    <td className="py-2">{benchmarks.graphAverages.graph_on_passage_recall_at_5.toFixed(4)}</td>
                    <td className="py-2">{benchmarks.graphAverages.graph_on_doc_recall_at_5.toFixed(4)}</td>
                    <td className="py-2">{benchmarks.graphAverages.graph_on_doc_mrr_at_5.toFixed(4)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </Drawer>
    </div>
  );
};
