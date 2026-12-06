export type RegulationCategory =
  | '학업성적'
  | '복무'
  | '생활규정'
  | '방과후/돌봄'
  | '예산/회계'
  | '기타';

export const REGULATION_CATEGORIES: RegulationCategory[] = [
  '학업성적',
  '복무',
  '생활규정',
  '방과후/돌봄',
  '예산/회계',
  '기타',
];

export type SessionCategory = RegulationCategory | '전체';

export type RegulationIndexStatus = 'indexing' | 'ready' | 'error';

export interface RegulationDocument {
  id: string;
  displayName: string;
  originalFileName: string;
  originalFormat: 'pdf' | 'hwpx' | 'docx' | 'xlsx' | 'txt';
  category: RegulationCategory;
  schoolYear: number;
  sizeBytes: number;
  /** Indexed document resource name returned by File Search Store (if uploaded to Gemini) */
  remoteDocumentName?: string;
  status: RegulationIndexStatus;
  errorMessage?: string;
  selected: boolean;
  uploadedAt: string;
  /** Optional preview of extracted text (for HWPX/TXT or local demo fallback) */
  extractedTextPreview?: string;
  /** Number of pages or extracted tables summary */
  statsSummary?: string;
  /** Whether a local PDF binary is cached in IndexedDB for side-panel page preview */
  hasLocalPdf?: boolean;
  /** Whether extracted full text (HWPX/TXT) is cached in IndexedDB for article context viewer */
  hasLocalText?: boolean;
  /** Whether synced from cloud File Search Store */
  syncedFromCloud?: boolean;
}

export interface RemoteFileSearchStoreInfo {
  name: string;
  displayName: string;
  embeddingModel?: string;
  activeDocumentsCount: number;
  sizeBytes?: number;
  createTime?: string;
}

export type NoticeFetchStatus = 'idle' | 'success' | 'error' | 'paywall' | 'unsafe';

export interface NoticeFallbackAttachment {
  id: string;
  title: string;
  sourceType: 'pasted_text' | 'hwpx_file' | 'docx_file' | 'xlsx_file' | 'pdf_file' | 'txt_file';
  fileName?: string;
  extractedText: string;
  addedAt: string;
}

export interface NoticeSource {
  id: string;
  url: string;
  label?: string;
  status: NoticeFetchStatus;
  selected: boolean;
  addedAt: string;
  lastCheckedAt?: string;
  statusMessage?: string;
  fallbackAttachment?: NoticeFallbackAttachment;
}

export type CrossCheckVerdict =
  | 'MATCH'
  | 'NOTICE_SUPERSEDES'
  | 'CONFLICT_REVIEW_NEEDED'
  | 'INSUFFICIENT_DATA';

export type ConfidenceLevel = 'HIGH_GROUNDED' | 'PARTIAL' | 'UNVERIFIED';

export interface SchoolRuleRef {
  docName: string;
  articleRef: string;
  exactQuote: string;
  interpretation: string;
  pageNumber?: number;
}

export interface OfficeNoticeRef {
  noticeTitle: string;
  url: string;
  effectiveDate?: string | null;
  exactQuote: string;
  keyChange: string;
}

export interface NationalLawRef {
  lawName: string;
  articleRef: string;
  effectiveDate?: string | null;
  exactQuote: string;
  hierarchyNote: string;
  url?: string;
}

export interface ActionChecklistItem {
  stepOrder: number;
  task: string;
  requiredForm?: string | null;
  warningNote?: string | null;
}

export interface CrossCheckAnswer {
  verdict: CrossCheckVerdict;
  confidenceLevel: ConfidenceLevel;
  summaryAnswer: string;
  schoolRuleRefs: SchoolRuleRef[];
  officeNoticeRefs: OfficeNoticeRef[];
  nationalLawRefs?: NationalLawRef[];
  conflictDetail: string | null;
  actionChecklist: ActionChecklistItem[];
  followUpQuestions: string[];
}

export interface BranchASchoolRuleExtract {
  found: boolean;
  matchedArticles: Array<{
    docName: string;
    articleRef: string;
    exactQuote: string;
    summary: string;
    pageNumber?: number | null;
  }>;
  missingReason?: string | null;
}

export interface RevisionComparisonRow {
  id?: string;
  articleRef: string;
  currentClause: string;
  proposedClause: string;
  revisionReason: string;
  basisNotice: string;
}

export interface RevisionDraft {
  regulationName: string;
  committeeName: string;
  effectiveDateProposal: string;
  summaryReason: string;
  rows: RevisionComparisonRow[];
  generatedAt: string;
  isDemo?: boolean;
}

export type AuditSeverity = 'CONFLICT_CRITICAL' | 'NOTICE_SUPERSEDES' | 'ALIGNED';

export interface AuditFindingItem {
  id: string;
  severity: AuditSeverity;
  regulationDocName: string;
  articleRef: string;
  currentClause: string;
  noticeTitle: string;
  noticeUrl?: string;
  effectiveDate?: string | null;
  noticeRequirement: string;
  gapSummary: string;
  suggestedClause: string;
  revisionReason: string;
}

export interface RegulationAuditReport {
  id: string;
  schoolName: string;
  createdAt: string;
  targetDocNames: string[];
  targetNoticeLabels: string[];
  overallSummary: string;
  findings: AuditFindingItem[];
  usage?: TokenUsageMetrics;
  thoughtSummary?: string;
  isDemo?: boolean;
}

export interface FileCitationItem {
  id: string;
  fileName: string;
  source: string;
  documentUri?: string;
  mediaId?: string;
  pageNumber?: number;
  startIndex?: number;
  endIndex?: number;
  customMetadata?: Record<string, unknown>;
}

