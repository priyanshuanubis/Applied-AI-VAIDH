import React, { useMemo, useState } from 'react';
import {
  FileText,
  ChevronDown,
  ChevronRight,
  Upload,
  AlertCircle,
  Info,
  Sparkles,
  CheckCircle2,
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
  isNegation?: boolean;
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
  const [activeEntity, setActiveEntity] = useState<NerEntity | null>(null);
  const [diagOpen, setDiagOpen] = useState(false);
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

  // Merge regex NER entities + negation cue highlights ("not", "नहीं") without overlap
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
        isNegation: sp.label === 'NEGATION',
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

  const badgeStyle = (label: string) => {
    switch (label) {
      case 'AMOUNT':
        return 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100';
      case 'DATE':
        return 'bg-blue-50 text-blue-800 border-blue-300 hover:bg-blue-100';
      case 'LAW_REFERENCE':
        return 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100';
      case 'NEGATION':
        return 'bg-rose-50 text-rose-800 border-rose-300 hover:bg-rose-100';
      default:
        return 'bg-violet-50 text-violet-800 border-violet-300 hover:bg-violet-100';
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const res = await sha256HexFromFile(f);
    setDupResult(res);
  };

  return (
    <div className="space-y-5">
      {/* Top Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-3">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="min-w-[260px] flex-1">
            <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
              Accessible Document
            </label>
            <select
              value={`${selectedDoc.document_id}:${selectedDoc.version_id}`}
              onChange={(e) => {
                setSelectedKey(e.target.value);
                setActiveEntity(null);
              }}
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-sm font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
            >
              {docs.map((d) => (
                <option key={`${d.document_id}:${d.version_id}`} value={`${d.document_id}:${d.version_id}`}>
                  {d.matter_id ? `[${d.matter_id}] ` : ''}
                  {d.title} ({d.version_id} · p.{d.page})
                </option>
              ))}
            </select>
          </div>

          <div className="w-44">
            <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
              Extraction Mode
            </label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as ExtractionMode)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-sm font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
            >
              <option value="auto">Auto (Detect &amp; Fallback)</option>
              <option value="native">Native PDF Layer</option>
              <option value="ocr">OCR (EasyOCR)</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-[#64748B]">
          <span className="rounded-md bg-[#F8FAFC] px-2.5 py-1 font-medium text-[#334155]">
            {selectedDoc.entities.length} Entities
          </span>
          <span className="rounded-md bg-[#F8FAFC] px-2.5 py-1 font-medium text-[#334155]">
            Lang: {selectedDoc.language.toUpperCase()}
          </span>
        </div>
      </div>

      {/* Non-intrusive Version Notice */}
      {showNewerNotice && (
        <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <Info className="h-4 w-4 text-amber-600" />
            <span>
              Viewing original citation <strong>v1</strong> (<code>response_v1.pdf</code>). A newer corrected reply{' '}
              <strong>v2</strong> (<code>response_v2.pdf</code>) is active.
            </span>
          </div>
        </div>
      )}

      {/* Split 50/50 Cards */}
      {resolved.error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-900">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4 text-rose-600" />
            <span>
              [{resolved.error.code}] Step: {resolved.error.step}
            </span>
          </div>
          <p className="mt-1 text-xs text-rose-800">{resolved.error.message}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Left Card: PDF Page Preview */}
          <div className="flex flex-col rounded-xl border border-[#E2E8F0] bg-[#FFFFFF]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                <FileText className="h-4 w-4 text-[#64748B]" />
                <span>{selectedDoc.title}</span>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-[#475569]">
                Page {selectedDoc.page}
              </span>
            </div>
            <div className="flex flex-1 items-center justify-center bg-[#F8FAFC] p-4">
              <img
                src={selectedDoc.preview_url}
                alt={`${selectedDoc.title} page ${selectedDoc.page}`}
                className="max-h-[480px] w-auto rounded-lg border border-[#E2E8F0] bg-white object-contain shadow-sm"
              />
            </div>
          </div>

          {/* Right Card: Extracted Text with Clickable Highlights */}
          <div className="flex flex-col rounded-xl border border-[#E2E8F0] bg-[#FFFFFF]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                <Sparkles className="h-4 w-4 text-[#2563EB]" />
                <span>Extracted Text ({resolved.methodUsed})</span>
              </div>
              <span className="text-[11px] text-[#64748B]">Click highlighted spans for provenance</span>
            </div>
            <div className="border-b border-[#E2E8F0] bg-[#F8FAFC]/70 px-4 py-2 text-[11px] text-[#475569]">
              {resolved.note}
            </div>
            <div className="max-h-[440px] flex-1 overflow-y-auto px-5 py-4 text-[13.5px] leading-relaxed text-[#1E293B] whitespace-pre-wrap">
              {segments.map((seg, i) =>
                seg.entity ? (
                  <button
                    key={`${seg.start}-${i}`}
                    type="button"
                    onClick={() => setActiveEntity(seg.entity!)}
                    className={`mx-0.5 inline rounded border px-1 py-0.5 font-medium transition ${badgeStyle(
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
      )}

      {/* Collapsible Upload Duplicate + CER/NER Metrics */}
      <div className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF]">
        <button
          type="button"
          onClick={() => setDiagOpen((o) => !o)}
          className="flex w-full items-center justify-between px-5 py-3.5 text-left text-sm font-medium text-[#0F172A] hover:bg-slate-50/70"
        >
          <span>Upload Duplicate Check &amp; OCR / NER Accuracy Metrics</span>
          {diagOpen ? <ChevronDown className="h-4 w-4 text-[#64748B]" /> : <ChevronRight className="h-4 w-4 text-[#64748B]" />}
        </button>

        {diagOpen && (
          <div className="grid grid-cols-1 gap-6 border-t border-[#E2E8F0] p-5 lg:grid-cols-2">
            {/* Upload Check */}
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                SHA-256 Duplicate Detection
              </h4>
              <label className="mt-2.5 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-4 text-xs font-medium text-[#475569] transition hover:border-[#2563EB] hover:text-[#2563EB]">
                <Upload className="h-4 w-4" />
                <span>Select a PDF to verify SHA-256 identity</span>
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
                className="mt-2 text-xs font-medium text-[#2563EB] hover:underline"
              >
                Test supplied Hindi duplicate (`statute_contract_source_hi_duplicate.pdf`)
              </button>
              {dupResult && (
                <div className="mt-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#334155]">
                  <div className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    <span>{dupResult.isDuplicate ? 'Duplicate Matched' : 'Unique Document'}</span>
                  </div>
                  <p className="mt-1">{dupResult.message}</p>
                  <p className="mt-1 font-mono text-[11px] text-[#64748B]">SHA-256: {dupResult.sha256.slice(0, 24)}…</p>
                </div>
              )}
            </div>

            {/* CER & NER Table */}
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                OCR CER &amp; Checked NER Evaluation
              </h4>
              <div className="mt-2.5 overflow-x-auto rounded-lg border border-[#E2E8F0]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] text-[#64748B]">
                    <tr>
                      <th className="px-3 py-2 font-medium">Document</th>
                      <th className="px-3 py-2 font-medium">Lang</th>
                      <th className="px-3 py-2 font-medium">Exact CER</th>
                      <th className="px-3 py-2 font-medium">WS-Norm CER</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {diagnostics.cer.map((row) => (
                      <tr key={row.document_id}>
                        <td className="px-3 py-2 font-medium text-[#0F172A]">{row.document_id}</td>
                        <td className="px-3 py-2 uppercase text-[#64748B]">{row.language}</td>
                        <td className="px-3 py-2 font-mono">{row.exact_cer.toFixed(4)}</td>
                        <td className="px-3 py-2 font-mono">{row.ws_norm_cer.toFixed(4)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-xs text-[#475569]">
                NER Sample ({diagnostics.ner.sample_docs} client PDFs, {diagnostics.ner.gold_entities_total} entities):{' '}
                <strong>P={diagnostics.ner.precision.toFixed(3)}</strong> ·{' '}
                <strong>R={diagnostics.ner.recall.toFixed(3)}</strong> ·{' '}
                <strong>F1={diagnostics.ner.f1.toFixed(3)}</strong>
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Source Provenance Slide-Over Drawer */}
      <Drawer
        open={Boolean(activeEntity)}
        onClose={() => setActiveEntity(null)}
        title="Source Provenance"
        subtitle={`${selectedDoc.title} · Page ${selectedDoc.page}`}
      >
        {activeEntity && (
          <div className="space-y-4 text-sm">
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Extracted Span
              </div>
              <div className="mt-1 flex items-center gap-2">
                <span className="rounded-md bg-[#EFF6FF] px-2 py-0.5 text-xs font-semibold text-[#2563EB]">
                  {activeEntity.label}
                </span>
                <span className="font-semibold text-[#0F172A]">{activeEntity.text}</span>
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-3 rounded-xl border border-[#E2E8F0] p-4 text-xs">
              <div>
                <dt className="text-[#64748B]">Document ID</dt>
                <dd className="mt-0.5 font-mono font-medium text-[#0F172A]">{selectedDoc.document_id}</dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Version / Page</dt>
                <dd className="mt-0.5 font-medium text-[#0F172A]">
                  {selectedDoc.version_id} · physical p.{selectedDoc.page}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Character Offsets</dt>
                <dd className="mt-0.5 font-mono font-medium text-[#0F172A]">
                  {activeEntity.offset_start}:{activeEntity.offset_end}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Extractor</dt>
                <dd className="mt-0.5 font-mono font-medium text-[#0F172A]">{activeEntity.method}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[#64748B]">Source Path</dt>
                <dd className="mt-0.5 font-mono text-[11px] text-[#334155]">{selectedDoc.path}</dd>
              </div>
            </dl>

            <div>
              <div className="mb-1.5 text-xs font-semibold text-[#0F172A]">Surrounding Context</div>
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs leading-relaxed text-[#334155]">
                …
                {resolved.text.slice(
                  Math.max(0, activeEntity.offset_start - 110),
                  activeEntity.offset_start
                )}
                <mark className="rounded bg-[#DBEAFE] px-1 py-0.5 font-semibold text-[#1E3A8A]">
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
    </div>
  );
};
