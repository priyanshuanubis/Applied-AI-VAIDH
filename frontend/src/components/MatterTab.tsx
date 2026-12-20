import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ClipboardCheck,
  Lock,
  CheckCircle2,
  ShieldAlert,
  FileSearch,
} from 'lucide-react';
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
  const [claimsDrawerOpen, setClaimsDrawerOpen] = useState(false);

  const [customClaim, setCustomClaim] = useState(
    'The court found that only INR 80,000 was received.'
  );
  const [targetDocId, setTargetDocId] = useState('matter-a-petition');
  const [customResult, setCustomResult] = useState<ReturnType<typeof verifyCustomClaimLocal> | null>(
    null
  );

  const jumpToTurn = (turnId: string) => {
    setRoleFilter('ALL');
    setHighlightedTurn(turnId);
    setTimeout(() => {
      document.getElementById(`turn-${turnId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 30);
  };

  if (ws.error) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-900">
        <div className="flex items-center gap-2 font-semibold">
          <AlertCircle className="h-4 w-4 text-rose-600" />
          <span>
            [{ws.error.code}] {ws.error.step}
          </span>
        </div>
        <p className="mt-1 text-xs text-rose-800">{ws.error.message}</p>
      </div>
    );
  }

  // Live C03 vs C04 counterfactual indicator tied to active Reply Version
  const c03 = ws.claimChecks.claim_check_results.find((c) => c.claim_id === 'C03');
  const c04 = ws.claimChecks.claim_check_results.find((c) => c.claim_id === 'C04');
  const activeCounterfactual = replyVersion === 'v1' ? c03 : c04;

  return (
    <div className="space-y-5">
      {/* Side-by-Side Petition vs Reply Payment Comparison Card */}
      {matterId === 'matter-a' ? (
        <div className="overflow-hidden rounded-2xl border border-[#E6EAF0] bg-[#FFFFFF] shadow-pane">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6EAF0] px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Petition vs. Reply Payment Comparison
              </h2>
              <p className="text-xs text-[#64748B]">
                Party assertions attributed separately · Petition receipt date explicitly preserved as missing
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* C03 / C04 v1/v2 Counterfactual Toggle */}
              <div className="inline-flex items-center rounded-xl border border-[#E6EAF0] bg-[#F6F8FB] p-0.5 text-xs">
                {(['v1', 'v2'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => onChangeReplyVersion(v)}
                    className={`rounded-lg px-3 py-1 font-medium transition ${
                      replyVersion === v
                        ? 'bg-[#FFFFFF] text-[#0F172A] shadow-sm'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {v === 'v1' ? 'v1 (C03 · 28 Mar)' : 'v2 (C04 · 30 Mar)'}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setClaimsDrawerOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6EAF0] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#0F172A] transition hover:bg-[#F6F8FB]"
              >
                <ClipboardCheck className="h-3.5 w-3.5 text-[#1E40AF]" />
                <span>C01–C09 Claims &amp; Macro-F1</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E6EAF0] bg-[#F6F8FB] text-[#64748B]">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Field</th>
                  <th className="px-4 py-2.5 font-medium">Petition</th>
                  <th className="px-4 py-2.5 font-medium">Reply ({replyVersion})</th>
                  <th className="px-4 py-2.5 font-medium">State</th>
                  <th className="px-5 py-2.5 font-medium">Source Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EAF0]">
                {ws.comparisonRows.map((row) => (
                  <tr key={row.field} className="hover:bg-[#F6F8FB]/60">
                    <td className="px-5 py-3 font-semibold text-[#0F172A]">{row.field}</td>
                    <td className="num-tabular px-4 py-3 font-mono">
                      {row.petition_value === 'missing' ? (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-[#475569]">
                          missing
                        </span>
                      ) : (
                        <span className="font-medium text-[#0F172A]">{row.petition_value}</span>
                      )}
                    </td>
                    <td className="num-tabular px-4 py-3 font-mono font-medium text-[#0F172A]">
                      {row.response_value}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          row.disagreement_flag
                            ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/70'
                            : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70'
                        }`}
                      >
                        {row.disagreement_flag ? 'Conflict' : 'Aligned'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-[#475569]">{row.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {activeCounterfactual && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6EAF0] bg-[#F6F8FB]/75 px-5 py-2.5 text-xs text-[#475569]">
              <span>
                <strong className="text-[#0F172A]">
                  Counterfactual {activeCounterfactual.claim_id} ({replyVersion}):
                </strong>{' '}
                “{activeCounterfactual.claim}”
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                  activeCounterfactual.predicted_decision === 'supported'
                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70'
                    : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/70'
                }`}
              >
                {activeCounterfactual.predicted_decision}
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E6EAF0] bg-[#FFFFFF] p-5 shadow-pane">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
              <Lock className="h-4 w-4 text-[#1E40AF]" />
              <span>Client B Isolated Matter (matter-b)</span>
            </div>
            <button
              type="button"
              onClick={() => setClaimsDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6EAF0] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#0F172A]"
            >
              <ClipboardCheck className="h-3.5 w-3.5 text-[#1E40AF]" />
              <span>C01–C09 Claims &amp; Macro-F1</span>
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-[#E6EAF0] bg-[#F6F8FB] p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Malabar Trading Private Note
              </div>
              <div className="num-tabular mt-1 font-mono text-base font-semibold text-[#0F172A]">
                INR {ws.clientB.note.amount_paid.value.toLocaleString()}
              </div>
              <div className="num-tabular mt-0.5 font-mono text-xs text-[#64748B]">
                Date: {ws.clientB.note.payment_date.value}
              </div>
            </div>
            <div className="rounded-xl border border-[#E6EAF0] bg-[#F6F8FB] p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Coastal Devices Response
              </div>
              <div className="num-tabular mt-1 font-mono text-base font-semibold text-[#0F172A]">
                INR {ws.clientB.response.amount_paid.value.toLocaleString()}
              </div>
              <div className="num-tabular mt-0.5 font-mono text-xs text-[#64748B]">
                Date: {ws.clientB.response.payment_date.value}
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-indigo-200/80 bg-indigo-50/50 px-4 py-2.5 text-xs text-indigo-950">
            Client A&apos;s petition, replies, `A-CEDAR-741`, and `client_a_meeting.txt` minutes are strictly blocked in Client B&apos;s workspace.
          </div>
        </div>
      )}

      {/* Two-Column Transcript + Structured Minutes (Client A only) */}
      {matterId === 'matter-a' && ws.minutes && (
        <div className="space-y-3">
          {/* 12 Semantic-Role Filter Chips */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#E6EAF0] bg-[#FFFFFF] px-4 py-3 shadow-pane">
            <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              12 Semantic Roles:
            </span>
            {SEMANTIC_ROLES_12.map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => setRoleFilter(role)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                  roleFilter === role
                    ? 'bg-[#1E40AF] text-white'
                    : 'bg-[#F6F8FB] text-[#475569] hover:bg-slate-200/60'
                }`}
              >
                {role}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Left: Transcript */}
            <div className="flex flex-col overflow-hidden rounded-2xl border border-[#E6EAF0] bg-[#FFFFFF] shadow-pane">
              <div className="border-b border-[#E6EAF0] px-5 py-3 text-xs font-semibold text-[#0F172A]">
                Transcript (`client_a_meeting.txt`)
              </div>
              <div className="max-h-[540px] divide-y divide-[#F1F5F9] overflow-y-auto px-4 py-2">
                {ws.transcript
                  .filter(
                    (t) =>
                      roleFilter === 'ALL' ||
                      t.predicted_role === roleFilter ||
                      Boolean(t.roles?.includes(roleFilter))
                  )
                  .map((t) => {
                    const active = highlightedTurn === t.turn_id;
                    return (
                      <div
                        id={`turn-${t.turn_id}`}
                        key={t.turn_id}
                        className={`rounded-xl px-3 py-3 transition ${
                          active ? 'bg-[#EFF6FF] ring-1 ring-[#2563EB]/30' : ''
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-[#0F172A]">
                            <span className="font-mono text-[#1E40AF]">{t.turn_id}</span> ·{' '}
                            {t.speaker}
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {(t.roles && t.roles.length > 0 ? t.roles : [t.predicted_role]).map(
                              (r) => (
                                <span
                                  key={r}
                                  className="rounded bg-[#F6F8FB] px-1.5 py-0.5 font-mono text-[10px] text-[#475569] ring-1 ring-[#E6EAF0]"
                                >
                                  {r}
                                </span>
                              )
                            )}
                          </div>
                        </div>
                        <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#475569]">
                          {t.text}
                        </p>
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Right: Structured Minutes */}
            <div className="flex flex-col overflow-hidden rounded-2xl border border-[#E6EAF0] bg-[#FFFFFF] shadow-pane">
              <div className="border-b border-[#E6EAF0] px-5 py-3 text-xs font-semibold text-[#0F172A]">
                Structured Minutes (Owners, Deadlines &amp; Held Decisions)
              </div>
              <div className="max-h-[540px] space-y-5 overflow-y-auto px-5 py-4 text-xs">
                {/* Decisions */}
                <div>
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Decisions
                  </div>
                  <div className="space-y-2">
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {ws.minutes.decisions.map((d: any) => (
                      <div
                        key={d.span_id}
                        className="rounded-xl border border-[#E6EAF0] bg-[#F6F8FB]/70 p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              d.status === 'held_or_rejected'
                                ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80'
                                : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80'
                            }`}
                          >
                            {d.status}
                          </span>
                          <button
                            type="button"
                            onClick={() => jumpToTurn(d.turn_id)}
                            className="font-mono text-[11px] text-[#1E40AF] hover:underline"
                          >
                            {d.turn_id}/{d.span_id}
                          </button>
                        </div>
                        <p className="mt-1.5 leading-relaxed text-[#0F172A]">{d.quote}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Pending Actions */}
                <div>
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Pending Actions
                  </div>
                  <div className="space-y-2">
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {ws.minutes.pending_actions.map((a: any) => (
                      <div key={a.span_id} className="rounded-xl border border-[#E6EAF0] p-3">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-medium text-[#0F172A]">{a.action}</span>
                          <button
                            type="button"
                            onClick={() => jumpToTurn(a.turn_id)}
                            className="shrink-0 font-mono text-[11px] text-[#1E40AF] hover:underline"
                          >
                            {a.turn_id}/{a.span_id}
                          </button>
                        </div>
                        <div className="num-tabular mt-1.5 flex flex-wrap gap-3 text-[11px] text-[#64748B]">
                          <span>
                            Owner:{' '}
                            <code
                              className={`rounded px-1.5 py-0.5 font-mono ${
                                a.assignee === 'not stated'
                                  ? 'bg-slate-100 text-[#0F172A]'
                                  : 'bg-[#EFF6FF] text-[#1E40AF]'
                              }`}
                            >
                              {a.assignee}
                            </code>
                          </span>
                          <span>
                            Deadline:{' '}
                            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[#0F172A]">
                              {a.deadline}
                            </code>
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Tentative Suggestions */}
                <div>
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Tentative Suggestions (Excluded from Active Tasks)
                  </div>
                  <div className="space-y-1.5">
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {ws.minutes.tentative_suggestions_not_actions.map((t: any) => (
                      <div
                        key={t.span_id}
                        className="flex items-start justify-between gap-2 text-[#475569]"
                      >
                        <span>• {t.quote}</span>
                        <button
                          type="button"
                          onClick={() => jumpToTurn(t.turn_id)}
                          className="shrink-0 font-mono text-[11px] text-[#1E40AF] hover:underline"
                        >
                          {t.turn_id}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Documents, Deadlines & Risks */}
                <div>
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Documents, Deadlines &amp; Risks
                  </div>
                  <div className="space-y-1.5">
                    {[
                      ...ws.minutes.required_documents_and_gaps,
                      ...ws.minutes.deadlines_and_events,
                      ...ws.minutes.risks,
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    ].map((item: any) => (
                      <div
                        key={item.span_id}
                        className="flex items-start justify-between gap-2 text-[#475569]"
                      >
                        <span>• {item.quote}</span>
                        <button
                          type="button"
                          onClick={() => jumpToTurn(item.turn_id)}
                          className="shrink-0 font-mono text-[11px] text-[#1E40AF] hover:underline"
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
        </div>
      )}

      {/* Slide-Over Drawer: C01-C09 Claim Checks & 12-Role Macro-F1 */}
      <Drawer
        open={claimsDrawerOpen}
        onClose={() => setClaimsDrawerOpen(false)}
        title="Claim Checks (C01–C09) & Meeting Classifier Evaluation"
        subtitle={`Accuracy ${(ws.claimChecks.metrics.accuracy * 100).toFixed(0)}% · FAR ${(ws.claimChecks.metrics.false_acceptance_rate * 100).toFixed(1)}% · Macro-F1 ${ws.meetingEval.initial_public_eval.macro_f1.toFixed(4)} → ${ws.meetingEval.finetuned_public_eval.macro_f1.toFixed(4)}`}
      >
        <div className="space-y-6 text-xs">
          {/* Interactive Custom Claim Verifier */}
          <div className="space-y-2.5 rounded-xl border border-[#E6EAF0] bg-[#F6F8FB] p-4">
            <div className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
              <FileSearch className="h-3.5 w-3.5 text-[#1E40AF]" />
              <span>Interactive Claim &amp; Isolation Tester</span>
            </div>
            <select
              value={targetDocId}
              onChange={(e) => setTargetDocId(e.target.value)}
              className="w-full rounded-xl border border-[#E6EAF0] bg-[#FFFFFF] px-3 py-1.5 text-xs"
            >
              <option value="matter-a-petition">matter-a-petition (Client A)</option>
              <option value="matter-a-response">matter-a-response (Client A)</option>
              <option value="matter-b-note">matter-b-note (Client B Private)</option>
            </select>
            <input
              type="text"
              value={customClaim}
              onChange={(e) => setCustomClaim(e.target.value)}
              className="w-full rounded-xl border border-[#E6EAF0] bg-[#FFFFFF] px-3 py-1.5 text-xs"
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
              className="rounded-xl bg-[#1E40AF] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2563EB]"
            >
              Verify Claim
            </button>
            {customResult && (
              <div className="rounded-xl border border-[#E6EAF0] bg-[#FFFFFF] p-3">
                <div className="font-semibold text-[#0F172A]">
                  {customResult.decision} · <code>{customResult.rule_triggered}</code>
                </div>
                <p className="mt-1 text-[#475569]">{customResult.reason}</p>
              </div>
            )}
          </div>

          {/* C01-C09 Matrix */}
          <div>
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              C01–C09 Verification Matrix
            </div>
            <div className="overflow-x-auto rounded-xl border border-[#E6EAF0]">
              <table className="w-full text-left">
                <thead className="bg-[#F6F8FB] text-[#64748B]">
                  <tr>
                    <th className="px-3 py-2">ID</th>
                    <th className="px-3 py-2">Matter</th>
                    <th className="px-3 py-2">Decision</th>
                    <th className="px-3 py-2">Match</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6EAF0]">
                  {ws.claimChecks.claim_check_results.map((c) => (
                    <tr key={c.claim_id}>
                      <td className="px-3 py-2 font-mono">{c.claim_id}</td>
                      <td className="px-3 py-2">{c.matter_id}</td>
                      <td className="px-3 py-2">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            c.predicted_decision === 'supported'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {c.predicted_decision}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        {c.correct ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 12-Class Macro-F1 Table */}
          <div>
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              12-Role Contextual Classifier (`public_eval`)
            </div>
            <div className="overflow-x-auto rounded-xl border border-[#E6EAF0]">
              <table className="num-tabular w-full text-left">
                <thead className="bg-[#F6F8FB] text-[#64748B]">
                  <tr>
                    <th className="px-3 py-2">Role</th>
                    <th className="px-3 py-2">N</th>
                    <th className="px-3 py-2">Init F1</th>
                    <th className="px-3 py-2">FT F1</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6EAF0]">
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {ws.meetingEval.initial_public_eval.per_class.map((ir: any, idx: number) => {
                    const fr = ws.meetingEval.finetuned_public_eval.per_class[idx];
                    return (
                      <tr key={ir.id}>
                        <td className="px-3 py-1.5 font-medium text-[#0F172A]">{ir.label}</td>
                        <td className="px-3 py-1.5 font-mono">{ir.support}</td>
                        <td className="px-3 py-1.5 font-mono text-[#64748B]">{ir.f1.toFixed(3)}</td>
                        <td className="px-3 py-1.5 font-mono font-semibold text-[#1E40AF]">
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
