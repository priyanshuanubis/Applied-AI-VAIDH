import React, { useEffect, useMemo, useState } from 'react';
import { Upload, CheckCircle2, AlertCircle, ChevronDown } from 'lucide-react';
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

function friendlyDocumentTitle(doc: DocumentRecord): string {
  if (doc.document_id === 'statute-contract-extract-source')
    return `Indian Contract Act, 1872 · Page ${doc.page}`;
  if (doc.document_id === 'statute-contract-source-hi')
    return `Indian Contract Act (Hindi) · Page ${doc.page}`;
  if (doc.document_id === 'controlled-ocr-en') return 'Synthetic English Scan · OCR Sample';
  if (doc.document_id === 'controlled-ocr-hi') return 'Synthetic Hindi Scan · OCR Sample';
  if (doc.document_id === 'matter-a-petition') return 'Aster Components · Petition';
  if (doc.document_id === 'matter-a-response' && doc.version_id === 'v1')
    return 'Horizon Assemblies · Reply v1 (28 Mar)';
  if (doc.document_id === 'matter-a-response' && doc.version_id === 'v2')
    return 'Horizon Assemblies · Reply v2 (30 Mar)';
  if (doc.document_id === 'matter-b-note') return 'Malabar Trading · Private Note';
  if (doc.document_id === 'matter-b-response') return 'Coastal Devices · Response';
  return `${doc.title} · p.${doc.page}`;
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

  // Strict client isolation: clear per-matter selections & upload diagnostics on matter switch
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
        return 'underline decoration-emerald-500/80 decoration-2 underline-offset-4 bg-emerald-500/10 hover:bg-emerald-500/20';
      case 'DATE':
        return 'underline decoration-indigo-500/80 decoration-2 underline-offset-4 bg-indigo-500/10 hover:bg-indigo-500/20';
      case 'LAW_REFERENCE':
        return 'underline decoration-amber-500/85 decoration-2 underline-offset-4 bg-amber-500/10 hover:bg-amber-500/20';
      case 'NEGATION':
        return 'underline decoration-rose-500/85 decoration-2 underline-offset-4 bg-rose-500/10 hover:bg-rose-500/20';
      default:
        return 'underline decoration-slate-400/65 decoration-1 underline-offset-4 hover:bg-slate-500/15';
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
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Minimal Floating Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--panel)] px-4 py-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <div className="relative flex min-w-0 max-w-full items-center">
            <select
              aria-label="Select document"
              value={`${selectedDoc.document_id}:${selectedDoc.version_id}`}
              onChange={(e) => {
                setSelectedKey(e.target.value);
                setActiveEntity(null);
                setZoom(100);
              }}
              className="min-w-0 max-w-full cursor-pointer appearance-none truncate rounded-lg py-1 pl-1 pr-6 text-[13px] font-medium text-[var(--ink)] focus:outline-none"
            >
              {docs.map((d) => (
                <option
                  key={`${d.document_id}:${d.version_id}`}
                  value={`${d.document_id}:${d.version_id}`}
                  className="bg-[var(--panel)] text-[var(--ink)]"
                >
                  {friendlyDocumentTitle(d)}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-1 h-3.5 w-3.5 text-[var(--muted)]" />
          </div>

          <div className="inline-flex shrink-0 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-0.5 text-[11px]">
            {(['auto', 'native', 'ocr'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-md px-2.5 py-0.5 uppercase tracking-wide transition ${
                  mode === m
                    ? 'bg-[var(--panel-alt)] font-semibold text-[var(--ink)]'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          {showNewerNotice && (
            <span className="whitespace-nowrap text-[11px] font-medium text-[var(--amber-text)]">
              Stale v1 link · v2 active
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-4 text-xs text-[var(--muted)]">
          <div className="tabular flex items-center gap-1 font-mono">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(70, z - 15))}
              aria-label="Zoom out"
              className="rounded px-1.5 py-0.5 hover:bg-[var(--panel-alt)] hover:text-[var(--ink)]"
            >
              −
            </button>
            <span className="min-w-[38px] text-center">{zoom}%</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(180, z + 15))}
              aria-label="Zoom in"
              className="rounded px-1.5 py-0.5 hover:bg-[var(--panel-alt)] hover:text-[var(--ink)]"
            >
              +
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setActiveEntity(null);
              setDrawerOpen(true);
            }}
            className="whitespace-nowrap text-xs font-medium text-[var(--accent-text)] transition hover:underline"
          >
            Provenance &amp; Metrics
          </button>
        </div>
      </div>

      {/* Borderless 50/50 Split Reader */}
      {resolved.error ? (
        <div className="mx-auto flex max-w-4xl items-start gap-3 rounded-xl border border-[var(--rose-border)] bg-[var(--rose-soft)] p-5 text-sm text-[var(--rose-text)]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <div className="font-mono text-xs font-semibold">
              [{resolved.error.code}] {resolved.error.step}
            </div>
            <p className="mt-1 text-xs opacity-90">{resolved.error.message}</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          {/* Left: High-Contrast Original Page Sheet (block + mx-auto avoids left-edge clip on zoom) */}
          <div className="h-[580px] overflow-auto rounded-xl border border-[var(--border)] bg-[var(--panel-alt)] p-5">
            <img
              src={selectedDoc.preview_url}
              alt={friendlyDocumentTitle(selectedDoc)}
              style={{ width: `${zoom}%` }}
              className="mx-auto block max-w-none rounded-md bg-white object-contain shadow-lg ring-1 ring-black/10"
            />
          </div>

          {/* Right: Spacious Editorial Serif Reading Pane */}
          <div className="h-[580px] overflow-y-auto px-1 py-1 lg:px-3">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--muted)]">
              <span>{resolved.note}</span>
              <span className="font-mono tabular">method: {resolved.methodUsed}</span>
            </div>

            <div className="max-w-prose font-serif text-[16px] leading-[1.9] text-[var(--ink-body)] whitespace-pre-wrap">
              {segments.map((seg, i) =>
                seg.entity ? (
                  <button
                    key={`${seg.start}-${i}`}
                    type="button"
                    onClick={() => {
                      setActiveEntity(seg.entity!);
                      setDrawerOpen(true);
                    }}
                    className={`inline cursor-pointer rounded-sm px-0.5 text-left text-[var(--ink)] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${highlightTone(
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

      {/* Slide-Over Provenance & Metrics Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Provenance & OCR / NER Metrics"
        subtitle={friendlyDocumentTitle(selectedDoc)}
      >
        <div className="space-y-7 text-xs">
          {activeEntity && (
            <div className="space-y-4 border-b border-[var(--border)] pb-6">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--accent-text)]">
                  {activeEntity.label}
                </div>
                <div className="mt-1 font-serif text-lg text-[var(--ink)]">
                  {activeEntity.text}
                </div>
              </div>

              <dl className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4">
                <div>
                  <dt className="text-[var(--muted)]">Character Offsets</dt>
                  <dd className="tabular mt-0.5 font-mono font-medium text-[var(--accent-text)]">
                    {activeEntity.offset_start}:{activeEntity.offset_end}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--muted)]">Physical Page</dt>
                  <dd className="tabular mt-0.5 font-mono text-[var(--ink)]">
                    p.{selectedDoc.page} ({selectedDoc.version_id})
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-[var(--muted)]">Document ID &amp; Path</dt>
                  <dd className="mt-0.5 font-mono text-[11px] text-[var(--ink-body)] break-all">
                    {selectedDoc.document_id} · {selectedDoc.path}
                  </dd>
                </div>
              </dl>

              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 font-serif text-[14px] leading-relaxed text-[var(--muted)]">
                …
                {resolved.text.slice(
                  Math.max(0, activeEntity.offset_start - 100),
                  activeEntity.offset_start
                )}
                <mark className="rounded bg-[var(--accent-soft)] px-1 text-[var(--ink)]">
                  {activeEntity.text}
                </mark>
                {resolved.text.slice(
                  activeEntity.offset_end,
                  Math.min(resolved.text.length, activeEntity.offset_end + 100)
                )}
                …
              </div>
            </div>
          )}

          {/* SHA-256 Duplicate Check */}
          <div className="space-y-3 border-b border-[var(--border)] pb-6">
            <div className="font-semibold text-[var(--ink)]">SHA-256 Duplicate Identity</div>
            <div className="tabular rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-[11px] text-[var(--muted)] break-all">
              {selectedDoc.sha256}
            </div>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--bg)] px-4 py-3 font-medium text-[var(--muted)] transition hover:border-indigo-500/50 hover:text-[var(--ink)]">
              <Upload className="h-3.5 w-3.5" />
              <span>Verify PDF upload against SHA-256 index</span>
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
              className="font-medium text-[var(--accent-text)] hover:underline"
            >
              Test supplied Hindi duplicate (`statute_contract_source_hi_duplicate.pdf`)
            </button>

            {uploadError && (
              <div className="rounded-xl border border-[var(--rose-border)] bg-[var(--rose-soft)] p-3 text-[var(--rose-text)]">
                {uploadError}
              </div>
            )}

            {dupResult && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-[var(--ink-body)]">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--ink)]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--emerald-text)]" />
                  <span>{dupResult.isDuplicate ? 'Duplicate Matched' : 'Unique Document'}</span>
                </div>
                <p className="mt-1">{dupResult.message}</p>
              </div>
            )}
          </div>

          {/* OCR CER & NER */}
          <div className="space-y-3">
            <div className="font-semibold text-[var(--ink)]">OCR CER &amp; NER P / R / F1</div>
            <div className="overflow-x-auto">
              <table className="tabular w-full text-left">
                <thead className="border-b border-[var(--border)] text-[var(--muted)]">
                  <tr>
                    <th className="py-2 font-medium">Document</th>
                    <th className="py-2 font-medium">Exact CER</th>
                    <th className="py-2 font-medium">WS-Norm</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)] font-mono">
                  {diagnostics.cer.map((row) => (
                    <tr key={row.document_id}>
                      <td className="py-2 font-sans text-[var(--ink)]">{row.document_id}</td>
                      <td className="py-2">{row.exact_cer.toFixed(4)}</td>
                      <td className="py-2">{row.ws_norm_cer.toFixed(4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="tabular rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-[11px] text-[var(--muted)]">
              NER ({diagnostics.ner.sample_docs} PDFs · {diagnostics.ner.gold_entities_total} spans):{' '}
              P={diagnostics.ner.precision.toFixed(3)} · R={diagnostics.ner.recall.toFixed(3)} · F1=
              {diagnostics.ner.f1.toFixed(3)}
            </div>
          </div>
        </div>
      </Drawer>
    </div>
  );
};
