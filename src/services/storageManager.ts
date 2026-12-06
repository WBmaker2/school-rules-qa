import { validateWorkspaceBackup } from '../schemas/qaSchemas';
import type {
  AppSettings,
  ChatMessage,
  FaqAnalyticsEvent,
  NoticeSource,
  PresetQuestionItem,
  QaSession,
  RegulationAuditReport,
  RegulationDocument,
  SessionCategory,
  SessionTokenStats,
  WorkspaceBackupPayload,
} from '../types/rulesQa';
import { sanitizeFilename } from './hwpx/xmlEscape';

const KEYS = {
  SETTINGS: 'school_rules_qa:settings:v1',
  DOCUMENTS: 'school_rules_qa:documents:v1',
  NOTICES: 'school_rules_qa:notices:v1',
  MESSAGES_FALLBACK: 'school_rules_qa:messages:v1',
  SESSIONS_FALLBACK: 'school_rules_qa:sessions:v2',
  AUDIT_REPORTS_FALLBACK: 'school_rules_qa:audit_reports:v1',
  FAQ_ANALYTICS_FALLBACK: 'school_rules_qa:faq_analytics:v1',
  BRIEFING_CHECKED: 'school_rules_qa:briefing_checked:v1',
  ACTIVE_SESSION_ID: 'school_rules_qa:active_session_id:v2',
  STATS: 'school_rules_qa:stats:v1',
} as const;

const IDB_NAME = 'school_rules_qa_db';
const IDB_VERSION = 3;
const STORE_KV = 'kv_store';
const STORE_PDF_BLOBS = 'pdf_blobs';
const STORE_TEXT_DOCS = 'text_docs';

// In-memory fallback map when IndexedDB is unavailable (e.g. restricted browsers/tests)
const memoryTextDocs = new Map<string, string>();

