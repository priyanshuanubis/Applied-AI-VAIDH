import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ClipboardCheck, Lock } from 'lucide-react';
import { MatterId, ReplyVersion, SimulationFlags } from '../types/vaidh';
import { getMatterWorkspace, verifyCustomClaimLocal } from '../api/vaidhClient';
import { Drawer } from './Drawer';

interface MatterTabProps {
  matterId: MatterId;
  replyVersion: ReplyVersion;
  onChangeReplyVersion: (v: ReplyVersion) => void;
  simulation: SimulationFlags;
}

const SEMANTIC_ROLES_12 = [
  'ALL',
  'FACT',
  'LEGAL_REFERENCE',
  'LEGAL_INTERPRETATION',
  'DOCUMENT_STATUS',
  'ACTION_ITEM',
  'DECISION',
  'RECOMMENDATION',
  'OPEN_QUESTION',
  'RISK',
  'SCHEDULED_EVENT',
  'DEADLINE',
  'OTHER',
] as const;

export const MatterTab: React.FC<MatterTabProps> = ({
  matterId,
  replyVersion,
  onChangeReplyVersion,
  simulation,
}) => {
  const ws = useMemo(
    () => getMatterWorkspace(matterId, replyVersion, simulation),
    [matterId, replyVersion, simulation]
  );

  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [highlightedTurn, setHighlightedTurn] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [customClaim, setCustomClaim] = useState(
    'The court found that only INR 80,000 was received.'
  );
  const [targetDocId, setTargetDocId] = useState('matter-a-petition');
  const [customResult, setCustomResult] = useState<ReturnType<typeof verifyCustomClaimLocal> | null>(
    null
  );

  useEffect(() => {
    setRoleFilter('ALL');
    setHighlightedTurn(null);
    setCustomResult(null);
  }, [matterId]);

  const jumpToTurn = (turnId: string) => {
    setRoleFilter('ALL');
    setHighlightedTurn(turnId);
    setTimeout(() => {
      document.getElementById(`turn-${turnId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 30);
  };

  if (ws.error) {
    return (
      <div className="mx-auto max-w-4xl rounded-2xl border border-[var(--rose-border)] bg-[var(--rose-soft)] p-5 text-xs text-[var(--rose-text)]">
        <div className="flex items-center gap-2 font-semibold">
          <AlertCircle className="h-4 w-4" />
          <span>
            [{ws.error.code}] {ws.error.step}
          </span>
        </div>
        <p className="mt-1">{ws.error.message}</p>
      </div>
    );
  }

  const c03 = ws.claimChecks.claim_check_results.find((c) => c.claim_id === 'C03');
  const c04 = ws.claimChecks.claim_check_results.find((c) => c.claim_id === 'C04');
  const activeCf = replyVersion === 'v1' ? c03 : c04;

  const filteredTurns = ws.transcript.filter(
    (t) =>
      roleFilter === 'ALL' ||
      t.predicted_role === roleFilter ||
      Boolean(t.roles?.includes(roleFilter))
  );

  const avatarTone = (speaker: string) => {
    if (speaker.includes('Nisha')) return 'bg-blue-600 text-white';
    if (speaker.includes('Meera')) return 'bg-amber-500 text-white';
    return 'bg-emerald-600 text-white';
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Payment Dispute Comparison Cards */}
      {matterId === 'matter-a' ? (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
            <div>
              <h2 className="font-display text-base font-bold text-[var(--ink)]">
                Aster Components vs. Horizon Assemblies — Payment Accounts
              </h2>
              <p className="text-xs text-[var(--muted)]">
                Attributed party assertions · Petition omits payment receipt date (missing)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex rounded-xl bg-[var(--surface-muted)] p-0.5 text-xs">
                {(['v1', 'v2'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => onChangeReplyVersion(v)}
                    className={`rounded-lg px-3 py-1 font-medium transition ${
                      replyVersion === v
                        ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                        : 'text-[var(--muted)]'
                    }`}
                  >
                    {v === 'v1' ? 'Reply v1 (C03 · 28 Mar)' : 'Reply v2 (C04 · 30 Mar)'}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--brand-text)] hover:bg-[var(--brand-soft)]"
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                <span>C01–C09 Claims &amp; Macro-F1</span>
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            {ws.comparisonRows.map((row) => (
              <div
                key={row.field}
                className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--ink)]">{row.field}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      row.disagreement_flag
                        ? 'bg-[var(--amber-soft)] text-[var(--amber-text)]'
                        : 'bg-[var(--emerald-soft)] text-[var(--emerald-text)]'
                    }`}
                  >
                    {row.disagreement_flag ? 'Conflict' : 'Aligned'}
                  </span>
                </div>

                <div className="mt-3 space-y-1.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--muted)]">Petition</span>
                    {row.petition_value === 'missing' ? (
                      <span className="rounded bg-[var(--surface-muted)] px-1.5 py-0.5 font-mono text-[11px] italic text-[var(--muted)]">
                        missing
                      </span>
                    ) : (
                      <span className="tabular font-semibold text-[var(--ink)]">
                        {row.petition_value}
                      </span>
                    )}
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--muted)]">Reply ({replyVersion})</span>
                    <span className="tabular font-semibold text-[var(--ink)]">
                      {row.response_value}
                    </span>
                  </div>
                </div>

                <p className="mt-3 border-t border-[var(--border)] pt-2 text-[11px] text-[var(--muted)]">
                  {row.note}
                </p>
              </div>
            ))}
          </div>

          {activeCf && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-2.5 text-xs">
              <span className="text-[var(--ink-2)]">
                <strong>Counterfactual {activeCf.claim_id} ({replyVersion}):</strong> “{activeCf.claim}”
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                  activeCf.predicted_decision === 'supported'
                    ? 'bg-[var(--emerald-soft)] text-[var(--emerald-text)]'
                    : 'bg-[var(--rose-soft)] text-[var(--rose-text)]'
                }`}
              >
                {activeCf.predicted_decision}
              </span>
            </div>
          )}
        </section>
      ) : (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-display text-base font-bold text-[var(--ink)]">
              <Lock className="h-4 w-4 text-[var(--brand-text)]" />
              <span>Client B · Malabar Trading vs. Coastal Devices</span>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--brand-text)]"
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              <span>C01–C09 Claims &amp; Macro-F1</span>
            </button>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4">
              <div className="text-xs text-[var(--muted)]">Malabar Trading Private Note</div>
              <div className="tabular mt-1 font-display text-xl font-bold text-[var(--ink)]">
                INR {ws.clientB.note.amount_paid.value.toLocaleString()}
              </div>
              <div className="tabular text-xs text-[var(--muted)]">
                {ws.clientB.note.payment_date.value}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4">
              <div className="text-xs text-[var(--muted)]">Coastal Devices Response</div>
              <div className="tabular mt-1 font-display text-xl font-bold text-[var(--ink)]">
                INR {ws.clientB.response.amount_paid.value.toLocaleString()}
              </div>
              <div className="tabular text-xs text-[var(--muted)]">
                {ws.clientB.response.payment_date.value}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Two-Column Chat-Avatar Transcript + Structured Minutes */}
      {matterId === 'matter-a' && ws.minutes && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 shadow-card">
            <span className="text-xs font-semibold text-[var(--ink)]">12 Semantic Roles</span>
            <div className="flex flex-wrap gap-1.5">
              {SEMANTIC_ROLES_12.map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setRoleFilter(role)}
                  className={`rounded-full px-2.5 py-1 text-[10px] font-medium transition ${
                    roleFilter === role
                      ? 'bg-[var(--brand)] text-white'
                      : 'bg-[var(--surface-muted)] text-[var(--ink-2)] hover:text-[var(--ink)]'
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Transcript Column */}
            <div className="flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-card">
              <div className="border-b border-[var(--border)] px-5 py-3 text-xs font-semibold text-[var(--ink)]">
                Meeting Transcript
              </div>
              <div className="h-[540px] space-y-3 overflow-y-auto p-4">
                {filteredTurns.length > 0 ? (
                  filteredTurns.map((t) => (
                    <div
                      id={`turn-${t.turn_id}`}
                      key={t.turn_id}
                      className={`rounded-2xl border p-3.5 transition ${
                        highlightedTurn === t.turn_id
                          ? 'border-[var(--brand)] bg-[var(--brand-soft)]'
                          : 'border-[var(--border)] bg-[var(--bg)]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${avatarTone(
                              t.speaker
                            )}`}
                          >
                            {t.speaker[0]}
                          </span>
                          <span className="text-xs font-semibold text-[var(--ink)]">
                            {t.speaker}
                          </span>
                          <span className="font-mono text-[11px] text-[var(--muted)]">
                            {t.turn_id}
                          </span>
                        </div>
                        <span className="rounded-md bg-[var(--surface)] px-2 py-0.5 font-mono text-[10px] text-[var(--muted)] ring-1 ring-[var(--border)]">
                          {(t.roles && t.roles.length > 0 ? t.roles : [t.predicted_role]).join(' · ')}
                        </span>
                      </div>
                      <p className="mt-2 font-legal text-[14.5px] leading-relaxed text-[var(--ink-2)]">
                        {t.text}
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="py-12 text-center text-xs text-[var(--muted)]">
                    No turns matched role <span className="font-mono">{roleFilter}</span>.
                  </div>
                )}
              </div>
            </div>

            {/* Structured Minutes Column */}
            <div className="flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-card">
              <div className="border-b border-[var(--border)] px-5 py-3 text-xs font-semibold text-[var(--ink)]">
                Structured Meeting Minutes (Click any turn ID to inspect)
              </div>
              <div className="h-[540px] space-y-5 overflow-y-auto p-5 text-xs">
                <div>
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Decisions
                  </div>
                  <div className="space-y-2">
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {ws.minutes.decisions.map((d: any) => (
                      <div
                        key={d.span_id}
                        className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3"
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              d.status === 'held_or_rejected'
                                ? 'bg-[var(--amber-soft)] text-[var(--amber-text)]'
                                : 'bg-[var(--emerald-soft)] text-[var(--emerald-text)]'
                            }`}
                          >
                            {d.status}
                          </span>
                          <button
                            type="button"
                            onClick={() => jumpToTurn(d.turn_id)}
                            className="font-mono font-semibold text-[var(--brand-text)] hover:underline"
                          >
                            {d.turn_id}
                          </button>
                        </div>
                        <p className="mt-1.5 font-legal text-[14px] text-[var(--ink)]">{d.quote}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Pending Actions
                  </div>
                  <div className="space-y-2">
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {ws.minutes.pending_actions.map((a: any) => (
                      <div key={a.span_id} className="rounded-xl border border-[var(--border)] p-3">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-legal text-[14px] font-medium text-[var(--ink)]">
                            {a.action}
                          </span>
                          <button
                            type="button"
                            onClick={() => jumpToTurn(a.turn_id)}
                            className="shrink-0 font-mono font-semibold text-[var(--brand-text)] hover:underline"
                          >
                            {a.turn_id}
                          </button>
                        </div>
                        <div className="tabular mt-2 flex flex-wrap gap-2 text-[11px]">
                          <span className="rounded-md bg-[var(--surface-muted)] px-2 py-0.5 text-[var(--ink-2)]">
                            Owner: <strong>{a.assignee}</strong>
                          </span>
                          <span className="rounded-md bg-[var(--surface-muted)] px-2 py-0.5 text-[var(--ink-2)]">
                            Due: <strong>{a.deadline}</strong>
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--bg)] p-3.5">
                  <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Tentative Suggestions (Not Active Actions)
                  </div>
                  <div className="space-y-1.5 text-[var(--muted)]">
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {ws.minutes.tentative_suggestions_not_actions.map((t: any) => (
                      <div key={t.span_id} className="flex items-start justify-between gap-2">
                        <span className="font-legal text-[13.5px]">{t.quote}</span>
                        <button
                          type="button"
                          onClick={() => jumpToTurn(t.turn_id)}
                          className="shrink-0 font-mono text-[var(--brand-text)] hover:underline"
                        >
                          {t.turn_id}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Facts, Documents, Deadlines &amp; Risks
                  </div>
                  <div className="space-y-1.5 text-[var(--ink-2)]">
                    {[
                      ...ws.minutes.relevant_statements,
                      ...ws.minutes.required_documents_and_gaps,
                      ...ws.minutes.deadlines_and_events,
                      ...ws.minutes.risks,
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    ].map((item: any) => (
                      <div key={item.span_id} className="flex items-start justify-between gap-2">
                        <span className="font-legal text-[13.5px]">• {item.quote}</span>
                        <button
                          type="button"
                          onClick={() => jumpToTurn(item.turn_id)}
                          className="shrink-0 font-mono text-[var(--brand-text)] hover:underline"
                        >
                          {item.turn_id}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Drawer: C01-C09 & Macro-F1 */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Claim Checks (C01–C09) & Meeting Macro-F1"
        subtitle={`Accuracy ${(ws.claimChecks.metrics.accuracy * 100).toFixed(0)}% · Macro-F1 ${ws.meetingEval.initial_public_eval.macro_f1.toFixed(4)} → ${ws.meetingEval.finetuned_public_eval.macro_f1.toFixed(4)}`}
      >
        <div className="space-y-6 text-xs">
          <div className="space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
            <div className="font-semibold text-[var(--ink)]">Interactive Claim Verification</div>
            <select
              value={targetDocId}
              onChange={(e) => setTargetDocId(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-[var(--ink)]"
            >
              <option value="matter-a-petition">Aster Components · Petition</option>
              <option value="matter-a-response">Horizon Assemblies · Reply</option>
              <option value="matter-b-note">Malabar Trading · Private Note (Client B)</option>
            </select>
            <input
              type="text"
              value={customClaim}
              onChange={(e) => setCustomClaim(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-[var(--ink)]"
            />
            <button
              type="button"
              onClick={() =>
                setCustomResult(
                  verifyCustomClaimLocal(
                    customClaim,
                    matterId,
                    targetDocId,
                    targetDocId === 'matter-a-petition'
                      ? 'The petitioner says it has received only INR 80,000.'
                      : 'It states that INR 480,000 was paid on 30 March 2026.'
                  )
                )
              }
              className="rounded-xl bg-[var(--brand)] px-4 py-1.5 font-semibold text-white"
            >
              Verify Claim
            </button>
            {customResult && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
                <strong className="font-mono text-[var(--ink)]">{customResult.decision}</strong> ·{' '}
                {customResult.reason}
              </div>
            )}
          </div>

          <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
            <table className="w-full text-left">
              <thead className="bg-[var(--bg)] text-[var(--muted)]">
                <tr>
                  <th className="px-3 py-2">ID</th>
                  <th className="px-3 py-2">Decision</th>
                  <th className="px-3 py-2">Reference Basis</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {ws.claimChecks.claim_check_results.map((c) => (
                  <tr key={c.claim_id}>
                    <td className="px-3 py-2 font-mono font-semibold">{c.claim_id}</td>
                    <td className="px-3 py-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          c.predicted_decision === 'supported'
                            ? 'bg-[var(--emerald-soft)] text-[var(--emerald-text)]'
                            : 'bg-[var(--rose-soft)] text-[var(--rose-text)]'
                        }`}
                      >
                        {c.predicted_decision}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-[var(--muted)]">{c.reference_status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
            <table className="tabular w-full text-left font-mono">
              <thead className="bg-[var(--bg)] font-sans text-[var(--muted)]">
                <tr>
                  <th className="px-3 py-2">Role</th>
                  <th className="px-3 py-2">Initial F1</th>
                  <th className="px-3 py-2">Fine-Tuned F1</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {ws.meetingEval.initial_public_eval.per_class.map((ir: any, idx: number) => {
                  const fr = ws.meetingEval.finetuned_public_eval.per_class[idx];
                  return (
                    <tr key={ir.id}>
                      <td className="px-3 py-1.5 font-sans text-[var(--ink)]">{ir.label}</td>
                      <td className="px-3 py-1.5 text-[var(--muted)]">{ir.f1.toFixed(3)}</td>
                      <td className="px-3 py-1.5 font-semibold text-[var(--brand-text)]">
                        {fr.f1.toFixed(3)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </Drawer>
    </div>
  );
};
