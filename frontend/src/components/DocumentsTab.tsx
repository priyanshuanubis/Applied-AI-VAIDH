import React, { useEffect, useMemo, useState } from 'react';
import { Upload, CheckCircle2, AlertCircle, ZoomIn, ZoomOut, ShieldCheck } from 'lucide-react';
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

function shortPillLabel(doc: DocumentRecord): string {
  if (doc.document_id === 'statute-contract-extract-source') return 'Contract Act p.31';
  if (doc.document_id === 'statute-contract-source-hi') return 'Contract Act HI p.2';
  if (doc.document_id === 'controlled-ocr-en') return 'OCR Scan (EN)';
  if (doc.document_id === 'controlled-ocr-hi') return 'OCR Scan (HI)';
  if (doc.document_id === 'matter-a-petition') return 'Client A · Petition';
  if (doc.document_id === 'matter-a-response' && doc.version_id === 'v1') return 'Reply v1 (28 Mar)';
  if (doc.document_id === 'matter-a-response' && doc.version_id === 'v2') return 'Reply v2 (30 Mar)';
  if (doc.document_id === 'matter-b-note') return 'Client B · Note';
  if (doc.document_id === 'matter-b-response') return 'Client B · Reply';
  return doc.title;
}

function fullDocTitle(doc: DocumentRecord): string {
  if (doc.document_id === 'statute-contract-extract-source') return 'Indian Contract Act, 1872 · Page 31';
  if (doc.document_id === 'statute-contract-source-hi') return 'Indian Contract Act (Hindi) · Page 2';
  if (doc.document_id === 'controlled-ocr-en') return 'Controlled English Scan · Synthetic OCR';
  if (doc.document_id === 'controlled-ocr-hi') return 'Controlled Hindi Scan · Synthetic OCR';
  if (doc.document_id === 'matter-a-petition') return 'Aster Components · Petition';
  if (doc.document_id === 'matter-a-response' && doc.version_id === 'v1') return 'Horizon Assemblies · Original Reply (v1)';
  if (doc.document_id === 'matter-a-response' && doc.version_id === 'v2') return 'Horizon Assemblies · Corrected Reply (v2)';
  if (doc.document_id === 'matter-b-note') return 'Malabar Trading · Private Note';
  if (doc.document_id === 'matter-b-response') return 'Coastal Devices · Response';
  return doc.title;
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
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dupResult, setDupResult] = useState<{
    sha256: string;
    isDuplicate: boolean;
    canonicalDocId: string | null;
    message: string;
  } | null>(null);

  useEffect(() => {
    setSelectedKey('');
    setActiveEntity(null);
    setDupResult(null);
    setUploadError(null);
    setZoom(100);
  }, [matterId]);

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

  const highlightTone = (label: string) => {
    switch (label) {
      case 'AMOUNT':
        return 'bg-[var(--emerald-soft)] text-[var(--emerald-text)] border-b-2 border-emerald-500';
      case 'DATE':
        return 'bg-[var(--brand-soft)] text-[var(--brand-text)] border-b-2 border-blue-500';
      case 'LAW_REFERENCE':
        return 'bg-[var(--amber-soft)] text-[var(--amber-text)] border-b-2 border-amber-500';
      case 'NEGATION':
        return 'bg-[var(--rose-soft)] text-[var(--rose-text)] border-b-2 border-rose-500';
      default:
        return 'bg-[var(--surface-muted)] text-[var(--ink)] border-b border-slate-400';
    }
  };

  const showNewerNotice =
    matterId === 'matter-a' &&
    selectedDoc.document_id === 'matter-a-response' &&
    selectedDoc.version_id === 'v1' &&
    replyVersion === 'v2';

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    setUploadError(null);
    setDupResult(null);
    if (!f) return;
    if (f.size === 0) {
      setUploadError('[INVALID_UPLOAD] Selected file is empty (0 bytes).');
      return;
    }
    const header = new Uint8Array(await f.slice(0, 8).arrayBuffer());
    const ascii = String.fromCharCode(...header).trimStart();
    if (!ascii.startsWith('%PDF')) {
      setUploadError(`[INVALID_PDF_FORMAT] '${f.name}' is missing a valid %PDF header.`);
      return;
    }
    setDupResult(await sha256HexFromFile(f));
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Document Pill Strip + Controls */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-card">
        <div className="flex flex-wrap items-center gap-1.5">
          {docs.map((d) => {
            const key = `${d.document_id}:${d.version_id}`;
            const active = key === `${selectedDoc.document_id}:${selectedDoc.version_id}`;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setSelectedKey(key);
                  setActiveEntity(null);
                  setZoom(100);
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'bg-[var(--brand)] text-white shadow-sm'
                    : 'bg-[var(--surface-muted)] text-[var(--ink-2)] hover:text-[var(--ink)]'
                }`}
              >
                {shortPillLabel(d)}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-semibold text-[var(--ink)]">
              {fullDocTitle(selectedDoc)}
            </span>
            {showNewerNotice && (
              <span className="rounded-full border border-[var(--amber-border)] bg-[var(--amber-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--amber-text)]">
                Old v1 citation · v2 corrected copy active
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-xl bg-[var(--surface-muted)] p-0.5 text-xs">
              {(['auto', 'native', 'ocr'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`rounded-lg px-2.5 py-1 font-medium capitalize transition ${
                    mode === m
                      ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                      : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setActiveEntity(null);
                setDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--brand-text)] transition hover:bg-[var(--brand-soft)]"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Provenance &amp; CER</span>
            </button>
          </div>
        </div>
      </div>

      {/* 50/50 Split Document & Reading View */}
      {resolved.error ? (
        <div className="flex items-start gap-3 rounded-2xl border border-[var(--rose-border)] bg-[var(--rose-soft)] p-5 text-sm text-[var(--rose-text)]">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <div className="font-mono text-xs font-semibold">
              [{resolved.error.code}] {resolved.error.step}
            </div>
            <p className="mt-1 text-xs">{resolved.error.message}</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Left: Soft Stage PDF Page Preview */}
          <div className="flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-card">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2.5 text-xs">
              <span className="font-medium text-[var(--muted)]">
                Original Scan · Page {selectedDoc.page}
              </span>
              <div className="tabular flex items-center gap-1 font-mono text-[var(--ink-2)]">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(70, z - 15))}
                  aria-label="Zoom out"
                  className="rounded-md p-1 hover:bg-[var(--surface-muted)]"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[40px] text-center">{zoom}%</span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(180, z + 15))}
                  aria-label="Zoom in"
                  className="rounded-md p-1 hover:bg-[var(--surface-muted)]"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="h-[560px] overflow-auto bg-[var(--surface-muted)] p-5">
              <img
                src={`${import.meta.env.BASE_URL}${selectedDoc.preview_url.replace(/^\//, '')}`}
                alt={fullDocTitle(selectedDoc)}
                style={zoom === 100 ? undefined : { width: `${zoom}%`, maxWidth: 'none' }}
                className={`mx-auto block rounded-lg bg-white object-contain shadow-md ring-1 ring-black/5 ${
                  zoom === 100 ? 'h-auto w-full max-w-full' : ''
                }`}
              />
            </div>
          </div>

          {/* Right: Readable Legal Text Card */}
          <div className="flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-2.5 text-[11px]">
              <span className="text-[var(--muted)]">{resolved.note}</span>
              <div className="flex items-center gap-2 font-medium">
                <span className="text-[var(--emerald-text)]">■ Amount</span>
                <span className="text-[var(--brand-text)]">■ Date</span>
                <span className="text-[var(--amber-text)]">■ Statute</span>
                <span className="text-[var(--rose-text)]">■ Not</span>
              </div>
            </div>

            <div className="h-[560px] overflow-y-auto px-6 py-5">
              <div className="font-legal text-[16px] leading-[1.85] text-[var(--ink)] whitespace-pre-wrap">
                {segments.map((seg, i) =>
                  seg.entity ? (
                    <button
                      key={`${seg.start}-${i}`}
                      type="button"
                      onClick={() => {
                        setActiveEntity(seg.entity!);
                        setDrawerOpen(true);
                      }}
                      className={`inline cursor-pointer rounded px-1 py-0.5 font-sans text-[14px] font-medium transition hover:opacity-85 ${highlightTone(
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

      {/* Drawer: Source Provenance, Duplicate Upload & CER/NER */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Source Provenance & Audit Metrics"
        subtitle={fullDocTitle(selectedDoc)}
      >
        <div className="space-y-6 text-xs">
          {activeEntity && (
            <div className="space-y-3 rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-soft)] p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--brand-text)]">
                {activeEntity.label}
              </div>
              <div className="font-legal text-lg font-semibold text-[var(--ink)]">
                {activeEntity.text}
              </div>
              <div className="tabular font-mono text-[11px] text-[var(--ink-2)]">
                Offsets {activeEntity.offset_start}:{activeEntity.offset_end} · Page {selectedDoc.page}{' '}
                ({selectedDoc.version_id})
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 font-legal text-[14px] leading-relaxed text-[var(--ink-2)]">
                …
                {resolved.text.slice(
                  Math.max(0, activeEntity.offset_start - 90),
                  activeEntity.offset_start
                )}
                <mark className="rounded bg-[var(--brand-soft)] px-1 font-semibold text-[var(--brand-text)]">
                  {activeEntity.text}
                </mark>
                {resolved.text.slice(
                  activeEntity.offset_end,
                  Math.min(resolved.text.length, activeEntity.offset_end + 90)
                )}
                …
              </div>
            </div>
          )}

          {/* Duplicate Check */}
          <div className="space-y-3">
            <div className="font-semibold text-[var(--ink)]">SHA-256 Duplicate Detection</div>
            <div className="tabular rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-[11px] text-[var(--muted)] break-all">
              {selectedDoc.sha256}
            </div>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--bg)] px-4 py-3 font-medium text-[var(--ink-2)] transition hover:border-[var(--brand)] hover:text-[var(--brand-text)]">
              <Upload className="h-4 w-4" />
              <span>Upload a PDF to verify duplicate identity</span>
              <input type="file" accept=".pdf" onChange={handleFileUpload} className="hidden" />
            </label>
            <button
              type="button"
              onClick={() => {
                setUploadError(null);
                setDupResult({
                  sha256: diagnostics.duplicateExample.uploaded_sha256,
                  isDuplicate: diagnostics.duplicateExample.is_duplicate,
                  canonicalDocId: diagnostics.duplicateExample.canonical_document_id,
                  message: diagnostics.duplicateExample.message,
                });
              }}
              className="font-medium text-[var(--brand-text)] hover:underline"
            >
              Test supplied Hindi duplicate (statute_contract_source_hi_duplicate.pdf)
            </button>

            {uploadError && (
              <div className="rounded-xl border border-[var(--rose-border)] bg-[var(--rose-soft)] p-3 text-[var(--rose-text)]">
                {uploadError}
              </div>
            )}

            {dupResult && (
              <div className="rounded-xl border border-[var(--emerald-border)] bg-[var(--emerald-soft)] p-3 text-[var(--ink)]">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--emerald-text)]">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{dupResult.isDuplicate ? 'Duplicate Matched' : 'Unique Document'}</span>
                </div>
                <p className="mt-1 text-xs">{dupResult.message}</p>
              </div>
            )}
          </div>

          {/* OCR CER & NER */}
          <div className="space-y-3 border-t border-[var(--border)] pt-5">
            <div className="font-semibold text-[var(--ink)]">OCR CER &amp; NER Accuracy</div>
            <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
              <table className="tabular w-full text-left">
                <thead className="bg-[var(--bg)] text-[var(--muted)]">
                  <tr>
                    <th className="px-3 py-2 font-medium">Document</th>
                    <th className="px-3 py-2 font-medium">Exact CER</th>
                    <th className="px-3 py-2 font-medium">WS-Norm</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)] font-mono">
                  {diagnostics.cer.map((row) => (
                    <tr key={row.document_id}>
                      <td className="px-3 py-2 font-sans text-[var(--ink)]">{row.document_id}</td>
                      <td className="px-3 py-2">{row.exact_cer.toFixed(4)}</td>
                      <td className="px-3 py-2">{row.ws_norm_cer.toFixed(4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="tabular rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-[11px] text-[var(--ink-2)]">
              NER ({diagnostics.ner.sample_docs} client PDFs · {diagnostics.ner.gold_entities_total}{' '}
              entities): Precision {diagnostics.ner.precision.toFixed(3)} · Recall{' '}
              {diagnostics.ner.recall.toFixed(3)} · F1 {diagnostics.ner.f1.toFixed(3)}
            </div>
          </div>
        </div>
      </Drawer>
    </div>
  );
};