export const DEFAULT_PRESET_QUESTIONS: PresetQuestionItem[] = [
  {
    category: '학업성적',
    text: '지필평가 당일 병결 학생의 인정점 산출 기준은?',
  },
  {
    category: '교직원 복무',
    text: '경조사 휴가 일수와 나이스 복무 상신 시 증빙서류는?',
  },
  {
    category: '출장·여비',
    text: '관내 출장과 관외 출장 여비 지급 기준 차이는?',
  },
  {
    category: '방과후·학운위',
    text: '방과후학교 강사 교체 시 학교운영위원회 심의 절차는?',
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  schoolName: '우리 학교',
  apiKey: '',
  connectionMode: 'byok',
  schoolProxyUrl: '',
  schoolAccessCode: '',
  userRole: 'admin',
  fileSearchStoreName: null,
  enableWebSearchFallback: false,
  enableNationalLawCheck: false,
  deepVerifyMode: false,
  hwpxApprovalMode: '3col',
  hwpxIncludePageNumbers: true,
  customPresets: DEFAULT_PRESET_QUESTIONS,
};

export const DEFAULT_STATS: SessionTokenStats = {
  totalInputTokens: 0,
  totalOutputTokens: 0,
  totalCachedTokens: 0,
  totalThoughtTokens: 0,
  turns: 0,
  implicitCacheActive: false,
  lastInteractionId: null,
};

export function createNewSession(
  title = '기본 업무 상담',
  category: SessionCategory = '전체'
): QaSession {
  const now = new Date().toISOString();
  return {
    id: `session-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    category,
    createdAt: now,
    updatedAt: now,
    messages: [],
    stats: { ...DEFAULT_STATS },
  };
}

export function migrateLegacyMessagesToSessions(
  legacyMessages: ChatMessage[],
  legacyStats: SessionTokenStats = DEFAULT_STATS
): QaSession[] {
  const now = new Date().toISOString();
  if (!legacyMessages || legacyMessages.length === 0) {
    return [createNewSession('기본 업무 상담', '전체')];
  }
  const firstQuestion = legacyMessages.find((m) => m.question)?.question ?? '기본 업무 상담';
  const sessionTitle =
    firstQuestion.length > 20 ? `${firstQuestion.slice(0, 20)}…` : firstQuestion;

  return [
    {
      id: 'session-migrated-default',
      title: sessionTitle,
      category: '전체',
      createdAt: legacyMessages[0]?.createdAt ?? now,
      updatedAt: legacyMessages[legacyMessages.length - 1]?.createdAt ?? now,
      messages: legacyMessages,
      stats: { ...DEFAULT_STATS, ...legacyStats },
    },
  ];
}

export function searchSessionsByKeyword(sessions: QaSession[], keyword: string): QaSession[] {
  const q = keyword.trim().toLowerCase();
  if (!q) return sessions;

  return sessions.filter((session) => {
    if (session.title.toLowerCase().includes(q)) return true;
    if (session.category.toLowerCase().includes(q)) return true;
    return session.messages.some((msg) => {
      if (msg.question.toLowerCase().includes(q)) return true;
      if (msg.answer?.summaryAnswer.toLowerCase().includes(q)) return true;
      if (
        msg.answer?.schoolRuleRefs.some(
          (r) =>
            r.docName.toLowerCase().includes(q) ||
            r.articleRef.toLowerCase().includes(q) ||
            r.exactQuote.toLowerCase().includes(q)
        )
      ) {
        return true;
      }
      if (
        msg.answer?.officeNoticeRefs.some(
          (n) =>
            n.noticeTitle.toLowerCase().includes(q) || n.keyChange.toLowerCase().includes(q)
        )
      ) {
        return true;
      }
      return false;
    });
  });
}

function safeJsonParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadSettings(): AppSettings {
  try {
    const saved = safeJsonParse<Partial<AppSettings>>(
      window.localStorage.getItem(KEYS.SETTINGS),
      {}
    );
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      customPresets:
        Array.isArray(saved.customPresets) && saved.customPresets.length > 0
          ? saved.customPresets
          : DEFAULT_PRESET_QUESTIONS,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    window.localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadDocuments(): RegulationDocument[] {
  try {
    return safeJsonParse<RegulationDocument[]>(
      window.localStorage.getItem(KEYS.DOCUMENTS),
      []
    );
  } catch {
    return [];
  }
}

export function saveDocuments(docs: RegulationDocument[]): void {
  try {
    window.localStorage.setItem(KEYS.DOCUMENTS, JSON.stringify(docs));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadNotices(): NoticeSource[] {
  try {
    return safeJsonParse<NoticeSource[]>(window.localStorage.getItem(KEYS.NOTICES), []);
  } catch {
    return [];
  }
}

export function saveNotices(notices: NoticeSource[]): void {
  try {
    window.localStorage.setItem(KEYS.NOTICES, JSON.stringify(notices));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSessionStats(): SessionTokenStats {
  try {
    const saved = safeJsonParse<Partial<SessionTokenStats>>(
      window.localStorage.getItem(KEYS.STATS),
      {}
    );
    return { ...DEFAULT_STATS, ...saved };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export function loadActiveSessionId(): string | null {
  try {
    return window.localStorage.getItem(KEYS.ACTIVE_SESSION_ID);
  } catch {
    return null;
  }
}

export function saveActiveSessionId(sessionId: string): void {
  try {
    window.localStorage.setItem(KEYS.ACTIVE_SESSION_ID, sessionId);
  } catch {
    // Ignore
  }
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_KV)) {
          db.createObjectStore(STORE_KV);
        }
        if (!db.objectStoreNames.contains(STORE_PDF_BLOBS)) {
          db.createObjectStore(STORE_PDF_BLOBS);
        }
        if (!db.objectStoreNames.contains(STORE_TEXT_DOCS)) {
          db.createObjectStore(STORE_TEXT_DOCS);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet<T>(db: IDBDatabase, key: string): Promise<T | undefined> {
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_KV, 'readonly');
    const req = tx.objectStore(STORE_KV).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => resolve(undefined);
  });
}

async function idbPut<T>(db: IDBDatabase, key: string, value: T): Promise<void> {
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_KV, 'readwrite');
    tx.objectStore(STORE_KV).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function loadSessions(): Promise<QaSession[]> {
  const db = await openDatabase();
  if (db) {
    try {
      const existingSessions = await idbGet<QaSession[]>(db, 'sessions');
      if (Array.isArray(existingSessions) && existingSessions.length > 0) {
        return existingSessions;
      }
      // Lossless migration from legacy v1 messages key
      const legacyMessages = await idbGet<ChatMessage[]>(db, 'messages');
      if (Array.isArray(legacyMessages) && legacyMessages.length > 0) {
        const migrated = migrateLegacyMessagesToSessions(legacyMessages, loadSessionStats());
        await idbPut(db, 'sessions', migrated);
        return migrated;
      }
    } catch {
      // Fallback below
    }
  }

  try {
    const fallbackSessions = safeJsonParse<QaSession[]>(
      window.localStorage.getItem(KEYS.SESSIONS_FALLBACK),
      []
    );
    if (fallbackSessions.length > 0) {
      return fallbackSessions;
    }
    const legacyFallbackMsgs = safeJsonParse<ChatMessage[]>(
      window.localStorage.getItem(KEYS.MESSAGES_FALLBACK),
      []
    );
    if (legacyFallbackMsgs.length > 0) {
      return migrateLegacyMessagesToSessions(legacyFallbackMsgs, loadSessionStats());
    }
  } catch {
    // Ignore
  }

  return [createNewSession('기본 업무 상담', '전체')];
}

export async function saveSessions(sessions: QaSession[]): Promise<void> {
  const db = await openDatabase();
  if (db) {
    try {
      await idbPut(db, 'sessions', sessions);
      return;
    } catch {
      // Fallback below
    }
  }
  try {
    window.localStorage.setItem(KEYS.SESSIONS_FALLBACK, JSON.stringify(sessions));
  } catch {
    // Ignore quota error
  }
}

export async function saveLocalPdfBuffer(docId: string, buffer: ArrayBuffer): Promise<boolean> {
  const db = await openDatabase();
  if (!db) return false;
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PDF_BLOBS, 'readwrite');
      tx.objectStore(STORE_PDF_BLOBS).put(buffer, docId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch {
    return false;
  }
}

export async function loadLocalPdfBuffer(docId: string): Promise<ArrayBuffer | null> {
  const db = await openDatabase();
  if (!db) return null;
  try {
    return await new Promise<ArrayBuffer | null>((resolve) => {
      const tx = db.transaction(STORE_PDF_BLOBS, 'readonly');
      const req = tx.objectStore(STORE_PDF_BLOBS).get(docId);
      req.onsuccess = () => resolve((req.result as ArrayBuffer | undefined) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function deleteLocalPdfBuffer(docId: string): Promise<void> {
  const db = await openDatabase();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_PDF_BLOBS, 'readwrite');
      tx.objectStore(STORE_PDF_BLOBS).delete(docId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore
  }
}

export async function saveLocalTextDocument(docId: string, fullText: string): Promise<boolean> {
  memoryTextDocs.set(docId, fullText);
  const db = await openDatabase();
  if (!db) return true;
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_TEXT_DOCS, 'readwrite');
      tx.objectStore(STORE_TEXT_DOCS).put(fullText, docId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch {
    return true;
  }
}

export async function loadLocalTextDocument(docId: string): Promise<string | null> {
  const db = await openDatabase();
  if (db) {
    try {
      const stored = await new Promise<string | null>((resolve) => {
        const tx = db.transaction(STORE_TEXT_DOCS, 'readonly');
        const req = tx.objectStore(STORE_TEXT_DOCS).get(docId);
        req.onsuccess = () => resolve((req.result as string | undefined) ?? null);
        req.onerror = () => resolve(null);
      });
      if (stored !== null) return stored;
    } catch {
      // Fallback below
    }
  }
  return memoryTextDocs.get(docId) ?? null;
}

export async function deleteLocalTextDocument(docId: string): Promise<void> {
  memoryTextDocs.delete(docId);
  const db = await openDatabase();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_TEXT_DOCS, 'readwrite');
      tx.objectStore(STORE_TEXT_DOCS).delete(docId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore
  }
}

export async function listAllLocalTextDocuments(): Promise<Array<{ docId: string; text: string }>> {
  const resultMap = new Map<string, string>(memoryTextDocs);
  const db = await openDatabase();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_TEXT_DOCS, 'readonly');
        const req = tx.objectStore(STORE_TEXT_DOCS).openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (cursor) {
            if (typeof cursor.key === 'string' && typeof cursor.value === 'string') {
              resultMap.set(cursor.key, cursor.value);
            }
            cursor.continue();
          } else {
            resolve();
          }
        };
        req.onerror = () => resolve();
      });
    } catch {
      // ignore
    }
  }
  return Array.from(resultMap.entries()).map(([docId, text]) => ({ docId, text }));
}

export async function loadFaqAnalyticsEvents(): Promise<FaqAnalyticsEvent[]> {
  const db = await openDatabase();
  if (db) {
    try {
      const stored = await idbGet<FaqAnalyticsEvent[]>(db, 'faq_analytics');
      if (Array.isArray(stored)) return stored;
    } catch {
      // Fallback
    }
  }
  try {
    return safeJsonParse<FaqAnalyticsEvent[]>(
      window.localStorage.getItem(KEYS.FAQ_ANALYTICS_FALLBACK),
      []
    );
  } catch {
    return [];
  }
}

export async function saveFaqAnalyticsEvents(events: FaqAnalyticsEvent[]): Promise<void> {
  const trimmed = events.slice(0, 500);
  const db = await openDatabase();
  if (db) {
    try {
      await idbPut(db, 'faq_analytics', trimmed);
      return;
    } catch {
      // Fallback
    }
  }
  try {
    window.localStorage.setItem(KEYS.FAQ_ANALYTICS_FALLBACK, JSON.stringify(trimmed));
  } catch {
    // ignore
  }
}

export function loadBriefingChecked(): Record<string, boolean> {
  try {
    return safeJsonParse<Record<string, boolean>>(
      window.localStorage.getItem(KEYS.BRIEFING_CHECKED),
      {}
    );
  } catch {
    return {};
  }
}

export function saveBriefingChecked(checked: Record<string, boolean>): void {
  try {
    window.localStorage.setItem(KEYS.BRIEFING_CHECKED, JSON.stringify(checked));
  } catch {
    // ignore
  }
}

export async function loadAuditReports(): Promise<RegulationAuditReport[]> {
  const db = await openDatabase();
  if (db) {
    try {
      const stored = await idbGet<RegulationAuditReport[]>(db, 'audit_reports');
      if (Array.isArray(stored)) return stored;
    } catch {
      // Fallback below
    }
  }
  try {
    return safeJsonParse<RegulationAuditReport[]>(
      window.localStorage.getItem(KEYS.AUDIT_REPORTS_FALLBACK),
      []
    );
  } catch {
    return [];
  }
}

export async function saveAuditReports(reports: RegulationAuditReport[]): Promise<void> {
  const trimmed = reports.slice(0, 20);
  const db = await openDatabase();
  if (db) {
    try {
      await idbPut(db, 'audit_reports', trimmed);
      return;
    } catch {
      // Fallback below
    }
  }
  try {
    window.localStorage.setItem(KEYS.AUDIT_REPORTS_FALLBACK, JSON.stringify(trimmed));
  } catch {
    // Ignore quota errors
  }
}

export function buildWorkspaceBackup(params: {
  settings: AppSettings;
  notices: NoticeSource[];
  documents: RegulationDocument[];
  sessions: QaSession[];
  auditReports: RegulationAuditReport[];
}): WorkspaceBackupPayload {
  // Security guarantee: explicitly omit apiKey & schoolAccessCode from settings
  const {
    apiKey: _omittedApiKey,
    schoolAccessCode: _omittedAccessCode,
    ...safeSettings
  } = params.settings;
  void _omittedApiKey;
  void _omittedAccessCode;

  return {
    schemaVersion: '1.0',
    exportedAt: new Date().toISOString(),
    schoolName: safeSettings.schoolName || '우리 학교',
    settings: safeSettings,
    notices: params.notices,
    documentsMeta: params.documents.map((d) => ({
      ...d,
      // Local binary/text caches do not travel in JSON backup
      hasLocalPdf: false,
      hasLocalText: false,
    })),
    sessions: params.sessions,
    auditReports: params.auditReports,
  };
}

export function serializeWorkspaceBackup(payload: WorkspaceBackupPayload): {
  json: string;
  fileName: string;
} {
  const validated = validateWorkspaceBackup(payload);
  // Defense-in-depth: guarantee no sensitive credentials exist anywhere in settings
  const sanitizedSettings = { ...validated.settings } as Record<string, unknown>;
  delete sanitizedSettings.apiKey;
  delete sanitizedSettings.api_key;
  delete sanitizedSettings.schoolAccessCode;
  delete sanitizedSettings.token;

  const finalPayload: WorkspaceBackupPayload = {
    ...validated,
    settings: sanitizedSettings as WorkspaceBackupPayload['settings'],
  };

  const today = new Date().toISOString().slice(0, 10);
  const fileName = `${sanitizeFilename(finalPayload.schoolName)}_전체워크스페이스백업_${today}.json`;

  return {
    json: JSON.stringify(finalPayload, null, 2),
    fileName,
  };
}

export function parseWorkspaceBackupJson(rawJson: string): WorkspaceBackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('올바른 워크스페이스 백업 JSON 형식이 아닙니다.');
  }

  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const obj = { ...(parsed as Record<string, unknown>) };
    delete obj.apiKey;
    delete obj.api_key;
    delete obj.schoolAccessCode;
    delete obj.token;
    if (obj.settings && typeof obj.settings === 'object' && !Array.isArray(obj.settings)) {
      const sObj = { ...(obj.settings as Record<string, unknown>) };
      delete sObj.apiKey;
      delete sObj.api_key;
      delete sObj.schoolAccessCode;
      delete sObj.token;
      obj.settings = sObj;
    }
    return validateWorkspaceBackup(obj);
  }

  return validateWorkspaceBackup(parsed);
}
