import type {
  AppSettings,
  ChatMessage,
  NoticeSource,
  RegulationDocument,
  SessionTokenStats,
} from '../types/rulesQa';

const KEYS = {
  SETTINGS: 'school_rules_qa:settings:v1',
  DOCUMENTS: 'school_rules_qa:documents:v1',
  NOTICES: 'school_rules_qa:notices:v1',
  MESSAGES_FALLBACK: 'school_rules_qa:messages:v1',
  STATS: 'school_rules_qa:stats:v1',
} as const;

const IDB_NAME = 'school_rules_qa_db';
const IDB_VERSION = 1;
const STORE_KV = 'kv_store';
const STORE_PDF_BLOBS = 'pdf_blobs';

export const DEFAULT_SETTINGS: AppSettings = {
  schoolName: '우리 학교',
  apiKey: '',
  fileSearchStoreName: null,
  enableWebSearchFallback: false,
  deepVerifyMode: false,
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
    return { ...DEFAULT_SETTINGS, ...saved };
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

export function saveSessionStats(stats: SessionTokenStats): void {
  try {
    window.localStorage.setItem(KEYS.STATS, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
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
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadMessages(): Promise<ChatMessage[]> {
  const db = await openDatabase();
  if (db) {
    try {
      const result = await new Promise<ChatMessage[] | undefined>((resolve) => {
        const tx = db.transaction(STORE_KV, 'readonly');
        const req = tx.objectStore(STORE_KV).get('messages');
        req.onsuccess = () => resolve(req.result as ChatMessage[] | undefined);
        req.onerror = () => resolve(undefined);
      });
      if (Array.isArray(result)) {
        return result;
      }
    } catch {
      // Fallback below
    }
  }
  try {
    return safeJsonParse<ChatMessage[]>(
      window.localStorage.getItem(KEYS.MESSAGES_FALLBACK),
      []
    );
  } catch {
    return [];
  }
}

export async function saveMessages(messages: ChatMessage[]): Promise<void> {
  const db = await openDatabase();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_KV, 'readwrite');
        tx.objectStore(STORE_KV).put(messages, 'messages');
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      return;
    } catch {
      // Fallback below
    }
  }
  try {
    window.localStorage.setItem(KEYS.MESSAGES_FALLBACK, JSON.stringify(messages));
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
