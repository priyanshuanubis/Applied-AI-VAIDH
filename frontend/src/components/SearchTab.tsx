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
  const [filtersOpen, setFiltersOpen] = useState<boolean>(false);
  const [court, setCourt] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [docType, setDocType] = useState<string>('');
  const [error, setError] = useState<VaidhError | null>(null);
  const [graphDrawerOpen, setGraphDrawerOpen] = useState<boolean>(false);
  const [expandedChunkId, setExpandedChunkId] = useState<string | null>(null);

  // Sync default query when matter switches (Client A Q10 hidden for Client B)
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

  // Run initial default query once cleanly
  useEffect(() => {
    if (!persistedResult) {
      void executeSearch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUsePetition = () => {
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

  const hasNullMetadataBadge = !court && !dateTo;

  const jumpToCitation = (hit: SearchHit) => {
    setExpandedChunkId(hit.chunk_id);
    const el = document.getElementById(`hit-${hit.chunk_id}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div className="space-y-5">
      {/* Search Console Card */}
      <div className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-5">
        <div className="flex flex-col gap-3 lg:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#94A3B8]" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPresetId('');
              }}
              onKeyDown={(e) => e.key === 'Enter' && void executeSearch()}
              placeholder="Ask across 244 judgments and statutory extracts..."
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-2.5 pl-10 pr-4 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-[#FFFFFF] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as RetrieverMethod)}
              className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-xs font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
            >
              <option value="hybrid">Hybrid (RRF k=60)</option>
              <option value="sparse">Sparse (BM25)</option>
              <option value="dense">Dense (BGE-small)</option>
              <option value="reranked">Hybrid + Reranker (Task 3)</option>
            </select>

            <button
              type="button"
              onClick={() => setUseGraph((g) => !g)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2.5 text-xs font-medium transition ${
                useGraph
                  ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
                  : 'border-[#E2E8F0] bg-[#FFFFFF] text-[#475569] hover:bg-slate-50'
              }`}
            >
              <Network className="h-3.5 w-3.5" />
              <span>GraphRAG {useGraph ? 'On' : 'Off'}</span>
            </button>

            <button
              type="button"
              onClick={() => void executeSearch()}
              className="rounded-lg bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-700"
            >
              Search
            </button>
          </div>
        </div>

        {/* Preset Chips & Filter Toggle */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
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
              className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs text-[#475569] focus:outline-none"
            >
              <option value="">Benchmark query presets…</option>
              {presets.map((p) => (
                <option key={p.query_id} value={p.query_id}>
                  {p.query_id}: {p.question.slice(0, 62)}…
                </option>
              ))}
            </select>

            {matterId === 'matter-a' && (
              <button
                type="button"
                onClick={handleUsePetition}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#2563EB]/30 bg-[#EFF6FF] px-3 py-1 text-xs font-medium text-[#2563EB] transition hover:bg-blue-100"
              >
                <Sparkles className="h-3 w-3" />
                <span>Use Petition Question</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setFiltersOpen((f) => !f)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Metadata Filters</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-[#475569]">
              {hasNullMetadataBadge ? 'Includes Missing Metadata' : 'Strict Metadata'}
            </span>
          </button>
        </div>

        {/* Collapsible Metadata Filters */}
        {filtersOpen && (
          <div className="mt-3.5 grid grid-cols-1 gap-3 border-t border-[#E2E8F0] pt-3.5 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#64748B]">Court</label>
              <select
                value={court}
                onChange={(e) => setCourt(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs text-[#0F172A]"
              >
                <option value="">Any court (includes statutory null)</option>
                <option value="Supreme Court of India">Supreme Court of India</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#64748B]">
                Decision Date &lt;= (YYYY-MM-DD)
              </label>
              <input
                type="text"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                placeholder="e.g. 2015-12-31"
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs text-[#0F172A]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#64748B]">Document Type</label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs text-[#0F172A]"
              >
                <option value="">All types</option>
                <option value="judgment">Judgment</option>
                <option value="statutory_extract">Statutory Extract</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Error State */}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-900">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 text-rose-600" />
            <span>
              [{error.code}] {error.step}
            </span>
          </div>
          <p className="mt-1 text-xs text-rose-800">{error.message}</p>
        </div>
      )}

      {/* Results Area */}
      {persistedResult && !error && (
        <div className="space-y-4">
          {/* Cited 3-5 Sentence Answer Card */}
          <div
            className={`rounded-xl border bg-[#FFFFFF] p-5 ${
              persistedResult.answer.sufficient
                ? 'border-[#E2E8F0] border-l-4 border-l-[#2563EB]'
                : 'border-amber-200 border-l-4 border-l-amber-500 bg-amber-50/30'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                <Scale className="h-3.5 w-3.5 text-[#2563EB]" />
                <span>Source-Grounded Answer</span>
              </div>
              {persistedResult.graph_info && (
                <button
                  type="button"
                  onClick={() => setGraphDrawerOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs font-medium text-[#2563EB] hover:bg-blue-50"
                >
                  <Network className="h-3.5 w-3.5" />
                  <span>Inspect Graph Paths ({persistedResult.graph_info.examined_paths.length})</span>
                </button>
              )}
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-[#0F172A]">
              {persistedResult.answer.answer_text}
            </p>

            {/* Inline Citation Links */}
            {persistedResult.hits.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-[#64748B]">Citations:</span>
                {persistedResult.hits.map((h) => (
                  <button
                    key={h.chunk_id}
                    type="button"
                    onClick={() => jumpToCitation(h)}
                    className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#2563EB] transition hover:border-[#2563EB]/40 hover:bg-[#EFF6FF]"
                  >
                    [{h.rank}] {h.document_id}
                  </button>
                ))}
              </div>
            )}

            {/* Counter-evidence / Limiting Callout */}
            {persistedResult.answer.limiting_evidence_included && (
              <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-xs text-amber-900">
                <strong>Counter-evidence / Limiting Condition:</strong> Retrieved passages include statutory exceptions or judicial limits qualifying general recovery.
              </div>
            )}
          </div>

          {/* Ranked Passage Cards */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Ranked Passages ({persistedResult.hits.length})
              </span>
              <button
                type="button"
                onClick={() => setGraphDrawerOpen(true)}
                className="text-xs font-medium text-[#64748B] hover:text-[#2563EB]"
              >
                View Graph Off vs On &amp; 10-Case Metrics →
              </button>
            </div>

            {persistedResult.hits.map((hit) => {
              const isOpen = expandedChunkId === hit.chunk_id;
              return (
                <div
                  id={`hit-${hit.chunk_id}`}
                  key={hit.chunk_id}
                  className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] transition hover:border-slate-300"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedChunkId(isOpen ? null : hit.chunk_id)}
                    className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#F8FAFC] text-xs font-semibold text-[#0F172A]">
                        {hit.rank}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-[#0F172A]">
                          {hit.title || hit.document_id}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#64748B]">
                          <span className="font-mono">{hit.document_id}</span>
                          <span>·</span>
                          <span>{hit.court || 'Statutory / No Court Metadata'}</span>
                          <span>·</span>
                          <span>{hit.decision_date || 'Undated'}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {hit.from_graph && (
                        <span className="rounded-full bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-medium text-[#2563EB]">
                          GraphRAG
                        </span>
                      )}
                      <span className="rounded-md bg-[#F8FAFC] px-2 py-0.5 font-mono text-[11px] text-[#475569]">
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
                    <div className="border-t border-[#E2E8F0] bg-[#F8FAFC]/50 px-5 py-4">
                      <p className="text-[13px] leading-relaxed text-[#1E293B]">{hit.text}</p>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                        <span>
                          Offsets <code className="font-mono">{hit.offset_start}:{hit.offset_end}</code> · Type{' '}
                          <code>{hit.document_type || 'record'}</code>
                        </span>
                        {hit.pdf_path && hit.pdf_page && (
                          <span className="inline-flex items-center gap-1 font-medium text-[#2563EB]">
                            <FileText className="h-3.5 w-3.5" />
                            <span>
                              Linked PDF: {hit.pdf_path} (p.{hit.pdf_page})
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

      {/* Slide-Over Graph Path & Benchmark Drawer */}
      <Drawer
        open={graphDrawerOpen}
        onClose={() => setGraphDrawerOpen(false)}
        title="Knowledge Graph & Retrieval Benchmarks"
        subtitle={`${benchmarks.graphNodes} nodes · ${benchmarks.graphEdges} edges (12-record verified subgraph)`}
      >
        <div className="space-y-6 text-xs">
          {persistedResult?.graph_info && (
            <div className="space-y-3">
              <div className="font-semibold uppercase tracking-wider text-[#64748B]">
                Examined Graph Paths ({persistedResult.query_id})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {persistedResult.graph_info.seed_nodes.map((node) => (
                  <span
                    key={node}
                    className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 font-mono text-[11px] text-[#0F172A]"
                  >
                    {node}
                  </span>
                ))}
              </div>
              <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
                <table className="w-full text-left">
                  <thead className="bg-[#F8FAFC] text-[#64748B]">
                    <tr>
                      <th className="px-3 py-2">Source</th>
                      <th className="px-3 py-2">Relation</th>
                      <th className="px-3 py-2">Target</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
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
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[11px] text-[#475569]">
                  <strong className="text-[#0F172A]">Disambiguation:</strong>{' '}
                  {persistedResult.graph_info.ambiguous_entity_notes.join(' · ')}
                </div>
              )}
            </div>
          )}

          {/* Graph OFF vs ON */}
          <div>
            <div className="mb-2 font-semibold uppercase tracking-wider text-[#64748B]">
              GraphRAG Off vs On (Q01, Q09, Q10)
            </div>
            <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
              <table className="w-full text-left">
                <thead className="bg-[#F8FAFC] text-[#64748B]">
                  <tr>
                    <th className="px-3 py-2">Mode</th>
                    <th className="px-3 py-2">Passage R@5</th>
                    <th className="px-3 py-2">Doc R@5</th>
                    <th className="px-3 py-2">Doc MRR@5</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  <tr>
                    <td className="px-3 py-2 font-medium">Graph OFF</td>
                    <td className="px-3 py-2 font-mono">{benchmarks.graphAverages.graph_off_passage_recall_at_5.toFixed(4)}</td>
                    <td className="px-3 py-2 font-mono">{benchmarks.graphAverages.graph_off_doc_recall_at_5.toFixed(4)}</td>
                    <td className="px-3 py-2 font-mono">{benchmarks.graphAverages.graph_off_doc_mrr_at_5.toFixed(4)}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-medium text-[#2563EB]">Graph ON (KG)</td>
                    <td className="px-3 py-2 font-mono">{benchmarks.graphAverages.graph_on_passage_recall_at_5.toFixed(4)}</td>
                    <td className="px-3 py-2 font-mono">{benchmarks.graphAverages.graph_on_doc_recall_at_5.toFixed(4)}</td>
                    <td className="px-3 py-2 font-mono">{benchmarks.graphAverages.graph_on_doc_mrr_at_5.toFixed(4)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* 10-Case Evaluation */}
          <div>
            <div className="mb-2 font-semibold uppercase tracking-wider text-[#64748B]">
              10-Case Retrieval Evaluation
            </div>
            <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
              <table className="w-full text-left">
                <thead className="bg-[#F8FAFC] text-[#64748B]">
                  <tr>
                    <th className="px-3 py-2">Method</th>
                    <th className="px-3 py-2">Passage R@5</th>
                    <th className="px-3 py-2">Passage MRR@5</th>
                    <th className="px-3 py-2">Doc R@5</th>
                    <th className="px-3 py-2">Doc MRR@5</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {Object.entries(benchmarks.averages).map(([m, vals]) => {
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    const v = vals as any;
                    return (
                      <tr key={m}>
                        <td className="px-3 py-2 font-semibold uppercase">{m}</td>
                        <td className="px-3 py-2 font-mono">{v.passage_recall_at_5.toFixed(4)}</td>
                        <td className="px-3 py-2 font-mono">{v.passage_mrr_at_5.toFixed(4)}</td>
                        <td className="px-3 py-2 font-mono">{v.doc_recall_at_5.toFixed(4)}</td>
                        <td className="px-3 py-2 font-mono">{v.doc_mrr_at_5.toFixed(4)}</td>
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