export interface UrlCitationItem {
  id: string;
  title: string;
  url: string;
  startIndex?: number;
  endIndex?: number;
}

export interface UrlContextCheckResult {
  url: string;
  status: NoticeFetchStatus;
  isError: boolean;
}

export type QaMode = 'school_only' | 'notice_only' | 'cross_check';

export type PipelineStage =
  | 'idle'
  | 'branch_parallel'
  | 'branch_sequential_fallback'
  | 'branch_school_only'
  | 'branch_notice_only'
  | 'merging'
  | 'done'
  | 'error';

export interface PipelineStepState {
  stage: PipelineStage;
  mode: QaMode;
  message: string;
  rateLimitFallbackUsed?: boolean;
  thoughtSummary?: string;
  streamingActive?: boolean;
}

export interface TokenUsageMetrics {
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  thoughtTokens: number;
  totalTokens: number;
}

export interface SessionTokenStats {
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCachedTokens: number;
  totalThoughtTokens: number;
  turns: number;
  implicitCacheActive: boolean;
  lastInteractionId: string | null;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  createdAt: string;
  question: string;
  mode: QaMode;
  thinkingLevel: 'minimal' | 'medium' | 'high';
  interactionId?: string;
  answer?: CrossCheckAnswer;
  fileCitations?: FileCitationItem[];
  urlCitations?: UrlCitationItem[];
  urlContextResults?: UrlContextCheckResult[];
  usage?: TokenUsageMetrics;
  rateLimitFallbackUsed?: boolean;
  isDemoResponse?: boolean;
  errorMessage?: string;
  checkedSteps?: Record<number, boolean>;
  thoughtSummary?: string;
}

export interface QaSession {
  id: string;
  title: string;
  category: SessionCategory;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
  stats: SessionTokenStats;
}

export interface ActiveCitationSelection {
  messageId: string;
  kind: 'rule' | 'notice' | 'law' | 'file_citation' | 'url_citation';
  index: number;
}

export type HwpxApprovalMode = 'none' | '3col' | '4col';

export interface HwpxExportOptions {
  approvalMode: HwpxApprovalMode;
  includePageNumbers: boolean;
}

export interface PresetQuestionItem {
  category: string;
  text: string;
}

export interface SchoolOnboardingPack {
  schemaVersion: '1.0';
  packName: string;
  regionName: string;
  schoolName: string;
  exportedAt: string;
  notices: Array<{
    url: string;
    label: string;
    selected?: boolean;
    fallbackText?: string;
  }>;
  presetQuestions: PresetQuestionItem[];
}

export interface RegionalOnboardingTemplate {
  regionId: string;
  regionLabel: string;
  domainHint: string;
  description: string;
  pack: SchoolOnboardingPack;
}

export type RegulationDiffChangeType = 'ADDED' | 'MODIFIED' | 'REMOVED';

export interface RegulationDiffItem {
  id: string;
  changeType: RegulationDiffChangeType;
  articleRef: string;
  oldClause: string;
  newClause: string;
  changeSummary: string;
  impactNote: string;
}

export interface RegulationVersionDiffReport {
  id: string;
  schoolName: string;
  oldDocName: string;
  newDocName: string;
  createdAt: string;
  overallSummary: string;
  items: RegulationDiffItem[];
  isDemo?: boolean;
}

export type AdminDocType = 'committee_agenda' | 'parent_letter' | 'staff_notice';

export interface CommitteePacketDraft {
  docType: 'committee_agenda';
  agendaNumber: string;
  committeeName: string;
  title: string;
  meetingDate: string;
  meetingPlace: string;
  proposalReason: string;
  keyPoints: string[];
  resolutionText: string;
  minutesSummary: string;
  memberRoles: string[];
  generatedAt: string;
  isDemo?: boolean;
}

export interface NoticeLetterDraft {
  docType: 'parent_letter' | 'staff_notice';
  issueNumber: string;
  title: string;
  recipientLabel: string;
  greeting: string;
  effectiveDate: string;
  highlights: Array<{ heading: string; detail: string }>;
  qaItems: Array<{ question: string; answer: string }>;
  contactDepartment: string;
  closingNote: string;
  generatedAt: string;
  isDemo?: boolean;
}

export type ConnectionMode = 'byok' | 'school_proxy';
export type UserRole = 'admin' | 'teacher';

export interface FaqAnalyticsEvent {
  id: string;
  createdAt: string;
  category: string;
  sanitizedQuestion: string;
  verdict: CrossCheckVerdict;
  mode: QaMode;
}

export interface WorkspaceBackupPayload {
  schemaVersion: '1.0';
  exportedAt: string;
  schoolName: string;
  /** Security: apiKey & schoolAccessCode are NEVER stored in workspace backups */
  settings: Omit<AppSettings, 'apiKey' | 'schoolAccessCode'>;
  notices: NoticeSource[];
  documentsMeta: RegulationDocument[];
  sessions: QaSession[];
  auditReports: RegulationAuditReport[];
}

export interface AppSettings {
  schoolName: string;
  apiKey: string;
  connectionMode: ConnectionMode;
  schoolProxyUrl: string;
  schoolAccessCode: string;
  userRole: UserRole;
  fileSearchStoreName: string | null;
  enableWebSearchFallback: boolean;
  enableNationalLawCheck: boolean;
  deepVerifyMode: boolean;
  hwpxApprovalMode: HwpxApprovalMode;
  hwpxIncludePageNumbers: boolean;
  customPresets: PresetQuestionItem[];
}
