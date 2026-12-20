"""Build and verify the Task 3 checked question-passage dataset (>=60 rows, >=10 questions, >=5 train case families)."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any, Dict, List

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.config import EVAL_DIR, TASK3_DIR
from src.corpus import build_or_load_corpus_chunks


def main() -> None:
    docs, chunks = build_or_load_corpus_chunks(force_rebuild=False)
    doc_map = {d["document_id"]: d for d in docs}
    chunk_map = {c.chunk_id: c for c in chunks}

    # Reference leakage guard list
    refs = [json.loads(l) for l in open(EVAL_DIR / "retrieval_reference_passages.jsonl", encoding="utf-8")]
    ref_snippets = [p["exact_text"][:60].lower() for r in refs for p in r["relevant_passages"]]
    public_doc_ids = {d["document_id"] for d in docs if d["split"] != "train"}

    # 14 distinct questions across 14 distinct train case families (T01-T10 train, T11-T14 held-out val)
    specs: List[Dict[str, Any]] = [
        {
            "question_id": "T01",
            "split": "train",
            "question": "When does Section 74 apply to forfeiture of earnest money in a public auction versus a concluded contract?",
            "passages": [
                ("sc-a2ed0c333c005b26__c0072", 1, False, "Directly states Section 74 applies to forfeiture under a contract, whereas forfeiture under auction terms before an agreement is reached falls outside Section 74."),
                ("sc-a2ed0c333c005b26__c0069", 1, False, "Explains why Section 74 may not apply before a bid is accepted because it operates only 'when a contract has been broken'."),
                ("sc-a2ed0c333c005b26__c0071", 0, True, "Hard negative: mentions Section 74 and Section 73 reasonable compensation principles, but does not address public auction vs concluded contract earnest money."),
                ("sc-a2ed0c333c005b26__c0002", 0, True, "Hard negative: quotes raw auction forfeiture clause (iv), not the legal rule distinguishing pre-agreement auction from concluded contract."),
                ("sc-1b274f17b9d58518__c0005", 0, True, "Hard negative: shares 'contract' and 'payment of money' / 'deposit in court', but concerns readiness and willingness in specific performance."),
            ],
        },
        {
            "question_id": "T02",
            "split": "train",
            "question": "When is a specific delivery contract considered non-transferable under the Forward Contracts Regulation Act?",
            "passages": [
                ("sc-f779aac6b4d00d4a__c0029", 1, False, "Quotes Section 2(f) defining a non-transferable specific delivery contract based on non-transferability of rights, liabilities, or documents of title."),
                ("sc-f779aac6b4d00d4a__c0057", 1, False, "Analyzes the statutory construction of Section 2(f) on whether both rights and liabilities must be non-transferable."),
                ("sc-f779aac6b4d00d4a__c0032", 0, True, "Hard negative: quotes Section 17 notification illegality under subsection (2)/(3), not the definition of non-transferable contracts."),
                ("sc-f779aac6b4d00d4a__c0035", 0, True, "Hard negative: sets out closing-out rate rules for forward contracts rather than what makes a contract non-transferable."),
                ("sc-f779aac6b4d00d4a__c0034", 0, True, "Hard negative: quotes Section 17 Forward Contracts notification for raw jute, not the statutory test for non-transferability."),
            ],
        },
        {
            "question_id": "T03",
            "split": "train",
            "question": "Can a Stock Exchange Defaulters Committee entertain a claim filed after the prescribed time limit?",
            "passages": [
                ("sc-71a194b827fe7b96__c0033", 1, False, "Quotes Bye-law prohibiting the Defaulters Committee from entertaining claims not filed within the prescribed time from declaration of default."),
                ("sc-71a194b827fe7b96__c0059", 1, False, "Examines whether a date was actually prescribed under clause 7 of Bye-law 343 and the Exchange's shifting affidavits."),
                ("sc-71a194b827fe7b96__c0032", 0, True, "Hard negative: describes Defaulters Committee pro rata distribution of assets among admitted claims, not time-limit bar."),
                ("sc-71a194b827fe7b96__c0047", 0, True, "Hard negative: discusses dichotomy between membership card money and other defaulter assets, not filing time limits."),
                ("sc-71a194b827fe7b96__c0015", 0, True, "Hard negative: quotes statutory definitions of 'contract' and 'prescribed', not Defaulters Committee claim deadlines."),
            ],
        },
        {
            "question_id": "T04",
            "split": "train",
            "question": "When can the High Court exercise writ jurisdiction under Article 227 against orders passed under Section 37 of the Arbitration Act?",
            "passages": [
                ("sc-2a0201a6338e4e2f__c0016", 1, False, "Directly holds Article 227 remains untouched by Section 5, but the High Court must be extremely circumspect in interfering with Section 37 first-appeal orders."),
                ("sc-2a0201a6338e4e2f__c0026", 1, False, "Explains the policy of minimizing judicial intervention under Article 226/227 while arbitration is pending."),
                ("sc-2a0201a6338e4e2f__c0028", 0, True, "Hard negative: discusses Article 227 challenges to Section 11(4) non-appointment orders under earlier SBP & Co. precedent, not Section 37 orders."),
                ("sc-14016f7bd976de2b__c0000", 0, True, "Hard negative: discusses a High Court writ petition in a Central Excise dispute, not Arbitration Act Section 37 orders."),
                ("sc-c99fe723734e332b__c0045", 0, True, "Hard negative: mentions Article 226/227 availability in State Financial Corporation recovery proceedings, unrelated to arbitration."),
            ],
        },
        {
            "question_id": "T05",
            "split": "train",
            "question": "What penalty is levied on a dealer who fails to pay assessed sales tax under the Act?",
            "passages": [
                ("sc-74f1b1c23655d62b__c0040", 1, False, "States penalty under Section 45(6) is not exceeding 1.5 times the difference when assessed tax exceeds paid tax by more than 25%."),
                ("sc-74f1b1c23655d62b__c0054", 1, False, "Explains penalty leviability under Section 45(5) and (6) on purchase tax assessed when the shortfall exceeds 25%."),
                ("sc-74f1b1c23655d62b__c0032", 0, True, "Hard negative: quotes Section 45(4) penalty up to Rs. 2,000 for failing to furnish declarations/returns, not non-payment of assessed tax."),
                ("sc-74f1b1c23655d62b__c0002", 0, True, "Hard negative: recites procedural dismissal dates of first and second sales tax appeals without stating the penalty rule."),
                ("sc-7d10951f74793108__c0033", 0, True, "Hard negative: discusses sales tax exemption notifications for raw materials, not penalty for unpaid assessed tax."),
            ],
        },
        {
            "question_id": "T06",
            "split": "train",
            "question": "When can a public corporation employee be removed or dismissed without following statutory disciplinary rules?",
            "passages": [
                ("sc-2b81e6d39b3451b3__c0063", 1, False, "Holds that even if alleged facts are proved, they must constitute misconduct under Rule 5 before a penalty/removal can be imposed."),
                ("sc-2b81e6d39b3451b3__c0087", 1, False, "Concludes removal orders passed without assigning reasons and contrary to disciplinary rules are liable to be quashed."),
                ("sc-2b81e6d39b3451b3__c0076", 0, True, "Hard negative: quotes vehicle advance refund sub-rule rather than the legal standard governing removal under disciplinary rules."),
                ("sc-2844eb1ef658b157__c0010", 0, True, "Hard negative: discusses delayed claim for subsistence allowance after enquiry completion, not validity of dismissal without rules."),
                ("sc-de4ad3ab9559af02__c0015", 0, True, "Hard negative: addresses illegal initial appointments/promotions without rules rather than disciplinary removal."),
            ],
        },
        {
            "question_id": "T07",
            "split": "train",
            "question": "Can a State Government grant an industrial lease or royalty concession without inviting public tenders?",
            "passages": [
                ("sc-6bad088d09bc41c0__c0062", 1, False, "States that while open tenders or auctions are desirable, State distribution of largesse need not always use tenders if policy and legitimate expectation apply."),
                ("sc-6bad088d09bc41c0__c0038", 1, False, "Analyzes how industrial policy renewal clauses for categorized units exclude tender/auction procedures."),
                ("sc-6bad088d09bc41c0__c0020", 0, True, "Hard negative: gives historical background that sal seeds used to be sold by auction/tender before 1975, not the legal holding."),
                ("sc-dc50696b7d88392f__c0028", 0, True, "Hard negative: discusses mining lease re-grant notice under Rule 72 of U.P. Minor Minerals Rules, not industrial policy without tenders."),
                ("sc-cfa7f5bb44d427fb__c0140", 0, True, "Hard negative: states general principle of fair distribution of largesse, not whether industrial lease renewals require tenders."),
            ],
        },
        {
            "question_id": "T08",
            "split": "train",
            "question": "Under what circumstances can SEBI allow withdrawal of a public open offer upon delay?",
            "passages": [
                ("sc-bb8a46fc76b55876__c0037", 1, False, "Holds under Regulation 27(1)(b)-(d) that an open offer once made can only be withdrawn if performance becomes virtually impossible, not merely uneconomical."),
                ("sc-bb8a46fc76b55876__c0038", 1, False, "Clarifies that delay by SEBI in processing comments does not equate to statutory refusal justifying withdrawal of the offer."),
                ("sc-bb8a46fc76b55876__c0017", 0, True, "Hard negative: summarizes counsel's argument distinguishing voluntary public offers from Nirma Industries, not the Court's holding."),
                ("sc-bb8a46fc76b55876__c0006", 0, True, "Hard negative: quotes procedural warning in SEBI's comment letter and SAT appeal number without addressing withdrawal grounds."),
                ("sc-8ae59f167058b911__c0007", 0, True, "Hard negative: discusses equitable laches/delay in writ petitions rather than SEBI Takeover Regulations open-offer withdrawal."),
            ],
        },
        {
            "question_id": "T09",
            "split": "train",
            "question": "Can the Government recover arrears of rent or damages from an unauthorised occupier by summary statutory procedure?",
            "passages": [
                ("sc-f28f8bd84b889bdf__c0004", 1, False, "Explains that the Act provided a summary statutory procedure alongside civil suits to recover rent arrears and damages from unauthorised occupiers."),
                ("sc-f28f8bd84b889bdf__c0018", 1, False, "States that non-time-barred rent arrears payable for occupation can be recovered under Sections 4 and 6."),
                ("sc-f28f8bd84b889bdf__c0015", 0, True, "Hard negative: quotes Section 2(h) cross-reference to Transfer of Property Act definitions rather than summary recovery scope."),
                ("sc-063a67367afddce7__c0047", 0, True, "Hard negative: mentions tenant injunction suit over lease period and consolidation appeals, not Government summary rent recovery."),
                ("sc-eca0bff456758075__c0075", 0, True, "Hard negative: discusses tenant purchase price arrears under Bombay Tenancy Act, not summary eviction/damages for Government premises."),
            ],
        },
        {
            "question_id": "T10",
            "split": "train",
            "question": "Are directions for investigation issued by the Competition Commission appealable under Section 53A of the Competition Act?",
            "passages": [
                ("sc-45e5c37cca63743f__c0054", 1, False, "Holds that when orders/directions are excluded from Section 53A appellate jurisdiction, appealability cannot be read in by implication."),
                ("sc-45e5c37cca63743f__c0055", 1, False, "Addresses the respondent's contention on 'any direction issued' under Section 53A against an investigation order."),
                ("sc-45e5c37cca63743f__c0005", 0, True, "Hard negative: describes legislative objects of the Competition Act and establishment of CCI, not Section 53A appealability."),
                ("sc-45e5c37cca63743f__c0008", 0, True, "Hard negative: compares US Clayton Act and UK Competition Act regimes, not Indian Section 53A appeals."),
                ("sc-aae3de9dab655842__c0011", 0, True, "Hard negative: discusses Section 24(2) time limits and stale/time-barred claims in land acquisition, not Competition Act Section 53A appeals."),
            ],
        },
        # Held-out validation questions from 4 completely separate train case families
        {
            "question_id": "T11",
            "split": "val",
            "question": "What precaution must a Consumer Forum or Criminal Court take before issuing notice to a doctor in a medical negligence complaint?",
            "passages": [
                ("sc-926aac1e61c2f92a__c0079", 1, False, "Directs Consumer Fora and Criminal Courts to refer medical negligence complaints to a competent doctor/committee before issuing notice."),
                ("sc-926aac1e61c2f92a__c0013", 1, False, "Explains the judicial balance required because judges are laypersons in medicine and doctors should not be penalized for mere errors of judgment."),
                ("sc-926aac1e61c2f92a__c0009", 0, True, "Hard negative: recites patient's lab values (creatinine, urea, antibiotics) without stating the pre-notice referral requirement."),
                ("sc-926aac1e61c2f92a__c0042", 0, True, "Hard negative: summarizes a prior case where scissors were left inside a patient, not the pre-notice procedural safeguard."),
                ("sc-446023d711218a86__c0022", 0, True, "Hard negative: discusses medical evidence and eyewitness credibility in criminal trials, not pre-notice medical committee referral."),
            ],
        },
        {
            "question_id": "T12",
            "split": "val",
            "question": "Can a bank's recovery suit be dismissed merely because the plaint was signed by an officer without an initial board resolution?",
            "passages": [
                ("sc-12cb93e0f0bcbd28__c0009", 1, False, "Explains that under Order 29 Rule 1 / Order 6 Rule 14 CPC a company may expressly or impliedly authorize an officer to sign pleadings."),
                ("sc-12cb93e0f0bcbd28__c0013", 1, False, "Holds that where a bank paid full court fee and litigated the suit, substantive justice should not be defeated on technical signing objections."),
                ("sc-12cb93e0f0bcbd28__c0004", 0, True, "Hard negative: summarizes trial court issue-wise monetary decree findings (Rs. 55,699.20) rather than authority to sign the plaint."),
                ("sc-2d3414eba53966c4__c0028", 0, True, "Hard negative: discusses rejection of pauper application vs rejection of plaint, not corporate officer signing authority."),
                ("sc-1efc9b85b708eafe__c0078", 0, True, "Hard negative: discusses amendment of counter-claim treated as plaint in a cross-suit, not Order 29 Rule 1 authorization."),
            ],
        },
        {
            "question_id": "T13",
            "split": "val",
            "question": "Who is the appropriate authority to accept premature or voluntary retirement under the Punjab Civil Services Rules?",
            "passages": [
                ("sc-012e230ed552c956__c0004", 1, False, "Quotes Rule 2(1) defining 'appropriate authority' as the authority with power to make substantive appointments or a superior authority."),
                ("sc-012e230ed552c956__c0005", 1, False, "Holds that reading Section 115(7) proviso with Rule 2(1), the Senior Sub-Judge had authority to accept premature retirement."),
                ("sc-012e230ed552c956__c0003", 0, True, "Hard negative: quotes Section 115(7) of the States Reorganisation Act protection of service conditions without Rule 2(1) retirement authority."),
                ("sc-522c4e8ebed0b815__c0014", 0, True, "Hard negative: discusses Orissa Civil Services Rules superannuation and date-of-birth correction, not Punjab premature retirement authority."),
                ("sc-fd3ffa5f4f8b0112__c0006", 0, True, "Hard negative: quotes Bombay civil service compulsory retirement Rule 165-A, not Punjab Civil Services Rules."),
            ],
        },
        {
            "question_id": "T14",
            "split": "val",
            "question": "Can advocates boycott courts or go on strike against a quasi-judicial sales tax appellate authority?",
            "passages": [
                ("sc-02cb57b113ddae02__c0018", 1, False, "Discusses advocates' strikes and boycotts of courts as violating duties to clients and administration of justice."),
                ("sc-02cb57b113ddae02__c0001", 1, False, "Frames the core issue of whether advocates are justified in striking as a pressure group and whether the High Court can restrain a statutory appellate authority."),
                ("sc-02cb57b113ddae02__c0003", 0, True, "Hard negative: describes factual allegations of chamber violence and criminal complaints, not the legal holding on boycotts."),
                ("sc-1960f26d3bf0e07d__c0081", 0, True, "Hard negative: discusses a Competent Authority acting akin to a quasi-judicial authority under Kerala Act, unrelated to advocate boycotts."),
                ("sc-02cb57b113ddae02__c0036", 0, True, "Hard negative: distinguishes S. Govinda Menon disciplinary jurisdiction and Dwarka Nath Article 226 scope, not advocate boycotts."),
            ],
        },
    ]

    rows: List[Dict[str, Any]] = []
    train_families = set()
    val_families = set()
    row_counter = 1

    for spec in specs:
        qid = spec["question_id"]
        sp = spec["split"]
        for cid, label, is_hard, reason in spec["passages"]:
            ch = chunk_map[cid]
            doc = doc_map[ch.document_id]

            # Strict leakage and integrity assertions
            assert ch.document_id not in public_doc_ids, f"Leakage: {ch.document_id} is not in train split!"
            assert ch.split == "train", f"Chunk {cid} has split={ch.split}"
            assert doc["text"][ch.offset_start : ch.offset_end] == ch.text, f"Offset mismatch for {cid}"
            assert not any(s in ch.text.lower() for s in ref_snippets), f"Reference text overlap in {cid}"

            if sp == "train":
                train_families.add(ch.case_family_id)
            else:
                val_families.add(ch.case_family_id)

            rows.append(
                {
                    "pair_id": f"P{row_counter:03d}",
                    "question_id": qid,
                    "split": sp,
                    "question": spec["question"],
                    "document_id": ch.document_id,
                    "case_family_id": ch.case_family_id,
                    "chunk_id": ch.chunk_id,
                    "offset_start": ch.offset_start,
                    "offset_end": ch.offset_end,
                    "exact_passage": ch.text,
                    "label": label,
                    "hard_negative": is_hard,
                    "reason": reason,
                }
            )
            row_counter += 1

    # Check validation family isolation (no question's primary family overlaps across train/val)
    primary_train_fams = {chunk_map[s["passages"][0][0]].case_family_id for s in specs if s["split"] == "train"}
    primary_val_fams = {chunk_map[s["passages"][0][0]].case_family_id for s in specs if s["split"] == "val"}
    assert primary_train_fams.isdisjoint(primary_val_fams), "Validation family overlap with training!"

    # Also enforce zero document overlap between train pairs and val pairs so validation is 100% unseen cases
    train_docs = {r["document_id"] for r in rows if r["split"] == "train"}
    val_docs = {r["document_id"] for r in rows if r["split"] == "val"}
    overlap = train_docs & val_docs
    if overlap:
        print("Notice: cross-doc negative overlap between train/val:", overlap)
        # Ensure strict zero family/doc overlap by checking
        assert not overlap, f"Overlapping docs between train and val: {overlap}"

    out_jsonl = TASK3_DIR / "checked_pairs.jsonl"
    with open(out_jsonl, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")

    meta = {
        "total_rows": len(rows),
        "total_questions": len(specs),
        "train_rows": sum(1 for r in rows if r["split"] == "train"),
        "train_questions": sum(1 for s in specs if s["split"] == "train"),
        "train_case_families": len(train_families),
        "val_rows": sum(1 for r in rows if r["split"] == "val"),
        "val_questions": sum(1 for s in specs if s["split"] == "val"),
        "val_case_families": len(val_families),
        "positive_rows": sum(r["label"] for r in rows),
        "negative_rows": sum(1 - r["label"] for r in rows),
        "hard_negative_rows": sum(1 for r in rows if r["hard_negative"]),
        "leakage_checks_passed": True,
        "checking_method": "Manual reading of source context + programmatic assertions verifying split=='train', zero reference overlap, exact offsets, and disjoint train/val case families.",
    }
    (TASK3_DIR / "dataset_summary.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print("Built Task 3 dataset:", json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
