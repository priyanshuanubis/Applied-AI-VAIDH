import React, { useEffect, useMemo, useState } from 'react';
import { Search, ChevronDown, ChevronRight } from 'lucide-react';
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
  const [counterOpen, setCounterOpen] = useState(false);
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
    const activeDate = (override?.d ?? dateTo) || null;
    const activeType = (override?.t ?? docType) || null;

    if (!activeQ.trim()) {
      setError({
        code: 'EMPTY_QUERY',
        step: 'search.validate_input',
        message: 'Enter a legal research question to search.',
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
    if (!persistedResult) {
      void executeSearch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      {/* Centered Editorial Search Controls */}
      <div className="space-y-3 border-b border-[#ECEEF2] pb-6">
        <div className="flex items-center gap-3 rounded-xl border border-[#ECEEF2] bg-[#F7F8FA] px-4 py-2.5 focus-within:border-[#1D4ED8] focus-within:bg-[#FFFFFF]">
          <Search className="h-4 w-4 shrink-0 text-[#6B7280]" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPresetId('');
            }}
            onKeyDown={(e) => e.key === 'Enter' && void executeSearch()}
            placeholder="Ask a legal question across 244 judgments and statutes…"
            className="min-w-0 flex-1 bg-transparent text-sm text-[#111827] placeholder:text-[#6B7280] focus:outline-none"
          />
          {matterId === 'matter-a' && (
            <button
              type="button"
              onClick={handleUseQ10}
              className="shrink-0 text-xs font-medium text-[#1D4ED8] hover:underline"
            >
              Use Q10
            </button>
          )}
          <button
            type="button"
            onClick={() => void executeSearch()}
            className="shrink-0 rounded-lg bg-[#1D4ED8] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-blue-800"
          >
            Search
          </button>
        </div>

        {/* Segmented Controls & Drawer Trigger */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-lg border border-[#ECEEF2] bg-[#F7F8FA] p-0.5">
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
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    method === opt.id ? 'bg-[#FFFFFF] text-[#111827]' : 'text-[#6B7280] hover:text-[#111827]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <label className="flex cursor-pointer items-center gap-1.5 text-[#4B5563]">
              <input
                type="checkbox"
                checked={useGraph}
                onChange={(e) => {
                  setUseGraph(e.target.checked);
                  void executeSearch({ g: e.target.checked });
                }}
                className="rounded accent-[#1D4ED8]"
              />
              <span>Graph</span>
            </label>

            <select
              aria-label="Preset benchmark queries"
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
              className="bg-transparent text-xs text-[#6B7280] focus:outline-none"
            >
              <option value="">Presets…</option>
              {presets.map((p) => (
                <option key={p.query_id} value={p.query_id}>
                  {p.query_id}: {p.question.slice(0, 50)}…
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="font-medium text-[#1D4ED8] hover:underline"
          >
            Filters &amp; Graph Diffs
          </button>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50/50 p-4 text-xs text-rose-900">
          <strong>[{error.code}]</strong> {error.message}
        </div>
      )}

      {/* Editorial Memo Output */}
      {persistedResult && !error && (
        <div className="space-y-8">
          <article className="space-y-4">
            <div className="text-xs font-medium text-[#6B7280]">
              {persistedResult.answer.sufficient ? 'Grounded Answer' : 'Insufficient Evidence'}
            </div>

            <p className="text-[15px] leading-[1.8] text-[#111827]">
              {persistedResult.answer.answer_text}
            </p>

            {persistedResult.hits.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[#6B7280]">Sources:</span>
                {persistedResult.hits.map((h) => (
                  <button
                    key={h.chunk_id}
                    type="button"
                    onClick={() => jumpToCitation(h)}
                    className="tabular font-medium text-[#1D4ED8] hover:underline"
                  >
                    [{h.rank}] {h.document_id}
                  </button>
                ))}
              </div>
            )}

            {persistedResult.answer.limiting_evidence_included && (
              <div className="border-l-2 border-[#ECEEF2] pl-4">
                <button
                  type="button"
                  onClick={() => setCounterOpen((c) => !c)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#4B5563] hover:text-[#111827]"
                >
                  {counterOpen ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                  <span>Counter-evidence &amp; statutory limits</span>
                </button>
                {counterOpen && (
                  <p className="mt-1.5 text-xs leading-relaxed text-[#6B7280]">
                    Retrieved authorities note exceptions and statutory provisos limiting unproved
                    liquidated damages or requiring independent evaluation of voluntariness.
                  </p>
                )}
              </div>
            )}
          </article>

          {/* Clean Frameless Ranked Passage Rows */}
          <div className="border-t border-[#ECEEF2] pt-6">
            <div className="mb-3 text-xs font-medium text-[#6B7280]">
              Ranked Passages ({persistedResult.hits.length})
            </div>
            <div className="divide-y divide-[#ECEEF2]">
              {persistedResult.hits.map((hit) => {
                const isOpen = expandedChunkId === hit.chunk_id;
                return (
                  <div id={`hit-${hit.chunk_id}`} key={hit.chunk_id} className="py-3.5">
                    <button
                      type="button"
                      onClick={() => setExpandedChunkId(isOpen ? null : hit.chunk_id)}
                      className="flex w-full items-baseline justify-between gap-4 text-left"
                    >
                      <div className="min-w-0">
                        <span className="tabular mr-2.5 text-xs font-medium text-[#6B7280]">
                          {hit.rank}.
                        </span>
                        <span className="text-sm font-medium text-[#111827]">
                          {hit.title || hit.document_id}
                        </span>
                        <span className="ml-2 text-xs text-[#6B7280]">
                          {hit.document_id}
                          {hit.from_graph ? ' · via Graph' : ''}
                        </span>
                      </div>
                      <span className="tabular shrink-0 text-xs text-[#6B7280]">
                        {hit.score.toFixed(4)}
                      </span>
                    </button>

                    {isOpen && (
                      <div className="mt-3 pl-5 text-[13.5px] leading-[1.75] text-[#4B5563]">
                        <p>{hit.text}</p>
                        <div className="tabular mt-2 text-[11px] text-[#6B7280]">
                          Offsets {hit.offset_start}:{hit.offset_end} ·{' '}
                          {hit.court || 'Statutory Extract'} · {hit.decision_date || 'Undated'}
                          {hit.pdf_path && hit.pdf_page ? ` · ${hit.pdf_path} p.${hit.pdf_page}` : ''}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Slide-Over Filters & Graph Diffs Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Filters & Graph Off / On Diffs"
        subtitle={`${benchmarks.graphNodes} nodes · ${benchmarks.graphEdges} edges`}
      >
        <div className="space-y-7 text-xs">
          <div className="space-y-3 border-b border-[#ECEEF2] pb-6">
            <div className="font-semibold text-[#111827]">Metadata Filters</div>
            <select
              value={court}
              onChange={(e) => setCourt(e.target.value)}
              className="w-full rounded-lg border border-[#ECEEF2] bg-[#FFFFFF] px-3 py-2"
            >
              <option value="">Any court (includes statutory extracts)</option>
              <option value="Supreme Court of India">Supreme Court of India</option>
            </select>
            <input
              type="text"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              placeholder="Decision date <= YYYY-MM-DD"
              className="tabular w-full rounded-lg border border-[#ECEEF2] bg-[#FFFFFF] px-3 py-2"
            />
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
              className="w-full rounded-lg border border-[#ECEEF2] bg-[#FFFFFF] px-3 py-2"
            >
              <option value="">All document types</option>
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
                className="rounded-lg bg-[#1D4ED8] px-3.5 py-1.5 font-medium text-white"
              >
                Apply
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
                className="px-2 py-1.5 text-[#6B7280] hover:text-[#111827]"
              >
                Clear
              </button>
            </div>
          </div>

          {persistedResult?.graph_info && (
            <div className="space-y-3 border-b border-[#ECEEF2] pb-6">
              <div className="font-semibold text-[#111827]">Examined Graph Paths</div>
              <table className="w-full text-left">
                <thead className="border-b border-[#ECEEF2] text-[#6B7280]">
                  <tr>
                    <th className="py-1.5 font-medium">Source</th>
                    <th className="py-1.5 font-medium">Relation</th>
                    <th className="py-1.5 font-medium">Target</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEF2]">
                  {persistedResult.graph_info.examined_paths.map((p, i) => (
                    <tr key={i}>
                      <td className="py-2 pr-2 text-[#111827]">{p.source}</td>
                      <td className="py-2 pr-2 text-[#6B7280]">{p.relation}</td>
                      <td className="py-2 text-[#111827]">{p.target}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="space-y-3">
            <div className="font-semibold text-[#111827]">Graph Off vs On (Q01, Q09, Q10)</div>
            <table className="tabular w-full text-left">
              <thead className="border-b border-[#ECEEF2] text-[#6B7280]">
                <tr>
                  <th className="py-2 font-medium">Mode</th>
                  <th className="py-2 font-medium">Passage R@5</th>
                  <th className="py-2 font-medium">Doc R@5</th>
                  <th className="py-2 font-medium">Doc MRR@5</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF2]">
                <tr>
                  <td className="py-2">Graph OFF</td>
                  <td className="py-2">{benchmarks.graphAverages.graph_off_passage_recall_at_5.toFixed(4)}</td>
                  <td className="py-2">{benchmarks.graphAverages.graph_off_doc_recall_at_5.toFixed(4)}</td>
                  <td className="py-2">{benchmarks.graphAverages.graph_off_doc_mrr_at_5.toFixed(4)}</td>
                </tr>
                <tr>
                  <td className="py-2 font-medium text-[#1D4ED8]">Graph ON</td>
                  <td className="py-2">{benchmarks.graphAverages.graph_on_passage_recall_at_5.toFixed(4)}</td>
                  <td className="py-2">{benchmarks.graphAverages.graph_on_doc_recall_at_5.toFixed(4)}</td>
                  <td className="py-2">{benchmarks.graphAverages.graph_on_doc_mrr_at_5.toFixed(4)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </Drawer>
    </div>
  );
};
