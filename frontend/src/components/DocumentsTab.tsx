import React, { useMemo, useState } from 'react';
import { Upload, CheckCircle2, AlertCircle } from 'lucide-react';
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
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeEntity, setActiveEntity] = useState<NerEntity | null>(null);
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

  const segments: HighlightSegment[] = useMemo(() => {
    const txt = resolved.text;
    if (!txt) return [];
    const spans: NerEntity[] = [...selectedDoc.entities];

    const negRe = /\bnot\b|नहीं/gi;
    let m: RegExpExecArray | null;
    while ((m = negRe.exec(txt)) !== null) {
      const s = m.index;
      const e = s + m[0].length;
      if (!spans.some((sp) => !(e <= sp.offset_start || s >= sp.offset_end))) {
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

  // Subtle editorial underline / tint highlights — zero heavy pill boxes
  const underlineTone = (label: string) => {
    switch (label) {
      case 'AMOUNT':
        return 'bg-emerald-50/60 decoration-emerald-500/70 underline decoration-2 underline-offset-4 hover:bg-emerald-100/70';
      case 'DATE':
        return 'bg-blue-50/60 decoration-blue-500/70 underline decoration-2 underline-offset-4 hover:bg-blue-100/70';
      case 'LAW_REFERENCE':
        return 'bg-amber-50/70 decoration-amber-500/80 underline decoration-2 underline-offset-4 hover:bg-amber-100/70';
      case 'NEGATION':
        return 'bg-rose-50/70 decoration-rose-500/80 underline decoration-2 underline-offset-4 hover:bg-rose-100/70';
      default:
        return 'bg-gray-100/70 decoration-gray-400 underline decoration-1 underline-offset-4 hover:bg-gray-200/70';
    }
  };

  const showNewerNotice =
    matterId === 'matter-a' &&
    selectedDoc.document_id === 'matter-a-response' &&
    selectedDoc.version_id === 'v1' &&
    replyVersion === 'v2';

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setDupResult(await sha256HexFromFile(f));
  };

  return (
    <div className="space-y-6">
      {/* Flat Borderless Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#ECEEF2] pb-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Select document"
            value={`${selectedDoc.document_id}:${selectedDoc.version_id}`}
            onChange={(e) => {
              setSelectedKey(e.target.value);
              setActiveEntity(null);
              setZoom(100);
            }}
            className="rounded-lg border border-[#ECEEF2] bg-[#FFFFFF] px-3 py-1.5 text-[13px] font-medium text-[#111827] focus:border-[#1D4ED8] focus:outline-none"
          >
            {docs.map((d) => (
              <option
                key={`${d.document_id}:${d.version_id}`}
                value={`${d.document_id}:${d.version_id}`}
              >
                {d.matter_id ? `${d.matter_id} / ` : ''}
                {d.title} ({d.version_id} · p.{d.page})
              </option>
            ))}
          </select>

          <select
            aria-label="Extraction mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as ExtractionMode)}
            className="rounded-lg border border-[#ECEEF2] bg-[#FFFFFF] px-3 py-1.5 text-[13px] text-[#4B5563] focus:border-[#1D4ED8] focus:outline-none"
          >
            <option value="auto">Auto</option>
            <option value="native">Native PDF</option>
            <option value="ocr">OCR (EasyOCR)</option>
          </select>

          <span className="text-xs text-[#6B7280]">
            {selectedDoc.scope === 'shared_public' ? 'Shared library' : selectedDoc.matter_id} ·{' '}
            {resolved.methodUsed}
            {showNewerNotice ? ' · Stale v1 (v2 active)' : ''}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            setActiveEntity(null);
            setDrawerOpen(true);
          }}
          className="text-[13px] font-medium text-[#1D4ED8] transition hover:underline"
        >
          Audit
        </button>
      </div>

      {/* Edge-to-Edge Split Pane */}
      {resolved.error ? (
        <div className="flex items-start gap-3 rounded-lg border border-rose-200 bg-rose-50/50 p-5 text-sm text-rose-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <div>
            <div className="font-medium">
              [{resolved.error.code}] {resolved.error.step}
            </div>
            <p className="mt-1 text-xs text-rose-800">{resolved.error.message}</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          {/* Left: Crisp PDF Preview */}
          <div className="flex flex-col">
            <div className="mb-2.5 flex items-center justify-between text-xs text-[#6B7280]">
              <span>
                Original page · p.<span className="tabular">{selectedDoc.page}</span>
              </span>
              <div className="tabular flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(70, z - 15))}
                  className="px-1.5 py-0.5 hover:text-[#111827]"
                >
                  −
                </button>
                <span>{zoom}%</span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(180, z + 15))}
                  className="px-1.5 py-0.5 hover:text-[#111827]"
                >
                  +
                </button>
              </div>
            </div>

            <div className="h-[560px] overflow-auto rounded-lg border border-[#ECEEF2] bg-[#F7F8FA] p-4">
              <div className="flex min-h-full items-start justify-center">
                <img
                  src={selectedDoc.preview_url}
                  alt={`${selectedDoc.title} page ${selectedDoc.page}`}
                  style={{ width: `${zoom}%` }}
                  className="max-w-none bg-white object-contain ring-1 ring-[#ECEEF2]"
                />
              </div>
            </div>
          </div>

          {/* Right: Clean Reading-Column Extracted Text */}
          <div className="flex flex-col">
            <div className="mb-2.5 flex items-center justify-between text-xs text-[#6B7280]">
              <span>Extracted text</span>
              <span>Click any highlight for provenance</span>
            </div>

            <div className="h-[560px] overflow-y-auto border-t border-[#ECEEF2] pt-5 pr-2">
              <div className="max-w-prose text-[14px] leading-[1.85] text-[#111827] whitespace-pre-wrap">
                {segments.map((seg, i) =>
                  seg.entity ? (
                    <button
                      key={`${seg.start}-${i}`}
                      type="button"
                      onClick={() => {
                        setActiveEntity(seg.entity!);
                        setDrawerOpen(true);
                      }}
                      className={`inline cursor-pointer rounded-sm px-0.5 text-left transition focus:outline-none ${underlineTone(
                        seg.entity.label
                      )}`}
                      title={`${seg.entity.label} (${seg.start}:${seg.end})`}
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
        </div>
      )}

      {/* Slide-Over Source Provenance & Audit Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={activeEntity ? 'Source Provenance' : 'Document Audit'}
        subtitle={`${selectedDoc.title} · page ${selectedDoc.page}`}
      >
        <div className="space-y-7 text-xs">
          {activeEntity && (
            <div className="space-y-4 border-b border-[#ECEEF2] pb-6">
              <div>
                <div className="text-[11px] font-medium text-[#6B7280]">{activeEntity.label}</div>
                <div className="mt-1 text-base font-semibold text-[#111827]">
                  {activeEntity.text}
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-[#6B7280]">Offsets</dt>
                  <dd className="tabular mt-0.5 font-medium text-[#1D4ED8]">
                    {activeEntity.offset_start}:{activeEntity.offset_end}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#6B7280]">Extractor</dt>
                  <dd className="mt-0.5 text-[#111827]">{activeEntity.method}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-[#6B7280]">SHA-256</dt>
                  <dd className="tabular mt-0.5 break-all text-[#4B5563]">{selectedDoc.sha256}</dd>
                </div>
              </dl>
              <div className="rounded-lg bg-[#F7F8FA] p-3.5 leading-relaxed text-[#4B5563]">
                …
                {resolved.text.slice(
                  Math.max(0, activeEntity.offset_start - 100),
                  activeEntity.offset_start
                )}
                <mark className="bg-blue-100 px-1 text-[#111827]">{activeEntity.text}</mark>
                {resolved.text.slice(
                  activeEntity.offset_end,
                  Math.min(resolved.text.length, activeEntity.offset_end + 100)
                )}
                …
              </div>
            </div>
          )}

          {/* Duplicate Upload Check */}
          <div className="space-y-3 border-b border-[#ECEEF2] pb-6">
            <div className="text-xs font-semibold text-[#111827]">SHA-256 Duplicate Check</div>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#D1D5DB] bg-[#F7F8FA] px-4 py-3.5 font-medium text-[#4B5563] transition hover:border-[#1D4ED8] hover:text-[#1D4ED8]">
              <Upload className="h-3.5 w-3.5" />
              <span>Upload PDF to compare SHA-256</span>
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
              className="text-xs font-medium text-[#1D4ED8] hover:underline"
            >
              Test supplied Hindi duplicate
            </button>

            {dupResult && (
              <div className="rounded-lg bg-[#F7F8FA] p-3 text-[#4B5563]">
                <div className="flex items-center gap-1.5 font-medium text-[#111827]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span>{dupResult.isDuplicate ? 'Duplicate matched' : 'Unique file'}</span>
                </div>
                <p className="mt-1">{dupResult.message}</p>
              </div>
            )}
          </div>

          {/* OCR CER & NER Metrics */}
          <div className="space-y-3">
            <div className="text-xs font-semibold text-[#111827]">OCR CER &amp; NER Evaluation</div>
            <table className="tabular w-full text-left">
              <thead className="border-b border-[#ECEEF2] text-[#6B7280]">
                <tr>
                  <th className="py-2 font-medium">Document</th>
                  <th className="py-2 font-medium">Exact CER</th>
                  <th className="py-2 font-medium">WS-Norm CER</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF2]">
                {diagnostics.cer.map((row) => (
                  <tr key={row.document_id}>
                    <td className="py-2 text-[#111827]">{row.document_id}</td>
                    <td className="py-2">{row.exact_cer.toFixed(4)}</td>
                    <td className="py-2">{row.ws_norm_cer.toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="tabular text-[#6B7280]">
              NER ({diagnostics.ner.sample_docs} PDFs · {diagnostics.ner.gold_entities_total} spans):{' '}
              Precision {diagnostics.ner.precision.toFixed(3)} · Recall{' '}
              {diagnostics.ner.recall.toFixed(3)} · F1 {diagnostics.ner.f1.toFixed(3)}
            </p>
          </div>
        </div>
      </Drawer>
    </div>
  );
};
