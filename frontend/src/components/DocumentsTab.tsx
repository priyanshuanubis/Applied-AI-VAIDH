import React, { useMemo, useState } from 'react';
import {
  FileText,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Upload,
  AlertCircle,
  Sparkles,
  CheckCircle2,
  SlidersHorizontal,
  ShieldCheck,
  Lock,
  ArrowUpRight,
} from 'lucide-react';
import {
  DocumentRecord,
  ExtractionMode,
  MatterId,
  NerEntity,
  ReplyVersion,
  SimulationFlags,
} from '../types/vaidh';
import {
  getAccessibleDocuments,
  getTask1Diagnostics,
  resolveDocumentText,
  sha256HexFromFile,
} from '../api/vaidhClient';
import { Drawer } from './Drawer';

interface DocumentsTabProps {
  matterId: MatterId;
  replyVersion: ReplyVersion;
  simulation: SimulationFlags;
}

interface HighlightSegment {
  text: string;
  entity?: NerEntity;
  start: number;
  end: number;
}

export const DocumentsTab: React.FC<DocumentsTabProps> = ({
  matterId,
  replyVersion,
  simulation,
}) => {
  const docs = useMemo(() => getAccessibleDocuments(matterId), [matterId]);
  const [selectedKey, setSelectedKey] = useState<string>('');
  const [mode, setMode] = useState<ExtractionMode>('auto');
  const [zoom, setZoom] = useState<number>(100);
  const [activeEntity, setActiveEntity] = useState<NerEntity | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [dupResult, setDupResult] = useState<{
    sha256: string;
    isDuplicate: boolean;
    canonicalDocId: string | null;
    message: string;
  } | null>(null);

  const selectedDoc: DocumentRecord = useMemo(() => {
    const found = docs.find((d) => `${d.document_id}:${d.version_id}` === selectedKey);
    return found || docs[0];
  }, [docs, selectedKey]);

  const resolved = useMemo(
    () => resolveDocumentText(selectedDoc, mode, simulation),
    [selectedDoc, mode, simulation]
  );

  const diagnostics = useMemo(() => getTask1Diagnostics(), []);

  // Merge NER entities + "not"/"नहीं" negation cues without overlap
  const segments: HighlightSegment[] = useMemo(() => {
    const txt = resolved.text;
    if (!txt) return [];
    const spans: NerEntity[] = [...selectedDoc.entities];

    const negRe = /\bnot\b|नहीं/gi;
    let m: RegExpExecArray | null;
    while ((m = negRe.exec(txt)) !== null) {
      const s = m.index;
      const e = s + m[0].length;
      const overlaps = spans.some((sp) => !(e <= sp.offset_start || s >= sp.offset_end));
      if (!overlaps) {
        spans.push({
          text: m[0],
          label: 'NEGATION',
          offset_start: s,
          offset_end: e,
          method: 'negation_cue',
        });
      }
    }
    spans.sort((a, b) => a.offset_start - b.offset_start);

    const out: HighlightSegment[] = [];
    let cursor = 0;
    for (const sp of spans) {
      if (sp.offset_start < cursor || sp.offset_end > txt.length) continue;
      if (sp.offset_start > cursor) {
        out.push({ text: txt.slice(cursor, sp.offset_start), start: cursor, end: sp.offset_start });
      }
      out.push({
        text: txt.slice(sp.offset_start, sp.offset_end),
        entity: sp,
        start: sp.offset_start,
        end: sp.offset_end,
      });
      cursor = sp.offset_end;
    }
    if (cursor < txt.length) {
      out.push({ text: txt.slice(cursor), start: cursor, end: txt.length });
    }
    return out;
  }, [resolved.text, selectedDoc.entities]);

  const showNewerNotice =
    matterId === 'matter-a' &&
    selectedDoc.document_id === 'matter-a-response' &&
    selectedDoc.version_id === 'v1' &&
    replyVersion === 'v2';

  const highlightTone = (label: string) => {
    switch (label) {
      case 'AMOUNT':
        return 'bg-emerald-50/90 text-emerald-900 border-emerald-300/80 hover:bg-emerald-100';
      case 'DATE':
        return 'bg-blue-50/90 text-blue-900 border-blue-300/80 hover:bg-blue-100';
      case 'LAW_REFERENCE':
        return 'bg-amber-50/90 text-amber-900 border-amber-300/80 hover:bg-amber-100';
      case 'NEGATION':
        return 'bg-rose-50/90 text-rose-900 border-rose-300/80 hover:bg-rose-100';
      default:
        return 'bg-slate-100 text-[#0F172A] border-slate-300 hover:bg-slate-200/70';
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setDupResult(await sha256HexFromFile(f));
  };

  return (
    <div className="space-y-4">
      {/* Top Selector Bar */}
      <div className="rounded-2xl border border-[#E6EAF0] bg-[#FFFFFF] p-4 shadow-pane">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-end gap-3">
            <div className="min-w-[260px] flex-1">
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Document
              </label>
              <select
                value={`${selectedDoc.document_id}:${selectedDoc.version_id}`}
                onChange={(e) => {
                  setSelectedKey(e.target.value);
                  setActiveEntity(null);
                  setZoom(100);
                }}
                className="w-full rounded-xl border border-[#E6EAF0] bg-[#F6F8FB] px-3.5 py-2 text-sm font-medium text-[#0F172A] transition focus:border-[#2563EB] focus:bg-[#FFFFFF] focus:outline-none"
              >
                {docs.map((d) => (
                  <option
                    key={`${d.document_id}:${d.version_id}`}
                    value={`${d.document_id}:${d.version_id}`}
                  >
                    {d.matter_id ? `[${d.matter_id}] ` : ''}
                    {d.title} ({d.version_id} · p.{d.page})
                  </option>
                ))}
              </select>
            </div>

            <div className="w-48">
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Extraction Mode
              </label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as ExtractionMode)}
                className="w-full rounded-xl border border-[#E6EAF0] bg-[#F6F8FB] px-3 py-2 text-sm font-medium text-[#0F172A] transition focus:border-[#2563EB] focus:bg-[#FFFFFF] focus:outline-none"
              >
                <option value="auto">Auto (Detect &amp; OCR)</option>
                <option value="native">Native PDF Layer</option>
                <option value="ocr">OCR (EasyOCR CPU)</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setInspectorOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E6EAF0] bg-[#FFFFFF] px-3.5 py-2 text-xs font-medium text-[#0F172A] transition hover:border-slate-300 hover:bg-[#F6F8FB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>CER, NER &amp; Duplicate Check</span>
          </button>
        </div>

        {/* Single-Line Provenance & Status Banner */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E6EAF0] pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-[#475569]">
            <span className="inline-flex items-center gap-1 rounded-full border border-[#E6EAF0] bg-[#F6F8FB] px-2.5 py-0.5 text-[11px] font-medium text-[#0F172A]">
              {selectedDoc.scope === 'shared_public' ? (
                <ShieldCheck className="h-3 w-3 text-emerald-600" />
              ) : (
                <Lock className="h-3 w-3 text-[#2563EB]" />
              )}
              <span>
                {selectedDoc.scope === 'shared_public'
                  ? 'Shared Public Library'
                  : `Private · ${selectedDoc.matter_id}`}
              </span>
            </span>
            <span className="num-tabular font-mono text-[11px] text-[#64748B]">
              SHA-256 {selectedDoc.sha256.slice(0, 12)}…
            </span>
            <span className="text-[#CBD5E1]">·</span>
            <span className="num-tabular text-[11px] text-[#64748B]">
              {selectedDoc.entities.length} entities indexed
            </span>
          </div>

          {showNewerNotice ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200/80">
              <span>Stale citation v1 · Corrected v2 is active</span>
              <ArrowUpRight className="h-3 w-3" />
            </span>
          ) : (
            <span className="text-[11px] text-[#64748B]">{resolved.note}</span>
          )}
        </div>
      </div>

      {/* Split 50/50 Document & Text Canvas */}
      {resolved.error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-900">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4 text-rose-600" />
            <span>
              [{resolved.error.code}] {resolved.error.step}
            </span>
          </div>
          <p className="mt-1 text-xs text-rose-800">{resolved.error.message}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Left: Zoomable Original Page Preview */}
          <div className="flex flex-col overflow-hidden rounded-2xl border border-[#E6EAF0] bg-[#FFFFFF] shadow-pane">
            <div className="flex items-center justify-between border-b border-[#E6EAF0] px-4 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <FileText className="h-4 w-4 shrink-0 text-[#64748B]" />
                <span className="truncate text-xs font-semibold text-[#0F172A]">
                  {selectedDoc.title}
                </span>
                <span className="num-tabular shrink-0 rounded-full bg-[#F6F8FB] px-2 py-0.5 font-mono text-[11px] font-medium text-[#475569] ring-1 ring-[#E6EAF0]">
                  p.{selectedDoc.page}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(70, z - 15))}
                  title="Zoom out"
                  className="rounded-lg p-1.5 text-[#64748B] transition hover:bg-[#F6F8FB] hover:text-[#0F172A]"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="num-tabular min-w-[40px] text-center font-mono text-[11px] text-[#475569]">
                  {zoom}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(180, z + 15))}
                  title="Zoom in"
                  className="rounded-lg p-1.5 text-[#64748B] transition hover:bg-[#F6F8FB] hover:text-[#0F172A]"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                {zoom !== 100 && (
                  <button
                    type="button"
                    onClick={() => setZoom(100)}
                    title="Reset zoom"
                    className="rounded-lg p-1.5 text-[#64748B] transition hover:bg-[#F6F8FB] hover:text-[#0F172A]"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            <div className="h-[500px] overflow-auto bg-[#F6F8FB] p-5">
              <div className="flex min-h-full items-start justify-center">
                <img
                  src={selectedDoc.preview_url}
                  alt={`${selectedDoc.title} page ${selectedDoc.page}`}
                  style={{ width: `${zoom}%` }}
                  className="max-w-none rounded-xl border border-[#E6EAF0] bg-white object-contain shadow-sm transition-[width] duration-150"
                />
              </div>
            </div>
          </div>

          {/* Right: Airy Extracted Text with Clickable Highlights */}
          <div className="flex flex-col overflow-hidden rounded-2xl border border-[#E6EAF0] bg-[#FFFFFF] shadow-pane">
            <div className="flex items-center justify-between border-b border-[#E6EAF0] px-4 py-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                <Sparkles className="h-4 w-4 text-[#2563EB]" />
                <span>Extracted Text ({resolved.methodUsed})</span>
              </div>
              <span className="text-[11px] text-[#64748B]">
                Click any highlight for offsets &amp; provenance
              </span>
            </div>

            <div className="h-[500px] overflow-y-auto px-6 py-5 text-[13.5px] leading-[1.78] text-[#1E293B] whitespace-pre-wrap">
              {segments.map((seg, i) =>
                seg.entity ? (
                  <button
                    key={`${seg.start}-${i}`}
                    type="button"
                    onClick={() => setActiveEntity(seg.entity!)}
                    className={`mx-0.5 inline rounded border px-1.5 py-0.5 font-medium transition focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 ${highlightTone(
                      seg.entity.label
                    )}`}
                    title={`${seg.entity.label} · ${seg.start}:${seg.end}`}
                  >
                    {seg.text}
                  </button>
                ) : (
                  <span key={`${seg.start}-${i}`}>{seg.text}</span>
                )
              )}
            </div>
          </div>
        </div>
      )}

      {/* Drawer 1: Source Provenance for Clicked Highlight */}
      <Drawer
        open={Boolean(activeEntity)}
        onClose={() => setActiveEntity(null)}
        title="Source Provenance"
        subtitle={`${selectedDoc.title} · physical page ${selectedDoc.page}`}
      >
        {activeEntity && (
          <div className="space-y-5 text-sm">
            <div className="rounded-xl border border-[#E6EAF0] bg-[#F6F8FB] p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Highlighted Token
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-[#EFF6FF] px-2 py-0.5 text-xs font-semibold text-[#1E40AF]">
                  {activeEntity.label}
                </span>
                <span className="font-semibold text-[#0F172A]">{activeEntity.text}</span>
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-4 rounded-xl border border-[#E6EAF0] p-4 text-xs">
              <div>
                <dt className="text-[#64748B]">Document ID</dt>
                <dd className="mt-0.5 font-mono font-medium text-[#0F172A]">
                  {selectedDoc.document_id}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Character Offsets</dt>
                <dd className="num-tabular mt-0.5 font-mono font-semibold text-[#1E40AF]">
                  {activeEntity.offset_start}:{activeEntity.offset_end}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Version &amp; Page</dt>
                <dd className="num-tabular mt-0.5 font-medium text-[#0F172A]">
                  {selectedDoc.version_id} · page {selectedDoc.page}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Extractor</dt>
                <dd className="mt-0.5 font-mono text-[#0F172A]">{activeEntity.method}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[#64748B]">Source Path &amp; SHA-256</dt>
                <dd className="mt-0.5 font-mono text-[11px] text-[#475569] break-all">
                  {selectedDoc.path} ({selectedDoc.sha256.slice(0, 20)}…)
                </dd>
              </div>
            </dl>

            <div>
              <div className="mb-1.5 text-xs font-semibold text-[#0F172A]">Surrounding Context</div>
              <div className="rounded-xl border border-[#E6EAF0] bg-[#F6F8FB] p-4 text-xs leading-relaxed text-[#475569]">
                …
                {resolved.text.slice(
                  Math.max(0, activeEntity.offset_start - 110),
                  activeEntity.offset_start
                )}
                <mark className="rounded bg-[#DBEAFE] px-1 py-0.5 font-semibold text-[#1E40AF]">
                  {activeEntity.text}
                </mark>
                {resolved.text.slice(
                  activeEntity.offset_end,
                  Math.min(resolved.text.length, activeEntity.offset_end + 110)
                )}
                …
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {/* Drawer 2: OCR CER, NER P/R/F1 & SHA-256 Duplicate Inspector */}
      <Drawer
        open={inspectorOpen}
        onClose={() => setInspectorOpen(false)}
        title="OCR CER, NER Evaluation & Duplicate Check"
        subtitle="Task 1 verified measurements and file-digest registry"
      >
        <div className="space-y-6 text-xs">
          {/* CER Table */}
          <div>
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              OCR Character Error Rate (vs Ground Truth)
            </div>
            <div className="overflow-x-auto rounded-xl border border-[#E6EAF0]">
              <table className="w-full text-left">
                <thead className="bg-[#F6F8FB] text-[#64748B]">
                  <tr>
                    <th className="px-3 py-2 font-medium">Document</th>
                    <th className="px-3 py-2 font-medium">Lang</th>
                    <th className="px-3 py-2 font-medium">Exact CER</th>
                    <th className="px-3 py-2 font-medium">WS-Norm CER</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6EAF0]">
                  {diagnostics.cer.map((row) => (
                    <tr key={row.document_id}>
                      <td className="px-3 py-2.5 font-medium text-[#0F172A]">{row.document_id}</td>
                      <td className="px-3 py-2.5 uppercase text-[#64748B]">{row.language}</td>
                      <td className="num-tabular px-3 py-2.5 font-mono">{row.exact_cer.toFixed(4)}</td>
                      <td className="num-tabular px-3 py-2.5 font-mono">{row.ws_norm_cer.toFixed(4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* NER P/R/F1 */}
          <div className="rounded-xl border border-[#E6EAF0] bg-[#F6F8FB] p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Checked Client NER Sample ({diagnostics.ner.sample_docs} PDFs · {diagnostics.ner.gold_entities_total} spans)
            </div>
            <div className="num-tabular mt-2 grid grid-cols-3 gap-3 font-mono">
              <div>
                <div className="text-[11px] text-[#64748B]">Precision</div>
                <div className="text-base font-semibold text-[#0F172A]">
                  {diagnostics.ner.precision.toFixed(3)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#64748B]">Recall</div>
                <div className="text-base font-semibold text-[#0F172A]">
                  {diagnostics.ner.recall.toFixed(3)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#64748B]">F1 Score</div>
                <div className="text-base font-semibold text-[#1E40AF]">
                  {diagnostics.ner.f1.toFixed(3)}
                </div>
              </div>
            </div>
          </div>

          {/* SHA-256 Duplicate Check */}
          <div>
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              SHA-256 Upload Duplicate Check
            </div>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F6F8FB] px-4 py-4 font-medium text-[#475569] transition hover:border-[#2563EB] hover:text-[#1E40AF]">
              <Upload className="h-4 w-4" />
              <span>Select PDF to compute SHA-256 hash</span>
              <input type="file" accept=".pdf" onChange={handleFileUpload} className="hidden" />
            </label>
            <button
              type="button"
              onClick={() =>
                setDupResult({
                  sha256: diagnostics.duplicateExample.uploaded_sha256,
                  isDuplicate: diagnostics.duplicateExample.is_duplicate,
                  canonicalDocId: diagnostics.duplicateExample.canonical_document_id,
                  message: diagnostics.duplicateExample.message,
                })
              }
              className="mt-2.5 text-xs font-medium text-[#2563EB] hover:underline"
            >
              Verify supplied Hindi duplicate (`statute_contract_source_hi_duplicate.pdf`)
            </button>

            {dupResult && (
              <div className="mt-3 rounded-xl border border-[#E6EAF0] bg-[#F6F8FB] p-3.5 text-[#475569]">
                <div className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>{dupResult.isDuplicate ? 'Duplicate Detected' : 'Unique PDF'}</span>
                </div>
                <p className="mt-1">{dupResult.message}</p>
                <p className="mt-1 font-mono text-[11px] text-[#64748B]">
                  SHA-256: {dupResult.sha256}
                </p>
              </div>
            )}
          </div>
        </div>
      </Drawer>
    </div>
  );
};
