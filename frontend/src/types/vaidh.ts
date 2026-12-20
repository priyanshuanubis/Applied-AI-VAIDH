export type MatterId = 'matter-a' | 'matter-b';
export type ReplyVersion = 'v1' | 'v2';
export type TabKey = 'documents' | 'search' | 'reranker' | 'matter' | 'system';
export type ExtractionMode = 'auto' | 'native' | 'ocr';
export type RetrieverMethod = 'hybrid' | 'sparse' | 'dense' | 'reranked';

export interface SimulationFlags {
  unreadablePdf: boolean;
  unavailableModel: boolean;
}

export interface NerEntity {
  text: string;
  label: 'AMOUNT' | 'DATE' | 'LAW_REFERENCE' | 'PERSON_ORG' | 'NEGATION' | string;
  offset_start: number;
  offset_end: number;
  method: string;
}

export interface DocumentRecord {
  document_id: string;
  version_id: string;
  title: string;
  path: string;
  page: number;
  language: string;
  scope: 'shared_public' | 'private_matter';
  matter_id: MatterId | null;
  sha256: string;
  preview_url: string;
  method_used: string;
  native_text: string;
  ocr_text: string;
  final_text: string;
  is_corrupted: boolean;
  corruption_reason: string;
  switched_to_ocr: boolean;
  entities: NerEntity[];
}

export interface SearchHit {
  rank: number;
  chunk_id: string;
  document_id: string;
  title: string;
  text: string;
  score: number;
  method: string;
  from_graph: boolean;
  offset_start: number;
  offset_end: number;
  court: string | null;
  decision_date: string | null;
  document_type: string | null;
  pdf_path: string | null;
  pdf_page: number | null;
}

export interface CitedAnswer {
  question: string;
  sufficient: boolean;
  answer_text: string;
  citations: Array<{
    document_id: string;
    title: string;
    chunk_id: string;
    offset_start: number;
    offset_end: number;
    pdf_path: string | null;
    pdf_page: number | null;
  }>;
  limiting_evidence_included: boolean;
  reason?: string;
}

export interface GraphPathItem {
  source: string;
  relation: string;
  target: string;
  status: string;
  document_id?: string;
  section?: string;
}

export interface SearchResponse {
  query_id: string;
  question: string;
  is_petition_derived: boolean;
  filters: {
    court: string | null;
    decision_date_to: string | null;
    document_type: string | null;
    includes_null_metadata: boolean;
  };
  hits: SearchHit[];
  answer: CitedAnswer;
  graph_info: {
    seed_nodes: string[];
    examined_paths: GraphPathItem[];
    ambiguous_entity_notes: string[];
  } | null;
}

export interface CheckedPairRow {
  pair_id: string;
  question_id: string;
  split: 'train' | 'val';
  document_id: string;
  case_family_id: string;
  label: number;
  hard_negative: boolean;
  reason: string;
}

export interface PaymentEvidence {
  document_id: string;
  version_id: string;
  source_file: string;
  page: number;
  offset_start: number;
  offset_end: number;
  exact_text: string;
  attributed_to: string;
}

export interface PaymentComparisonRow {
  field: string;
  petition_value: string;
  petition_speaker: string;
  petition_evidence: PaymentEvidence | null;
  response_value: string;
  response_speaker: string;
  response_evidence: PaymentEvidence | null;
  disagreement_flag: boolean;
  note: string;
}

export interface ClaimCheckRow {
  claim_id: string;
  matter_id: string;
  claim: string;
  cited_doc: string;
  cited_version: string | null;
  predicted_decision: string;
  reason: string;
  evidence_exposed: boolean;
  expected_binary: string;
  reference_status: string;
  correct: boolean;
}

export interface TranscriptTurn {
  turn_id: string;
  speaker: string;
  text: string;
  predicted_role: string;
  roles?: string[];
}
