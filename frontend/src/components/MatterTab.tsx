import React, { useMemo, useState } from 'react';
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

  const jumpToTurn = (turnId: string) => {
    setRoleFilter('ALL');
    setHighlightedTurn(turnId);
    setTimeout(() => {
      document.getElementById(`turn-${turnId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 30);
  };

  if (ws.error) {
    return (
      <div className="rounded-lg border border-rose-200 bg-rose-50/50 p-5 text-xs text-rose-900">
        <strong>[{ws.error.code}]</strong> {ws.error.message}
      </div>
    );
  }

  const c03 = ws.claimChecks.claim_check_results.find((c) => c.claim_id === 'C03');
  const c04 = ws.claimChecks.claim_check_results.find((c) => c.claim_id === 'C04');
  const activeCf = replyVersion === 'v1' ? c03 : c04;

  return (
    <div className="space-y-10">
      {/* Clean Payment Comparison Table */}
      {matterId === 'matter-a' ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-sm font-semibold text-[#111827]">Petition vs. Reply</h2>

            <div className="flex items-center gap-5 text-xs">
              <div className="inline-flex rounded-md border border-[#ECEEF2] bg-[#F7F8FA] p-0.5">
                {(['v1', 'v2'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => onChangeReplyVersion(v)}
                    className={`rounded px-2.5 py-1 font-medium transition ${
                      replyVersion === v ? 'bg-[#FFFFFF] text-[#111827]' : 'text-[#6B7280]'
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="font-medium text-[#1D4ED8] hover:underline"
              >
                Claims &amp; Model Diffs
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border-y border-[#ECEEF2]">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-[#ECEEF2] text-xs text-[#6B7280]">
                <tr>
                  <th className="py-2.5 pr-4 font-medium">Field</th>
                  <th className="py-2.5 px-4 font-medium">Petition</th>
                  <th className="py-2.5 px-4 font-medium">Reply ({replyVersion})</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 pl-4 font-medium">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF2]">
                {ws.comparisonRows.map((row) => (
                  <tr key={row.field}>
                    <td className="py-3 pr-4 font-medium text-[#111827]">{row.field}</td>
                    <td className="tabular py-3 px-4">
                      {row.petition_value === 'missing' ? (
                        <span className="italic text-[#9CA3AF]">missing</span>
                      ) : (
                        <span className="text-[#111827]">{row.petition_value}</span>
                      )}
                    </td>
                    <td className="tabular py-3 px-4 text-[#111827]">{row.response_value}</td>
                    <td className="py-3 px-4 text-xs">
                      <span className={row.disagreement_flag ? 'text-amber-700' : 'text-emerald-700'}>
                        {row.disagreement_flag ? 'Conflict' : 'Aligned'}
                      </span>
                    </td>
                    <td className="py-3 pl-4 text-xs text-[#6B7280]">{row.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {activeCf && (
            <div className="text-xs text-[#6B7280]">
              Counterfactual {activeCf.claim_id} ({replyVersion}): “{activeCf.claim}” →{' '}
              <span
                className={`font-medium ${
                  activeCf.predicted_decision === 'supported' ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {activeCf.predicted_decision}
              </span>
            </div>
          )}
        </section>
      ) : (
        <section className="space-y-4 border-b border-[#ECEEF2] pb-8">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#111827]">
              Client B Isolated Matter (`matter-b`)
            </h2>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="text-xs font-medium text-[#1D4ED8] hover:underline"
            >
              Claims &amp; Model Diffs
            </button>
          </div>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div>
              <div className="text-xs text-[#6B7280]">Malabar Trading Private Note</div>
              <div className="tabular mt-1 text-lg font-semibold text-[#111827]">
                INR {ws.clientB.note.amount_paid.value.toLocaleString()}
              </div>
              <div className="tabular text-xs text-[#6B7280]">
                {ws.clientB.note.payment_date.value}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#6B7280]">Coastal Devices Response</div>
              <div className="tabular mt-1 text-lg font-semibold text-[#111827]">
                INR {ws.clientB.response.amount_paid.value.toLocaleString()}
              </div>
              <div className="tabular text-xs text-[#6B7280]">
                {ws.clientB.response.payment_date.value}
              </div>
            </div>
          </div>
          <p className="text-xs text-[#6B7280]">
            Client A records, `A-CEDAR-741`, and meeting minutes remain strictly inaccessible.
          </p>
        </section>
      )}

      {/* Calm Two-Column Meeting Transcript & Structured Minutes */}
      {matterId === 'matter-a' && ws.minutes && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-[#111827]">
              Preparation Meeting &amp; Minutes
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {SEMANTIC_ROLES_12.map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setRoleFilter(role)}
                  className={`rounded px-2 py-0.5 text-[11px] transition ${
                    roleFilter === role
                      ? 'bg-[#1D4ED8] font-medium text-white'
                      : 'text-[#6B7280] hover:bg-[#F7F8FA] hover:text-[#111827]'
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
            {/* Transcript */}
            <div className="max-h-[560px] divide-y divide-[#ECEEF2] overflow-y-auto border-t border-[#ECEEF2] pr-2">
              {ws.transcript
                .filter(
                  (t) =>
                    roleFilter === 'ALL' ||
                    t.predicted_role === roleFilter ||
                    Boolean(t.roles?.includes(roleFilter))
                )
                .map((t) => (
                  <div
                    id={`turn-${t.turn_id}`}
                    key={t.turn_id}
                    className={`py-4 transition ${
                      highlightedTurn === t.turn_id ? 'bg-blue-50/50 px-3 -mx-3 rounded-lg' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#111827]">
                        <span className="tabular text-[#1D4ED8]">{t.turn_id}</span> · {t.speaker}
                      </span>
                      <span className="text-[11px] text-[#6B7280]">
                        {(t.roles && t.roles.length > 0 ? t.roles : [t.predicted_role]).join(', ')}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[13px] leading-[1.7] text-[#4B5563]">{t.text}</p>
                  </div>
                ))}
            </div>

            {/* Structured Minutes */}
            <div className="max-h-[560px] space-y-6 overflow-y-auto border-t border-[#ECEEF2] pt-4 text-[13px]">
              <div>
                <div className="mb-2 text-xs font-semibold text-[#111827]">Decisions</div>
                <div className="space-y-3">
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {ws.minutes.decisions.map((d: any) => (
                    <div key={d.span_id} className="flex items-start justify-between gap-3">
                      <p className="leading-relaxed text-[#4B5563]">
                        <span className="mr-1.5 text-xs font-medium text-[#111827]">
                          [{d.status}]
                        </span>
                        {d.quote}
                      </p>
                      <button
                        type="button"
                        onClick={() => jumpToTurn(d.turn_id)}
                        className="tabular shrink-0 text-xs font-medium text-[#1D4ED8] hover:underline"
                      >
                        {d.turn_id}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-[#ECEEF2] pt-5">
                <div className="mb-2 text-xs font-semibold text-[#111827]">Pending Actions</div>
                <div className="space-y-3">
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {ws.minutes.pending_actions.map((a: any) => (
                    <div key={a.span_id} className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-[#111827]">{a.action}</div>
                        <div className="tabular mt-0.5 text-xs text-[#6B7280]">
                          Owner: {a.assignee} · Due: {a.deadline}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => jumpToTurn(a.turn_id)}
                        className="tabular shrink-0 text-xs font-medium text-[#1D4ED8] hover:underline"
                      >
                        {a.turn_id}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-[#ECEEF2] pt-5">
                <div className="mb-2 text-xs font-semibold text-[#111827]">
                  Tentative Suggestions (Not Active Tasks)
                </div>
                <div className="space-y-2 text-[#6B7280]">
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {ws.minutes.tentative_suggestions_not_actions.map((t: any) => (
                    <div key={t.span_id} className="flex items-start justify-between gap-3">
                      <span>{t.quote}</span>
                      <button
                        type="button"
                        onClick={() => jumpToTurn(t.turn_id)}
                        className="tabular shrink-0 text-xs font-medium text-[#1D4ED8] hover:underline"
                      >
                        {t.turn_id}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-[#ECEEF2] pt-5">
                <div className="mb-2 text-xs font-semibold text-[#111827]">
                  Documents, Deadlines &amp; Risks
                </div>
                <div className="space-y-2 text-[#4B5563]">
                  {[
                    ...ws.minutes.required_documents_and_gaps,
                    ...ws.minutes.deadlines_and_events,
                    ...ws.minutes.risks,
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  ].map((item: any) => (
                    <div key={item.span_id} className="flex items-start justify-between gap-3">
                      <span>{item.quote}</span>
                      <button
                        type="button"
                        onClick={() => jumpToTurn(item.turn_id)}
                        className="tabular shrink-0 text-xs font-medium text-[#1D4ED8] hover:underline"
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

      {/* Drawer: C01-C09 & Model Diffs */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Claim Checks (C01–C09) & Model Diffs"
        subtitle={`Accuracy ${(ws.claimChecks.metrics.accuracy * 100).toFixed(0)}% · Macro-F1 ${ws.meetingEval.initial_public_eval.macro_f1.toFixed(4)} → ${ws.meetingEval.finetuned_public_eval.macro_f1.toFixed(4)}`}
      >
        <div className="space-y-7 text-xs">
          {/* Interactive Tester */}
          <div className="space-y-2.5 border-b border-[#ECEEF2] pb-6">
            <div className="font-semibold text-[#111827]">Verify Custom Claim</div>
            <select
              value={targetDocId}
              onChange={(e) => setTargetDocId(e.target.value)}
              className="w-full rounded-lg border border-[#ECEEF2] bg-[#FFFFFF] px-3 py-1.5"
            >
              <option value="matter-a-petition">matter-a-petition</option>
              <option value="matter-a-response">matter-a-response</option>
              <option value="matter-b-note">matter-b-note (Client B)</option>
            </select>
            <input
              type="text"
              value={customClaim}
              onChange={(e) => setCustomClaim(e.target.value)}
              className="w-full rounded-lg border border-[#ECEEF2] bg-[#FFFFFF] px-3 py-1.5"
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
              className="rounded-lg bg-[#1D4ED8] px-3.5 py-1.5 font-medium text-white"
            >
              Check
            </button>
            {customResult && (
              <div className="rounded-lg bg-[#F7F8FA] p-3 text-[#4B5563]">
                <strong className="text-[#111827]">{customResult.decision}</strong> ·{' '}
                {customResult.reason}
              </div>
            )}
          </div>

          {/* C01-C09 Table */}
          <div className="border-b border-[#ECEEF2] pb-6">
            <div className="mb-2 font-semibold text-[#111827]">C01–C09 Evaluation</div>
            <table className="w-full text-left">
              <thead className="border-b border-[#ECEEF2] text-[#6B7280]">
                <tr>
                  <th className="py-2 font-medium">ID</th>
                  <th className="py-2 font-medium">Decision</th>
                  <th className="py-2 font-medium">Basis</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF2]">
                {ws.claimChecks.claim_check_results.map((c) => (
                  <tr key={c.claim_id}>
                    <td className="py-2 font-medium text-[#111827]">{c.claim_id}</td>
                    <td className="py-2">{c.predicted_decision}</td>
                    <td className="py-2 text-[#6B7280]">{c.reference_status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* 12-Role Macro-F1 Diff */}
          <div>
            <div className="mb-2 font-semibold text-[#111827]">
              12-Role Macro-F1 (Initial vs Fine-Tuned)
            </div>
            <table className="tabular w-full text-left">
              <thead className="border-b border-[#ECEEF2] text-[#6B7280]">
                <tr>
                  <th className="py-2 font-medium">Role</th>
                  <th className="py-2 font-medium">Init</th>
                  <th className="py-2 font-medium">Fine-Tuned</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF2]">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {ws.meetingEval.initial_public_eval.per_class.map((ir: any, idx: number) => {
                  const fr = ws.meetingEval.finetuned_public_eval.per_class[idx];
                  return (
                    <tr key={ir.id}>
                      <td className="py-1.5 text-[#111827]">{ir.label}</td>
                      <td className="py-1.5 text-[#6B7280]">{ir.f1.toFixed(3)}</td>
                      <td className="py-1.5 font-medium text-[#1D4ED8]">{fr.f1.toFixed(3)}</td>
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
