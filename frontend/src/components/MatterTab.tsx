import React, { useEffect, useMemo, useState } from 'react';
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

  // Strict client isolation: clear transient states on matter switch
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
      <div className="mx-auto max-w-4xl rounded-xl border border-[var(--rose-border)] bg-[var(--rose-soft)] p-5 text-xs text-[var(--rose-text)]">
        <span className="font-mono font-semibold">[{ws.error.code}]</span> {ws.error.message}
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

  return (
    <div className="mx-auto max-w-6xl space-y-10">
      {/* Side-by-Side Petition vs. Reply Ledger */}
      {matterId === 'matter-a' ? (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-sm font-semibold text-[var(--ink)]">
              Petition vs. Reply Payment Ledger
            </h2>

            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--bg)] p-0.5">
                {(['v1', 'v2'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => onChangeReplyVersion(v)}
                    className={`whitespace-nowrap rounded-md px-2.5 py-1 font-medium transition ${
                      replyVersion === v
                        ? 'bg-[var(--panel-alt)] text-[var(--ink)]'
                        : 'text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {v === 'v1' ? 'C03 · v1' : 'C04 · v2'}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="whitespace-nowrap font-medium text-[var(--accent-text)] hover:underline"
              >
                C01–C09 &amp; Model Diffs
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-[13px]">
              <thead className="border-b border-[var(--border)] text-xs text-[var(--muted)]">
                <tr>
                  <th className="py-2.5 pr-4 font-medium">Field</th>
                  <th className="py-2.5 px-4 font-medium">Petition</th>
                  <th className="py-2.5 px-4 font-medium">Reply ({replyVersion})</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 pl-4 font-medium">Attribution Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {ws.comparisonRows.map((row) => (
                  <tr key={row.field}>
                    <td className="py-3 pr-4 font-medium text-[var(--ink)]">{row.field}</td>
                    <td className="tabular py-3 px-4 font-mono">
                      {row.petition_value === 'missing' ? (
                        <span className="italic text-[var(--muted)] opacity-80">missing</span>
                      ) : (
                        <span className="text-[var(--ink)]">{row.petition_value}</span>
                      )}
                    </td>
                    <td className="tabular py-3 px-4 font-mono text-[var(--ink)]">
                      {row.response_value}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span
                        className={
                          row.disagreement_flag
                            ? 'font-medium text-[var(--amber-text)]'
                            : 'text-[var(--emerald-text)]'
                        }
                      >
                        {row.disagreement_flag ? 'Conflict' : 'Aligned'}
                      </span>
                    </td>
                    <td className="py-3 pl-4 text-xs text-[var(--muted)]">{row.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {activeCf && (
            <div className="mt-4 border-t border-[var(--border)] pt-3 text-xs text-[var(--muted)]">
              Counterfactual {activeCf.claim_id} ({replyVersion}): “{activeCf.claim}” →{' '}
              <span
                className={`font-mono font-medium ${
                  activeCf.predicted_decision === 'supported'
                    ? 'text-[var(--emerald-text)]'
                    : 'text-[var(--rose-text)]'
                }`}
              >
                {activeCf.predicted_decision}
              </span>
            </div>
          )}
        </section>
      ) : (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--ink)]">
              Client B · Malabar Trading vs. Coastal Devices
            </h2>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="text-xs font-medium text-[var(--accent-text)] hover:underline"
            >
              C01–C09 &amp; Model Diffs
            </button>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div>
              <div className="text-xs text-[var(--muted)]">Malabar Trading Private Note</div>
              <div className="tabular mt-1 font-mono text-lg font-semibold text-[var(--ink)]">
                INR {ws.clientB.note.amount_paid.value.toLocaleString()}
              </div>
              <div className="tabular font-mono text-xs text-[var(--muted)]">
                {ws.clientB.note.payment_date.value}
              </div>
            </div>
            <div>
              <div className="text-xs text-[var(--muted)]">Coastal Devices Response</div>
              <div className="tabular mt-1 font-mono text-lg font-semibold text-[var(--ink)]">
                INR {ws.clientB.response.amount_paid.value.toLocaleString()}
              </div>
              <div className="tabular font-mono text-xs text-[var(--muted)]">
                {ws.clientB.response.payment_date.value}
              </div>
            </div>
          </div>
          <p className="mt-4 text-xs text-[var(--muted)]">
            Client A records, A-CEDAR-741, and preparation minutes remain isolated and hidden.
          </p>
        </section>
      )}

      {/* Two-Column Meeting Transcript & Structured Minutes */}
      {matterId === 'matter-a' && ws.minutes && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-[var(--ink)]">
              Preparation Meeting &amp; Minutes
            </h2>
            <div className="flex flex-wrap gap-1">
              {SEMANTIC_ROLES_12.map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setRoleFilter(role)}
                  className={`rounded-md px-2 py-0.5 text-[10px] transition ${
                    roleFilter === role
                      ? 'bg-indigo-600 font-medium text-white'
                      : 'text-[var(--muted)] hover:bg-[var(--panel)] hover:text-[var(--ink)]'
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Transcript */}
            <div className="h-[560px] divide-y divide-[var(--border)] overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--panel)] px-5">
              {filteredTurns.length > 0 ? (
                filteredTurns.map((t) => (
                  <div
                    id={`turn-${t.turn_id}`}
                    key={t.turn_id}
                    className={`py-4 transition ${
                      highlightedTurn === t.turn_id
                        ? '-mx-2 rounded-lg bg-[var(--accent-soft)] px-2 ring-1 ring-indigo-500/35'
                        : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[var(--ink)]">
                        <span className="tabular font-mono text-[var(--accent-text)]">
                          {t.turn_id}
                        </span>{' '}
                        · {t.speaker}
                      </span>
                      <span className="font-mono text-[10px] text-[var(--muted)]">
                        {(t.roles && t.roles.length > 0 ? t.roles : [t.predicted_role]).join(', ')}
                      </span>
                    </div>
                    <p className="mt-1.5 font-serif text-[14.5px] leading-[1.75] text-[var(--ink-body)]">
                      {t.text}
                    </p>
                  </div>
                ))
              ) : (
                <div className="py-10 text-center text-xs text-[var(--muted)]">
                  No turns classified under <span className="font-mono">{roleFilter}</span> in{' '}
                  <code>client_a_meeting.txt</code>.
                </div>
              )}
            </div>

            {/* Structured Minutes */}
            <div className="h-[560px] space-y-6 overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-6 text-xs">
              <div>
                <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Decisions
                </div>
                <div className="space-y-3">
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {ws.minutes.decisions.map((d: any) => (
                    <div key={d.span_id} className="flex items-start justify-between gap-3">
                      <p className="font-serif text-[14px] leading-relaxed text-[var(--ink-body)]">
                        <span className="mr-1.5 font-sans text-[11px] font-medium text-[var(--amber-text)]">
                          [{d.status}]
                        </span>
                        {d.quote}
                      </p>
                      <button
                        type="button"
                        onClick={() => jumpToTurn(d.turn_id)}
                        className="tabular shrink-0 font-mono text-[11px] text-[var(--accent-text)] hover:underline"
                      >
                        {d.turn_id}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-[var(--border)] pt-5">
                <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Pending Actions
                </div>
                <div className="space-y-3">
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {ws.minutes.pending_actions.map((a: any) => (
                    <div key={a.span_id} className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-serif text-[14px] text-[var(--ink)]">{a.action}</div>
                        <div className="tabular mt-0.5 font-mono text-[11px] text-[var(--muted)]">
                          owner: {a.assignee} · due: {a.deadline}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => jumpToTurn(a.turn_id)}
                        className="tabular shrink-0 font-mono text-[11px] text-[var(--accent-text)] hover:underline"
                      >
                        {a.turn_id}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-[var(--border)] pt-5">
                <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Tentative Suggestions (Excluded from Active Actions)
                </div>
                <div className="space-y-2 text-[var(--muted)]">
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {ws.minutes.tentative_suggestions_not_actions.map((t: any) => (
                    <div key={t.span_id} className="flex items-start justify-between gap-3">
                      <span className="font-serif text-[13.5px]">{t.quote}</span>
                      <button
                        type="button"
                        onClick={() => jumpToTurn(t.turn_id)}
                        className="tabular shrink-0 font-mono text-[11px] text-[var(--accent-text)] hover:underline"
                      >
                        {t.turn_id}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-[var(--border)] pt-5">
                <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Relevant Facts &amp; Statements
                </div>
                <div className="space-y-2 text-[var(--ink-body)]">
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {ws.minutes.relevant_statements.map((s: any) => (
                    <div key={s.span_id} className="flex items-start justify-between gap-3">
                      <span className="font-serif text-[13.5px]">{s.quote}</span>
                      <button
                        type="button"
                        onClick={() => jumpToTurn(s.turn_id)}
                        className="tabular shrink-0 font-mono text-[11px] text-[var(--accent-text)] hover:underline"
                      >
                        {s.turn_id}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-[var(--border)] pt-5">
                <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Required Documents, Deadlines &amp; Risks
                </div>
                <div className="space-y-2 text-[var(--ink-body)]">
                  {[
                    ...ws.minutes.required_documents_and_gaps,
                    ...ws.minutes.deadlines_and_events,
                    ...ws.minutes.risks,
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  ].map((item: any) => (
                    <div key={item.span_id} className="flex items-start justify-between gap-3">
                      <span className="font-serif text-[13.5px]">{item.quote}</span>
                      <button
                        type="button"
                        onClick={() => jumpToTurn(item.turn_id)}
                        className="tabular shrink-0 font-mono text-[11px] text-[var(--accent-text)] hover:underline"
                      >
                        {item.turn_id}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Slide-Over C01-C09 & Model Diff Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Claim Checks (C01–C09) & Model Diffs"
        subtitle={`Accuracy ${(ws.claimChecks.metrics.accuracy * 100).toFixed(0)}% · Macro-F1 ${ws.meetingEval.initial_public_eval.macro_f1.toFixed(4)} → ${ws.meetingEval.finetuned_public_eval.macro_f1.toFixed(4)}`}
      >
        <div className="space-y-7 text-xs">
          <div className="space-y-2.5 border-b border-[var(--border)] pb-6">
            <div className="font-semibold text-[var(--ink)]">Verify Custom Claim</div>
            <select
              value={targetDocId}
              onChange={(e) => setTargetDocId(e.target.value)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-[var(--ink)]"
            >
              <option value="matter-a-petition">Aster Components · Petition</option>
              <option value="matter-a-response">Horizon Assemblies · Reply</option>
              <option value="matter-b-note">Malabar Trading · Private Note (Client B)</option>
            </select>
            <input
              type="text"
              value={customClaim}
              onChange={(e) => setCustomClaim(e.target.value)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-[var(--ink)]"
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
              className="rounded-lg bg-indigo-600 px-3.5 py-1.5 font-medium text-white"
            >
              Verify
            </button>
            {customResult && (
              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 text-[var(--ink-body)]">
                <strong className="font-mono text-[var(--ink)]">{customResult.decision}</strong> ·{' '}
                {customResult.reason}
              </div>
            )}
          </div>

          <div className="border-b border-[var(--border)] pb-6">
            <div className="mb-2 font-semibold text-[var(--ink)]">C01–C09 Verification</div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="border-b border-[var(--border)] text-[var(--muted)]">
                  <tr>
                    <th className="py-2 font-medium">ID</th>
                    <th className="py-2 font-medium">Decision</th>
                    <th className="py-2 font-medium">Basis</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)] font-mono">
                  {ws.claimChecks.claim_check_results.map((c) => (
                    <tr key={c.claim_id}>
                      <td className="py-2 text-[var(--ink)]">{c.claim_id}</td>
                      <td className="py-2">{c.predicted_decision}</td>
                      <td className="py-2 font-sans text-[var(--muted)]">{c.reference_status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <div className="mb-2 font-semibold text-[var(--ink)]">
              12-Role Macro-F1 (Initial vs Fine-Tuned)
            </div>
            <div className="overflow-x-auto">
              <table className="tabular w-full text-left font-mono">
                <thead className="border-b border-[var(--border)] font-sans text-[var(--muted)]">
                  <tr>
                    <th className="py-2 font-medium">Role</th>
                    <th className="py-2 font-medium">Init</th>
                    <th className="py-2 font-medium">Fine-Tuned</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {ws.meetingEval.initial_public_eval.per_class.map((ir: any, idx: number) => {
                    const fr = ws.meetingEval.finetuned_public_eval.per_class[idx];
                    return (
                      <tr key={ir.id}>
                        <td className="py-1.5 font-sans text-[var(--ink)]">{ir.label}</td>
                        <td className="py-1.5 text-[var(--muted)]">{ir.f1.toFixed(3)}</td>
                        <td className="py-1.5 font-semibold text-[var(--accent-text)]">
                          {fr.f1.toFixed(3)}
                        </td>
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
