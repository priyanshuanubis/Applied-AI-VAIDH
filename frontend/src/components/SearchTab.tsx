import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Sparkles,
  SlidersHorizontal,
  BookOpen,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Network,
} from 'lucide-react';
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

function shortCaseName(title: string, docId: string): string {
  const clean = (title || docId).trim();
  const vsIdx = clean.toLowerCase().indexOf(' vs ');
  if (vsIdx > 0) return clean.slice(0, vsIdx).trim();
  return clean.length > 26 ? clean.slice(0, 24) + '…' : clean;
}

export const SearchTab: React.FC<SearchTabProps> = ({
  matterId,
  simulation,
  persistedResult,
  onPersistResult,
}) => {
  const presets = useMemo(() => getSearchPresets(matterId), [matterId]);
  const benchmarks = useMemo(() => getSearchBenchmarks(), []);

  const [query, setQuery] = useState<string>(persistedResult?.question || presets[0]?.question || '');
  const [presetId, setPresetId] = useState<string>(persistedResult?.query_id || presets[0]?.query_id || 'Q01');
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
        message: 'Enter a legal research question to search.',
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

  useEffect(() => {
    if (!persistedResult || simulation.unavailableModel) {
      void executeSearch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simulation.unavailableModel]);

  const selectPreset = (qid: string) => {
    const chosen = presets.find((p) => p.query_id === qid);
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
  };

  const jumpToCitation = (hit: SearchHit) => {
    setExpandedChunkId(hit.chunk_id);
    document.getElementById(`hit-${hit.chunk_id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  // Replace raw [sc-xxxxxxxx] document IDs inline with friendly clickable case citations!
  const renderRichAnswer = (text: string, hits: SearchHit[]) => {
    const hitByDoc = new Map<string, SearchHit>();
    hits.forEach((h) => {
      if (!hitByDoc.has(h.document_id)) hitByDoc.set(h.document_id, h);
    });

    const parts = text.split(/(\[(?:sc-[a-f0-9]+|statute-[a-z0-9-]+)\])/gi);
    return parts.map((part, idx) => {
      const m = /^\[(sc-[a-f0-9]+|statute-[a-z0-9-]+)\]$/i.exec(part);
      if (!m) return <span key={idx}>{part}</span>;
      const docId = m[1];
      const matched = hitByDoc.get(docId);
      const label = matched ? shortCaseName(matched.title, docId) : docId;
      return (
        <button
          key={idx}
          type="button"
          onClick={() => matched && jumpToCitation(matched)}
          className="mx-1 inline-flex items-center rounded-md border border-[var(--brand-border)] bg-[var(--brand-soft)] px-1.5 py-0.5 font-sans text-[11px] font-medium text-[var(--brand-text)] transition hover:opacity-85"
          title={matched ? matched.title : docId}
        >
          {label}
        </button>
      );
    });
  };

  const activeFilterCount = [court, dateTo.trim(), docType].filter(Boolean).length;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Search Hero Card */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-card">
        <div className="flex flex-wrap items-center gap-2.5 sm:flex-nowrap">
          <div className="relative flex min-w-0 flex-1 items-center">
            <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPresetId('');
              }}
              onKeyDown={(e) => e.key === 'Enter' && void executeSearch()}
              placeholder="Ask any question across 244 judgments and statutory extracts…"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] py-2.5 pl-10 pr-4 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus:border-[var(--brand)] focus:bg-[var(--surface)] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => void executeSearch()}
            className="shrink-0 rounded-xl bg-[var(--brand)] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[var(--brand-hover)]"
          >
            Search
          </button>
        </div>

        {/* Quick Prompt Chips */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {presets.slice(0, 4).map((p) => (
            <button
              key={p.query_id}
              type="button"
              onClick={() => selectPreset(p.query_id)}
              className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                presetId === p.query_id
                  ? 'bg-[var(--brand-soft)] text-[var(--brand-text)] ring-1 ring-[var(--brand-border)]'
                  : 'bg-[var(--surface-muted)] text-[var(--ink-2)] hover:text-[var(--ink)]'
              }`}
            >
              {p.query_id}: {p.question.slice(0, 34)}…
            </button>
          ))}
          {matterId === 'matter-a' && (
            <button
              type="button"
              onClick={() => selectPreset('Q10')}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--brand-border)] bg-[var(--brand-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--brand-text)] transition hover:opacity-90"
            >
              <Sparkles className="h-3 w-3" />
              <span>Petition Q10 (Auto)</span>
            </button>
          )}
        </div>

        {/* Controls Footer */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-xl bg-[var(--surface-muted)] p-0.5">
              {(
                [
                  { id: 'hybrid', label: 'Hybrid' },
                  { id: 'sparse', label: 'Sparse' },
                  { id: 'dense', label: 'Dense' },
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
                  className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
                    method === opt.id
                      ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                      : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                const next = !useGraph;
                setUseGraph(next);
                void executeSearch({ g: next });
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-medium transition ${
                useGraph
                  ? 'border-[var(--brand-border)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-2)]'
              }`}
            >
              <Network className="h-3.5 w-3.5" />
              <span>GraphRAG {useGraph ? 'On' : 'Off'}</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <select
              aria-label="All preset queries"
              value={presetId}
              onChange={(e) => selectPreset(e.target.value)}
              className="max-w-[190px] truncate rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-xs text-[var(--ink-2)] focus:outline-none"
            >
              <option value="">All Q01–Q10…</option>
              {presets.map((p) => (
                <option key={p.query_id} value={p.query_id}>
                  {p.query_id}: {p.question}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1 font-medium text-[var(--brand-text)] hover:bg-[var(--brand-soft)]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''} &amp; Graph</span>
            </button>
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="rounded-2xl border border-[var(--rose-border)] bg-[var(--rose-soft)] p-4 text-xs text-[var(--rose-text)]">
          <strong>[{error.code}]</strong> {error.message}
        </div>
      )}

      {/* Results Area */}
      {persistedResult && !error && (
        <div className="space-y-5">
          {/* Perplexity-Style Sources Strip */}
          {persistedResult.hits.length > 0 && (
            <div>
              <div className="mb-2 flex items-center gap-1.5 px-1 text-xs font-semibold text-[var(--muted)]">
                <BookOpen className="h-3.5 w-3.5" />
                <span>Cited Authorities ({persistedResult.hits.length})</span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
                {persistedResult.hits.map((h) => (
                  <button
                    key={h.chunk_id}
                    type="button"
                    onClick={() => jumpToCitation(h)}
                    className="flex flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-left shadow-card transition hover:border-[var(--brand)]"
                  >
                    <div className="line-clamp-2 text-xs font-semibold text-[var(--ink)]">
                      {h.title || h.document_id}
                    </div>
                    <div className="tabular mt-2 flex items-center justify-between text-[10px] text-[var(--muted)]">
                      <span>Source #{h.rank}</span>
                      <span>{h.decision_date ? h.decision_date.slice(0, 4) : 'Statute'}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Grounded Answer Card */}
          <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-card">
            <div className="mb-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand-text)]">
                {persistedResult.answer.sufficient ? 'Source-Grounded Answer' : 'Insufficient Record'}
              </span>
              {persistedResult.graph_info && (
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="text-xs font-medium text-[var(--brand-text)] hover:underline"
                >
                  {persistedResult.graph_info.examined_paths.length} graph paths →
                </button>
              )}
            </div>

            <div className="font-legal text-[16.5px] leading-[1.85] text-[var(--ink)]">
              {renderRichAnswer(persistedResult.answer.answer_text, persistedResult.hits)}
            </div>

            {persistedResult.answer.limiting_evidence_included && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[var(--amber-border)] bg-[var(--amber-soft)] p-3.5 text-xs text-[var(--amber-text)]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <strong>Counter-evidence / Limits:</strong> Retrieved authorities include
                  statutory exceptions or judicial limits qualifying general relief.
                </div>
              </div>
            )}
          </article>

          {/* Supporting Passages */}
          {persistedResult.hits.length > 0 ? (
            <div className="space-y-2.5">
              <div className="px-1 text-xs font-semibold text-[var(--muted)]">
                Passage Excerpts
              </div>
              {persistedResult.hits.map((hit) => {
                const isOpen = expandedChunkId === hit.chunk_id;
                return (
                  <div
                    id={`hit-${hit.chunk_id}`}
                    key={hit.chunk_id}
                    className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-card"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedChunkId(isOpen ? null : hit.chunk_id)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition hover:bg-[var(--bg)]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="tabular flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-xs font-bold text-[var(--brand-text)]">
                          {hit.rank}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-[var(--ink)]">
                            {hit.title || hit.document_id}
                          </div>
                          <div className="tabular text-[11px] text-[var(--muted)]">
                            {hit.court || 'Statutory Extract'} · {hit.decision_date || 'Undated'}
                            {hit.from_graph ? ' · GraphRAG link' : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="tabular rounded-lg bg-[var(--surface-muted)] px-2 py-0.5 font-mono text-[11px] text-[var(--ink-2)]">
                          {hit.score.toFixed(4)}
                        </span>
                        {isOpen ? (
                          <ChevronDown className="h-4 w-4 text-[var(--muted)]" />
                        ) : (
                          <ChevronRight className="h-4 w-4 text-[var(--muted)]" />
                        )}
                      </div>
                    </button>

                    {isOpen && (
                      <div className="border-t border-[var(--border)] bg-[var(--bg)] px-5 py-4">
                        <p className="font-legal text-[15px] leading-[1.8] text-[var(--ink-2)]">
                          {hit.text}
                        </p>
                        <div className="tabular mt-3 font-mono text-[11px] text-[var(--muted)]">
                          ID: {hit.document_id} · Offsets {hit.offset_start}:{hit.offset_end}
                          {hit.pdf_path && hit.pdf_page ? ` · ${hit.pdf_path} p.${hit.pdf_page}` : ''}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-xs text-[var(--muted)]">
              No passages matched the active metadata filters. Reset filters inside the{' '}
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="font-semibold text-[var(--brand-text)] hover:underline"
              >
                Filters &amp; Graph
              </button>{' '}
              drawer.
            </div>
          )}
        </div>
      )}

      {/* Slide-Over Filters & Graph Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Metadata Filters & GraphRAG"
        subtitle={`${benchmarks.graphNodes} nodes · ${benchmarks.graphEdges} edges`}
      >
        <div className="space-y-6 text-xs">
          <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
            <div className="font-semibold text-[var(--ink)]">Filters</div>
            <select
              value={court}
              onChange={(e) => setCourt(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[var(--ink)]"
            >
              <option value="">Any court (includes statutory extracts)</option>
              <option value="Supreme Court of India">Supreme Court of India</option>
            </select>
            <input
              type="text"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              placeholder="Decision date <= YYYY-MM-DD"
              className="tabular w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-mono text-[var(--ink)]"
            />
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[var(--ink)]"
            >
              <option value="">All types</option>
              <option value="judgment">Judgment</option>
              <option value="statutory_extract">Statutory Extract</option>
            </select>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  void executeSearch();
                }}
                className="rounded-xl bg-[var(--brand)] px-4 py-2 font-semibold text-white"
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
                className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-[var(--ink-2)]"
              >
                Reset
              </button>
            </div>
          </div>

          {persistedResult?.graph_info && (
            <div className="space-y-2">
              <div className="font-semibold text-[var(--ink)]">Examined Knowledge Graph Paths</div>
              <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
                <table className="w-full text-left">
                  <thead className="bg-[var(--bg)] text-[var(--muted)]">
                    <tr>
                      <th className="px-3 py-2">Source</th>
                      <th className="px-3 py-2">Relation</th>
                      <th className="px-3 py-2">Target</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)] font-mono text-[11px]">
                    {persistedResult.graph_info.examined_paths.map((p, i) => (
                      <tr key={i}>
                        <td className="px-3 py-2">{p.source}</td>
                        <td className="px-3 py-2 font-sans text-[var(--muted)]">{p.relation}</td>
                        <td className="px-3 py-2">{p.target}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="font-semibold text-[var(--ink)]">Graph Off vs On (Q01, Q09, Q10)</div>
            <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
              <table className="tabular w-full text-left">
                <thead className="bg-[var(--bg)] text-[var(--muted)]">
                  <tr>
                    <th className="px-3 py-2">Mode</th>
                    <th className="px-3 py-2">Passage R@5</th>
                    <th className="px-3 py-2">Doc R@5</th>
                    <th className="px-3 py-2">Doc MRR@5</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)] font-mono">
                  <tr>
                    <td className="px-3 py-2 font-sans">Graph OFF</td>
                    <td className="px-3 py-2">{benchmarks.graphAverages.graph_off_passage_recall_at_5.toFixed(4)}</td>
                    <td className="px-3 py-2">{benchmarks.graphAverages.graph_off_doc_recall_at_5.toFixed(4)}</td>
                    <td className="px-3 py-2">{benchmarks.graphAverages.graph_off_doc_mrr_at_5.toFixed(4)}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-sans font-semibold text-[var(--brand-text)]">Graph ON</td>
                    <td className="px-3 py-2">{benchmarks.graphAverages.graph_on_passage_recall_at_5.toFixed(4)}</td>
                    <td className="px-3 py-2">{benchmarks.graphAverages.graph_on_doc_recall_at_5.toFixed(4)}</td>
                    <td className="px-3 py-2">{benchmarks.graphAverages.graph_on_doc_mrr_at_5.toFixed(4)}</td>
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
