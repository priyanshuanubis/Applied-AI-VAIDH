import React, { useMemo, useState } from 'react';
import {
  ShieldAlert,
  AlertCircle,
  ClipboardCheck,
  Lock,
  CheckCircle2,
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

const ROLE_LABELS = [
  'all',
  'decision',
  'action_item',
  'tentative_suggestion',
  'relevant_statement',
  'background_or_context',
  'required_document',
  'gap_or_missing_info',
  'deadline_or_event',
  'risk_or_dispute',
];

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

  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [highlightedTurn, setHighlightedTurn] = useState<string | null>(null);
  const [claimsDrawerOpen, setClaimsDrawerOpen] = useState(false);

  // Interactive custom claim check state inside drawer
  const [customClaim, setCustomClaim] = useState('The court found that Respondent paid INR 14,50,000.');
  const [targetDocId, setTargetDocId] = useState('matter-a-response');
  const [customResult, setCustomResult] = useState<ReturnType<typeof verifyCustomClaimLocal> | null>(null);

  const jumpToTurn = (turnId: string) => {
    setHighlightedTurn(turnId);
    const el = document.getElementById(`turn-${turnId}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  if (ws.error) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-900">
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

  return (
    <div className="space-y-5">
      {/* Payment Comparison Section */}
      {matterId === 'matter-a' ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Petition vs Reply Account Comparison
              </h2>
              <p className="text-xs text-[#64748B]">
                Attributed party assertions · Explicit missing-date state preserved
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-xs">
                {(['v1', 'v2'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => onChangeReplyVersion(v)}
                    className={`rounded-md px-3 py-1 font-medium transition ${
                      replyVersion === v
                        ? 'bg-[#FFFFFF] text-[#0F172A] shadow-sm'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    Reply {v}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setClaimsDrawerOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-slate-50"
              >
                <ClipboardCheck className="h-3.5 w-3.5 text-[#2563EB]" />
                <span>Claim Checks &amp; Macro-F1</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Field</th>
                  <th className="px-4 py-2.5 font-medium">Petition</th>
                  <th className="px-4 py-2.5 font-medium">Reply ({replyVersion})</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-5 py-2.5 font-medium">Evidence Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {ws.comparisonRows.map((row) => (
                  <tr key={row.field} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3 font-semibold text-[#0F172A]">{row.field}</td>
                    <td className="px-4 py-3">
                      {row.petition_value === 'missing' ? (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#475569]">
                          missing
                        </span>
                      ) : (
                        <span className="font-medium text-[#0F172A]">{row.petition_value}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#0F172A]">{row.response_value}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          row.disagreement_flag
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-emerald-50 text-emerald-700'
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
        </div>
      ) : (
        <div className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
              <Lock className="h-4 w-4 text-emerald-600" />
              <span>Client B Isolated Matter (matter-b)</span>
            </div>
            <button
              type="button"
              onClick={() => setClaimsDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0F172A]"
            >
              <ClipboardCheck className="h-3.5 w-3.5 text-[#2563EB]" />
              <span>Claim Checks &amp; Macro-F1</span>
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Malabar Trading Private Note
              </div>
              <div className="mt-1 text-base font-semibold text-[#0F172A]">
                INR {ws.clientB.note.amount_paid.value.toLocaleString()}
              </div>
              <div className="mt-0.5 text-xs text-[#64748B]">
                Date: {ws.clientB.note.payment_date.value}
              </div>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Coastal Devices Response
              </div>
              <div className="mt-1 text-base font-semibold text-[#0F172A]">
                INR {ws.clientB.response.amount_paid.value.toLocaleString()}
              </div>
              <div className="mt-0.5 text-xs text-[#64748B]">
                Date: {ws.clientB.response.payment_date.value}
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900">
            Client A&apos;s petition, replies, `A-CEDAR-741` references, and meeting minutes (`client_a_meeting.txt`) are strictly isolated and blocked for Client B.
          </div>
        </div>
      )}

      {/* 2-Column Transcript + Structured Minutes (Client A only) */}
      {matterId === 'matter-a' && ws.minutes && (
        <div className="space-y-3">
          {/* 12 Semantic-Role Filter Chips */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-3">
            <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Role Filter:
            </span>
            {ROLE_LABELS.map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => setRoleFilter(role)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                  roleFilter === role
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-[#F8FAFC] text-[#475569] hover:bg-slate-100'
                }`}
              >
                {role}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Left: Client A Transcript */}
            <div className="flex flex-col rounded-xl border border-[#E2E8F0] bg-[#FFFFFF]">
              <div className="border-b border-[#E2E8F0] px-4 py-3 text-xs font-semibold text-[#0F172A]">
                Meeting Transcript (`client_a_meeting.txt`)
              </div>
              <div className="max-h-[520px] divide-y divide-[#F1F5F9] overflow-y-auto px-4 py-2">
                {ws.transcript
                  .filter((t) => roleFilter === 'all' || t.predicted_role === roleFilter)
                  .map((t) => {
                    const active = highlightedTurn === t.turn_id;
                    return (
                      <div
                        id={`turn-${t.turn_id}`}
                        key={t.turn_id}
                        className={`rounded-lg px-2.5 py-2.5 transition ${
                          active ? 'bg-[#EFF6FF] ring-1 ring-[#2563EB]/30' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-[#0F172A]">
                            {t.turn_id} · {t.speaker}
                          </span>
                          <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] text-[#475569]">
                            {t.predicted_role}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[#334155]">{t.text}</p>
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Right: Structured Minutes */}
            <div className="flex flex-col rounded-xl border border-[#E2E8F0] bg-[#FFFFFF]">
              <div className="border-b border-[#E2E8F0] px-4 py-3 text-xs font-semibold text-[#0F172A]">
                Structured Minutes (Citation-Linked)
              </div>
              <div className="max-h-[520px] space-y-5 overflow-y-auto px-5 py-4 text-xs">
                <div>
                  <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Decisions
                  </div>
                  <div className="space-y-2">
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {ws.minutes.decisions.map((d: any) => (
                      <div key={d.span_id} className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                        <div className="flex items-center justify-between">
                          <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-[#0F172A]">
                            {d.status}
                          </span>
                          <button
                            type="button"
                            onClick={() => jumpToTurn(d.turn_id)}
                            className="font-mono text-[11px] text-[#2563EB] hover:underline"
                          >
                            {d.turn_id}/{d.span_id}
                          </button>
                        </div>
                        <p className="mt-1 text-[#334155]">{d.quote}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Pending Actions
                  </div>
                  <div className="space-y-2">
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {ws.minutes.pending_actions.map((a: any) => (
                      <div key={a.span_id} className="rounded-lg border border-[#E2E8F0] p-2.5">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-[#0F172A]">{a.action}</span>
                          <button
                            type="button"
                            onClick={() => jumpToTurn(a.turn_id)}
                            className="font-mono text-[11px] text-[#2563EB] hover:underline"
                          >
                            {a.turn_id}/{a.span_id}
                          </button>
                        </div>
                        <div className="mt-1 flex gap-3 text-[11px] text-[#64748B]">
                          <span>Assignee: <code>{a.assignee}</code></span>
                          <span>Deadline: <code>{a.deadline}</code></span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Tentative Suggestions (Excluded from Active Actions)
                  </div>
                  <div className="space-y-1.5">
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {ws.minutes.tentative_suggestions_not_actions.map((t: any) => (
                      <div key={t.span_id} className="flex items-start justify-between gap-2 text-[#475569]">
                        <span>• {t.quote}</span>
                        <button
                          type="button"
                          onClick={() => jumpToTurn(t.turn_id)}
                          className="shrink-0 font-mono text-[11px] text-[#2563EB] hover:underline"
                        >
                          {t.turn_id}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Documents, Deadlines &amp; Risks
                  </div>
                  <div className="space-y-1.5">
                    {[
                      ...ws.minutes.required_documents_and_gaps,
                      ...ws.minutes.deadlines_and_events,
                      ...ws.minutes.risks,
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    ].map((item: any) => (
                      <div key={item.span_id} className="flex items-start justify-between gap-2 text-[#334155]">
                        <span>• {item.quote}</span>
                        <button
                          type="button"
                          onClick={() => jumpToTurn(item.turn_id)}
                          className="shrink-0 font-mono text-[11px] text-[#2563EB] hover:underline"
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

      {/* Drawer: C01-C09 Claim Checks & Initial vs Fine-Tuned Macro-F1 */}
      <Drawer
        open={claimsDrawerOpen}
        onClose={() => setClaimsDrawerOpen(false)}
        title="Claim Verification & Meeting Classifier Evaluation"
        subtitle={`Accuracy ${(ws.claimChecks.metrics.accuracy * 100).toFixed(0)}% · FAR ${(ws.claimChecks.metrics.false_acceptance_rate * 100).toFixed(1)}%`}
      >
        <div className="space-y-6 text-xs">
          {/* Interactive Custom Claim Checker */}
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2.5">
            <div className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
              <FileSearch className="h-3.5 w-3.5 text-[#2563EB]" />
              <span>Test Custom Claim (Live Isolation Check)</span>
            </div>
            <select
              value={targetDocId}
              onChange={(e) => setTargetDocId(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-2.5 py-1.5 text-xs"
            >
              <option value="matter-a-response">matter-a-response (Client A)</option>
              <option value="matter-a-petition">matter-a-petition (Client A)</option>
              <option value="matter-b-note">matter-b-note (Client B private)</option>
            </select>
            <input
              type="text"
              value={customClaim}
              onChange={(e) => setCustomClaim(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-2.5 py-1.5 text-xs"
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
                      ? 'Petitioner claims balance remains unpaid.'
                      : 'Respondent paid on 30 March 2026.'
                  )
                )
              }
              className="rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white"
            >
              Verify Claim
            </button>
            {customResult && (
              <div className="rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] p-2.5">
                <div className="font-semibold text-[#0F172A]">
                  Decision: {customResult.decision} ({customResult.rule_triggered})
                </div>
                <p className="mt-1 text-[#475569]">{customResult.reason}</p>
              </div>
            )}
          </div>

          {/* C01-C09 Table */}
          <div>
            <div className="mb-2 font-semibold uppercase tracking-wider text-[#64748B]">
              C01–C09 Verification Results
            </div>
            <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
              <table className="w-full text-left">
                <thead className="bg-[#F8FAFC] text-[#64748B]">
                  <tr>
                    <th className="px-3 py-2">ID</th>
                    <th className="px-3 py-2">Matter</th>
                    <th className="px-3 py-2">Decision</th>
                    <th className="px-3 py-2">Check</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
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

          {/* Initial vs Fine-tuned Macro-F1 */}
          <div>
            <div className="mb-2 font-semibold uppercase tracking-wider text-[#64748B]">
              Meeting Classifier (`public_eval` Macro-F1:{' '}
              {ws.meetingEval.initial_public_eval.macro_f1.toFixed(4)} →{' '}
              {ws.meetingEval.finetuned_public_eval.macro_f1.toFixed(4)})
            </div>
            <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
              <table className="w-full text-left">
                <thead className="bg-[#F8FAFC] text-[#64748B]">
                  <tr>
                    <th className="px-3 py-2">Role</th>
                    <th className="px-3 py-2">Support</th>
                    <th className="px-3 py-2">Init F1</th>
                    <th className="px-3 py-2">Fine-Tuned F1</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {ws.meetingEval.initial_public_eval.per_class.map((ir: any, idx: number) => {
                    const fr = ws.meetingEval.finetuned_public_eval.per_class[idx];
                    return (
                      <tr key={ir.id}>
                        <td className="px-3 py-1.5 font-medium text-[#0F172A]">{ir.label}</td>
                        <td className="px-3 py-1.5">{ir.support}</td>
                        <td className="px-3 py-1.5 font-mono text-[#64748B]">{ir.f1.toFixed(3)}</td>
                        <td className="px-3 py-1.5 font-mono font-semibold text-[#2563EB]">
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
