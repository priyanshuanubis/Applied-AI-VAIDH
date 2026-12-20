import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  SlidersHorizontal,
  Network,
  FileText,
  AlertTriangle,
  Sparkles,
  Scale,
  ChevronDown,
  ChevronRight,
  Database,
} from 'lucide-react';
import {
  MatterId,
  RetrieverMethod,
  SearchHit,
  SearchResponse,
  SimulationFlags,
} from '../types/vaidh';
import {
  getLibraryStats,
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
  autoTriggerQ10Token?: number;
}

export const SearchTab: React.FC<SearchTabProps> = ({
  matterId,
  simulation,
  persistedResult,
  onPersistResult,
  autoTriggerQ10Token,
}) => {
  const presets = useMemo(() => getSearchPresets(matterId), [matterId]);
  const benchmarks = useMemo(() => getSearchBenchmarks(), []);
  const libraryStats = useMemo(() => getLibraryStats(), []);

  const [query, setQuery] = useState<string>(presets[0]?.question || '');
  const [presetId, setPresetId] = useState<string>(presets[0]?.query_id || 'Q01');
  const [method, setMethod] = useState<RetrieverMethod>('hybrid');
  const [useGraph, setUseGraph] = useState<boolean>(false);
  const [court, setCourt] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [docType, setDocType] = useState<string>('');
  const [error, setError] = useState<VaidhError | null>(null);
  const [filtersDrawerOpen, setFiltersDrawerOpen] = useState(false);
  const [graphDrawerOpen, setGraphDrawerOpen] = useState(false);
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
    c?: string;
    d?: string;
    t?: string;
    g?: boolean;
  }) => {
    setError(null);
    const activeQ = override?.q ?? query;
    const activePid = override?.pid ?? presetId;
    const activeCourt = (override?.c ?? court) || null;
    const activeDate = (override?.d ?? dateTo) || null;
    const activeType = (override?.t ?? docType) || null;
    const activeGraph = override?.g ?? useGraph;

    if (!activeQ.trim()) {
      setError({
        code: 'EMPTY_QUERY',
        step: 'search.validate_input',
        message: 'Enter a legal research question before running retrieval.',
      });
      return;
    }

    const res = await runLegalSearch({
      query: activeQ,
      presetId: activePid,
      method,
      useGraph: activeGraph,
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
    if (!persistedResult) {
      void executeSearch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLoadPetitionQ10 = () => {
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

  useEffect(() => {
    if (autoTriggerQ10Token && autoTriggerQ10Token > 0 && matterId === 'matter-a') {
      handleLoadPetitionQ10();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoTriggerQ10Token]);

  const activeFilterCount = [court, dateTo, docType].filter(Boolean).length;

  const jumpToCitation = (hit: SearchHit) => {
    setExpandedChunkId(hit.chunk_id);
    document.getElementById(`hit-${hit.chunk_id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div className="space-y-5">
      {/* Clean Query Bar */}
      <div className="rounded-2xl border border-[#E6EAF0] bg-[#FFFFFF] p-5 shadow-pane">
        <div className="flex flex-col gap-3 lg:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#64748B]" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPresetId('');
              }}
              onKeyDown={(e) => e.key === 'Enter' && void executeSearch()}
              placeholder="Ask a legal research question across 244 records..."
              className="w-full rounded-xl border border-[#E6EAF0] bg-[#F6F8FB] py-2.5 pl-10 pr-4 text-sm text-[#0F172A] placeholder:text-[#64748B] transition focus:border-[#2563EB] focus:bg-[#FFFFFF] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as RetrieverMethod)}
              className="rounded-xl border border-[#E6EAF0] bg-[#F6F8FB] px-3 py-2.5 text-xs font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
            >
              <option value="hybrid">Hybrid (RRF)</option>
              <option value="sparse">Sparse (BM25)</option>
              <option value="dense">Dense (BGE-small)</option>
              <option value="reranked">Reranked (Task 3)</option>
            </select>

            <button
              type="button"
              onClick={() => setUseGraph((g) => !g)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-medium transition ${
                useGraph
                  ? 'border-[#2563EB]/40 bg-[#EFF6FF] text-[#1E40AF]'
                  : 'border-[#E6EAF0] bg-[#FFFFFF] text-[#475569] hover:bg-[#F6F8FB]'
              }`}
            >
              <Network className="h-3.5 w-3.5" />
              <span>GraphRAG {useGraph ? 'On' : 'Off'}</span>
            </button>

            <button
              type="button"
              onClick={() => void executeSearch()}
              className="rounded-xl bg-[#1E40AF] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            >
              Search
            </button>
          </div>
        </div>

        {/* Bottom Action Strip */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E6EAF0] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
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
              className="rounded-lg border border-[#E6EAF0] bg-[#F6F8FB] px-2.5 py-1.5 text-xs text-[#475569] focus:outline-none"
            >
              <option value="">Benchmark queries…</option>
              {presets.map((p) => (
                <option key={p.query_id} value={p.query_id}>
                  {p.query_id}: {p.question.slice(0, 58)}…
                </option>
              ))}
            </select>

            {matterId === 'matter-a' && (
              <button
                type="button"
                onClick={handleLoadPetitionQ10}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#2563EB]/30 bg-[#EFF6FF] px-3 py-1 text-xs font-medium text-[#1E40AF] transition hover:bg-blue-100"
              >
                <Sparkles className="h-3 w-3" />
                <span>Load Petition Question (Q10)</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="num-tabular inline-flex items-center gap-1.5 rounded-full border border-[#E6EAF0] bg-[#F6F8FB] px-2.5 py-1 text-[11px] font-medium text-[#475569]">
              <Database className="h-3 w-3 text-[#64748B]" />
              <span>
                {libraryStats.docs} / {libraryStats.docs} Docs · {(libraryStats.words / 1_000_000).toFixed(1)}M Words
              </span>
            </span>

            <button
              type="button"
              onClick={() => setFiltersDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6EAF0] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#475569] transition hover:bg-[#F6F8FB] hover:text-[#0F172A]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
            </button>

            <button
              type="button"
              onClick={() => setGraphDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6EAF0] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#1E40AF] transition hover:bg-[#EFF6FF]"
            >
              <Network className="h-3.5 w-3.5" />
              <span>Graph &amp; Eval</span>
            </button>
          </div>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-900">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 text-rose-600" />
            <span>
              [{error.code}] {error.step}
            </span>
          </div>
          <p className="mt-1 text-xs text-rose-800">{error.message}</p>
        </div>
      )}

      {/* Primary Output */}
      {persistedResult && !error && (
        <div className="space-y-4">
          {/* 3-5 Sentence Grounded Answer Card */}
          <div
            className={`rounded-2xl border bg-[#FFFFFF] p-6 shadow-pane ${
              persistedResult.answer.sufficient
                ? 'border-[#E6EAF0] border-l-4 border-l-[#1E40AF]'
                : 'border-amber-200 border-l-4 border-l-amber-500 bg-amber-50/30'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                <Scale className="h-3.5 w-3.5 text-[#1E40AF]" />
                <span>
                  {persistedResult.answer.sufficient
                    ? 'Grounded Synthesis'
                    : 'Insufficient Evidence'}
                </span>
              </div>

              {persistedResult.graph_info && (
                <button
                  type="button"
                  onClick={() => setGraphDrawerOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#2563EB]/25 bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-medium text-[#1E40AF]"
                >
                  <Network className="h-3 w-3" />
                  <span>{persistedResult.graph_info.examined_paths.length} Graph Paths Examined</span>
                </button>
              )}
            </div>

            <p className="mt-3 text-[14.5px] leading-[1.7] text-[#0F172A]">
              {persistedResult.answer.answer_text}
            </p>

            {/* Inline Citation Chips */}
            {persistedResult.hits.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-[#64748B]">Inline Citations:</span>
                {persistedResult.hits.map((h) => (
                  <button
                    key={h.chunk_id}
                    type="button"
                    onClick={() => jumpToCitation(h)}
                    className="num-tabular rounded-md border border-[#E6EAF0] bg-[#F6F8FB] px-2 py-0.5 font-mono text-[11px] font-medium text-[#1E40AF] transition hover:border-[#2563EB]/40 hover:bg-[#EFF6FF]"
                  >
                    [{h.rank}] {h.document_id}
                  </button>
                ))}
              </div>
            )}

            {/* Separate Counter-evidence / Limits Callout */}
            {persistedResult.answer.limiting_evidence_included && (
              <div className="mt-4 rounded-xl border border-amber-200/80 bg-amber-50/70 px-4 py-2.5 text-xs leading-relaxed text-amber-950">
                <strong className="font-semibold">Counter-evidence / Limits:</strong> Retrieved
                passages include statutory provisos or judicial limitations that restrict automatic
                recovery.
              </div>
            )}
          </div>

          {/* Ranked Passage Cards */}
          <div className="space-y-2.5">
            <div className="px-1 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Ranked Source Passages ({persistedResult.hits.length})
            </div>

            {persistedResult.hits.map((hit) => {
              const isOpen = expandedChunkId === hit.chunk_id;
              return (
                <div
                  id={`hit-${hit.chunk_id}`}
                  key={hit.chunk_id}
                  className="overflow-hidden rounded-2xl border border-[#E6EAF0] bg-[#FFFFFF] shadow-pane transition hover:border-slate-300"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedChunkId(isOpen ? null : hit.chunk_id)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <span className="num-tabular flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#F6F8FB] font-mono text-xs font-semibold text-[#0F172A] ring-1 ring-[#E6EAF0]">
                        {hit.rank}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-[#0F172A]">
                          {hit.title || hit.document_id}
                        </div>
                        <div className="num-tabular mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#64748B]">
                          <span className="font-mono">{hit.document_id}</span>
                          <span>·</span>
                          <span>{hit.court || 'Statutory Extract (null court)'}</span>
                          <span>·</span>
                          <span className="font-mono">{hit.decision_date || 'Undated'}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {hit.from_graph && (
                        <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-medium text-[#1E40AF]">
                          GraphRAG
                        </span>
                      )}
                      <span className="num-tabular rounded-md bg-[#F6F8FB] px-2 py-0.5 font-mono text-[11px] text-[#475569]">
                        {hit.score.toFixed(4)}
                      </span>
                      {isOpen ? (
                        <ChevronDown className="h-4 w-4 text-[#64748B]" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-[#64748B]" />
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="border-t border-[#E6EAF0] bg-[#F6F8FB]/60 px-5 py-4">
                      <p className="text-[13.5px] leading-[1.7] text-[#1E293B]">{hit.text}</p>
                      <div className="num-tabular mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                        <span className="font-mono">
                          offsets {hit.offset_start}:{hit.offset_end} · {hit.document_type || 'record'}
                        </span>
                        {hit.pdf_path && hit.pdf_page && (
                          <span className="inline-flex items-center gap-1 font-medium text-[#1E40AF]">
                            <FileText className="h-3.5 w-3.5" />
                            <span>
                              {hit.pdf_path} (p.{hit.pdf_page})
                            </span>
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Drawer 1: Metadata Filters */}
      <Drawer
        open={filtersDrawerOpen}
        onClose={() => setFiltersDrawerOpen(false)}
        title="Metadata Filters"
        subtitle="Null-metadata statutes remain eligible only when court and date filters are unset"
      >
        <div className="space-y-4 text-xs">
          <div>
            <label className="mb-1.5 block font-semibold text-[#0F172A]">Court Filter</label>
            <select
              value={court}
              onChange={(e) => setCourt(e.target.value)}
              className="w-full rounded-xl border border-[#E6EAF0] bg-[#F6F8FB] px-3 py-2 text-xs text-[#0F172A]"
            >
              <option value="">Any court (includes statutory extracts)</option>
              <option value="Supreme Court of India">Supreme Court of India</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block font-semibold text-[#0F172A]">
              Decision Date &lt;= (YYYY-MM-DD)
            </label>
            <input
              type="text"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              placeholder="e.g. 2015-12-31"
              className="num-tabular w-full rounded-xl border border-[#E6EAF0] bg-[#F6F8FB] px-3 py-2 font-mono text-xs text-[#0F172A]"
            />
          </div>

          <div>
            <label className="mb-1.5 block font-semibold text-[#0F172A]">Document Type</label>
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
              className="w-full rounded-xl border border-[#E6EAF0] bg-[#F6F8FB] px-3 py-2 text-xs text-[#0F172A]"
            >
              <option value="">All types</option>
              <option value="judgment">Judgment</option>
              <option value="statutory_extract">Statutory Extract</option>
            </select>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setFiltersDrawerOpen(false);
                void executeSearch();
              }}
              className="rounded-xl bg-[#1E40AF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB]"
            >
              Apply Filters
            </button>
            <button
              type="button"
              onClick={() => {
                setCourt('');
                setDateTo('');
                setDocType('');
                setFiltersDrawerOpen(false);
                void executeSearch({ c: '', d: '', t: '' });
              }}
              className="rounded-xl border border-[#E6EAF0] bg-[#FFFFFF] px-4 py-2 text-xs font-medium text-[#475569] hover:bg-[#F6F8FB]"
            >
              Reset
            </button>
          </div>
        </div>
      </Drawer>

      {/* Drawer 2: Graph Path Inspection & Evaluation */}
      <Drawer
        open={graphDrawerOpen}
        onClose={() => setGraphDrawerOpen(false)}
        title="GraphRAG Paths & Evaluation"
        subtitle={`${benchmarks.graphNodes} nodes · ${benchmarks.graphEdges} edges (12-record verified subgraph)`}
      >
        <div className="space-y-6 text-xs">
          {persistedResult?.graph_info ? (
            <div className="space-y-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Examined Paths ({persistedResult.query_id})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {persistedResult.graph_info.seed_nodes.map((node) => (
                  <span
                    key={node}
                    className="rounded-md border border-[#E6EAF0] bg-[#F6F8FB] px-2 py-1 font-mono text-[11px] text-[#0F172A]"
                  >
                    {node}
                  </span>
                ))}
              </div>
              <div className="overflow-x-auto rounded-xl border border-[#E6EAF0]">
                <table className="w-full text-left">
                  <thead className="bg-[#F6F8FB] text-[#64748B]">
                    <tr>
                      <th className="px-3 py-2 font-medium">Source</th>
                      <th className="px-3 py-2 font-medium">Relation</th>
                      <th className="px-3 py-2 font-medium">Target</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6EAF0]">
                    {persistedResult.graph_info.examined_paths.map((p, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2 font-mono text-[11px]">{p.source}</td>
                        <td className="px-3 py-2 text-[#475569]">{p.relation}</td>
                        <td className="px-3 py-2 font-mono text-[11px]">{p.target}</td>
                        <td className="px-3 py-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                              p.status === 'included'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-[#64748B]'
                            }`}
                          >
                            {p.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {persistedResult.graph_info.ambiguous_entity_notes.length > 0 && (
                <div className="rounded-xl border border-[#E6EAF0] bg-[#F6F8FB] p-3 text-[11px] leading-relaxed text-[#475569]">
                  <strong className="text-[#0F172A]">Disambiguation:</strong>{' '}
                  {persistedResult.graph_info.ambiguous_entity_notes.join(' · ')}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-[#E6EAF0] bg-[#F6F8FB] p-4 text-[#475569]">
              Enable the <strong>GraphRAG</strong> toggle in the search bar to inspect hop paths for
              the current query.
            </div>
          )}

          {/* Graph OFF vs ON Score Delta */}
          <div>
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Graph Off vs On (Q01, Q09, Q10)
            </div>
            <div className="overflow-x-auto rounded-xl border border-[#E6EAF0]">
              <table className="num-tabular w-full text-left">
                <thead className="bg-[#F6F8FB] text-[#64748B]">
                  <tr>
                    <th className="px-3 py-2 font-medium">Mode</th>
                    <th className="px-3 py-2 font-medium">Passage R@5</th>
                    <th className="px-3 py-2 font-medium">Doc R@5</th>
                    <th className="px-3 py-2 font-medium">Doc MRR@5</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6EAF0] font-mono">
                  <tr>
                    <td className="px-3 py-2 font-sans font-medium">Graph OFF</td>
                    <td className="px-3 py-2">{benchmarks.graphAverages.graph_off_passage_recall_at_5.toFixed(4)}</td>
                    <td className="px-3 py-2">{benchmarks.graphAverages.graph_off_doc_recall_at_5.toFixed(4)}</td>
                    <td className="px-3 py-2">{benchmarks.graphAverages.graph_off_doc_mrr_at_5.toFixed(4)}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-sans font-medium text-[#1E40AF]">Graph ON</td>
                    <td className="px-3 py-2">{benchmarks.graphAverages.graph_on_passage_recall_at_5.toFixed(4)}</td>
                    <td className="px-3 py-2">{benchmarks.graphAverages.graph_on_doc_recall_at_5.toFixed(4)}</td>
                    <td className="px-3 py-2">{benchmarks.graphAverages.graph_on_doc_mrr_at_5.toFixed(4)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* 10-Case Evaluation */}
          <div>
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              10-Query Retrieval Averages
            </div>
            <div className="overflow-x-auto rounded-xl border border-[#E6EAF0]">
              <table className="num-tabular w-full text-left">
                <thead className="bg-[#F6F8FB] text-[#64748B]">
                  <tr>
                    <th className="px-3 py-2 font-medium">Method</th>
                    <th className="px-3 py-2 font-medium">P-R@5</th>
                    <th className="px-3 py-2 font-medium">P-MRR@5</th>
                    <th className="px-3 py-2 font-medium">D-R@5</th>
                    <th className="px-3 py-2 font-medium">D-MRR@5</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6EAF0] font-mono">
                  {Object.entries(benchmarks.averages).map(([m, vals]) => {
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    const v = vals as any;
                    return (
                      <tr key={m}>
                        <td className="px-3 py-2 font-sans font-semibold uppercase">{m}</td>
                        <td className="px-3 py-2">{v.passage_recall_at_5.toFixed(4)}</td>
                        <td className="px-3 py-2">{v.passage_mrr_at_5.toFixed(4)}</td>
                        <td className="px-3 py-2">{v.doc_recall_at_5.toFixed(4)}</td>
                        <td className="px-3 py-2">{v.doc_mrr_at_5.toFixed(4)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </Drawer>
    </div>
  );
};
