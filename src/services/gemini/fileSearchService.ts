import {
  REGULATION_CATEGORIES,
  type RegulationCategory,
  type RegulationDocument,
  type RemoteFileSearchStoreInfo,
} from '../../types/rulesQa';
import { createGeminiClient, delayMs, EMBEDDING_MODEL } from './geminiClient';

export interface UploadedRegulationResult {
  storeName: string;
  remoteDocumentName?: string;
}

function isValidCategory(value: unknown): value is RegulationCategory {
  return (
    typeof value === 'string' &&
    (REGULATION_CATEGORIES as readonly string[]).includes(value)
  );
}

export async function listFileSearchStores(
  apiKey: string
): Promise<RemoteFileSearchStoreInfo[]> {
  const ai = createGeminiClient(apiKey);
  const pager = await ai.fileSearchStores.list();
  const stores: RemoteFileSearchStoreInfo[] = [];

  for await (const store of pager) {
    if (!store?.name) continue;
    stores.push({
      name: store.name,
      displayName: store.displayName || store.name,
      embeddingModel: store.embeddingModel,
      activeDocumentsCount: store.activeDocumentsCount
        ? Number(store.activeDocumentsCount)
        : 0,
      sizeBytes: store.sizeBytes ? Number(store.sizeBytes) : undefined,
      createTime: store.createTime,
    });
  }

  return stores;
}

export async function syncStoreDocuments(
  apiKey: string,
  storeName: string
): Promise<RegulationDocument[]> {
  const ai = createGeminiClient(apiKey);
  const pager = await ai.fileSearchStores.documents.list({ parent: storeName });
  const results: RegulationDocument[] = [];

  for await (const doc of pager) {
    if (!doc?.name) continue;

    let category: RegulationCategory = '기타';
    let schoolYear = new Date().getFullYear();

    if (Array.isArray(doc.customMetadata)) {
      for (const meta of doc.customMetadata) {
        if (meta.key === 'category' && isValidCategory(meta.stringValue)) {
          category = meta.stringValue;
        }
        if (meta.key === 'schoolYear' && typeof meta.numericValue === 'number') {
          schoolYear = meta.numericValue;
        }
      }
    }

    const displayName = doc.displayName || doc.name.split('/').pop() || '클라우드 규정집';
    const lowerName = displayName.toLowerCase();
    const originalFormat: RegulationDocument['originalFormat'] = lowerName.endsWith('.hwpx')
      ? 'hwpx'
      : lowerName.endsWith('.pdf')
        ? 'pdf'
        : 'txt';

    const stateStr = String(doc.state ?? '').toUpperCase();
    const status: RegulationDocument['status'] = stateStr.includes('FAILED')
      ? 'error'
      : stateStr.includes('PENDING')
        ? 'indexing'
        : 'ready';

    results.push({
      id: `cloud-${doc.name.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
      displayName,
      originalFileName: displayName,
      originalFormat,
      category,
      schoolYear,
      sizeBytes: doc.sizeBytes ? Number(doc.sizeBytes) : 0,
      remoteDocumentName: doc.name,
      status,
      selected: status === 'ready',
      uploadedAt: doc.createTime || new Date().toISOString(),
      statsSummary: '클라우드 Store 동기화 완료',
      syncedFromCloud: true,
    });
  }

  return results;
}

export async function ensureSchoolStore(
  apiKey: string,
  existingStoreName: string | null,
  schoolName: string
): Promise<string> {
  const ai = createGeminiClient(apiKey);

  if (existingStoreName) {
    try {
      const store = await ai.fileSearchStores.get({ name: existingStoreName });
      if (store?.name) {
        return store.name;
      }
    } catch {
      // Store was deleted or inaccessible; create a fresh one below
    }
  }

  const created = await ai.fileSearchStores.create({
    config: {
      displayName: `${schoolName || '우리학교'}-regulations-store`,
      embeddingModel: EMBEDDING_MODEL,
    },
  });

  if (!created?.name) {
    throw new Error('File Search Store 생성에 실패했습니다.');
  }

  return created.name;
}

export async function uploadRegulationToStore(params: {
  apiKey: string;
  storeName: string;
  fileBlob: Blob;
  displayName: string;
  category: RegulationCategory;
  schoolYear: number;
  onStatusUpdate?: (message: string) => void;
}): Promise<UploadedRegulationResult> {
  const ai = createGeminiClient(params.apiKey);

  params.onStatusUpdate?.('Gemini File Search Store에 문서 업로드 중...');

  let operation = await ai.fileSearchStores.uploadToFileSearchStore({
    file: params.fileBlob,
    fileSearchStoreName: params.storeName,
    config: {
      displayName: params.displayName,
      customMetadata: [
        { key: 'category', stringValue: params.category },
        { key: 'schoolYear', numericValue: params.schoolYear },
        { key: 'sourceType', stringValue: 'school_regulation' },
      ],
    },
  });

  let pollCount = 0;
  const maxPolls = 60;
  while (!operation.done && pollCount < maxPolls) {
    pollCount += 1;
    params.onStatusUpdate?.(`벡터 색인 생성 중... (${pollCount * 3}초 경과)`);
    await delayMs(3000);
    operation = await ai.operations.get({ operation });
  }

  if (!operation.done) {
    throw new Error('문서 색인이 시간 초과되었습니다. 잠시 후 서고 새로고침으로 확인해 주세요.');
  }

  if (operation.error) {
    const errMsg =
      typeof operation.error === 'object' && 'message' in operation.error
        ? String((operation.error as { message?: string }).message)
        : JSON.stringify(operation.error);
    throw new Error(`문서 색인 오류: ${errMsg}`);
  }

  const remoteDocumentName =
    (operation.response as { documentName?: string; name?: string } | undefined)?.documentName ??
    (operation.response as { name?: string } | undefined)?.name;

  return {
    storeName: params.storeName,
    remoteDocumentName,
  };
}

export async function deleteRegulationFromStore(
  apiKey: string,
  remoteDocumentName: string
): Promise<void> {
  const ai = createGeminiClient(apiKey);
  await ai.fileSearchStores.documents.delete({
    name: remoteDocumentName,
    config: { force: true },
  });
}

function detectImageMimeType(bytes: Uint8Array): string {
  if (bytes.length >= 4) {
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
      return 'image/png';
    }
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return 'image/jpeg';
    }
    if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) {
      return 'image/webp';
    }
  }
  return 'image/png';
}

export async function downloadCitationMediaObjectUrl(
  apiKey: string,
  mediaId: string
): Promise<string> {
  const ai = createGeminiClient(apiKey);
  const bytes = await ai.fileSearchStores.downloadMedia(mediaId);
  const mimeType = detectImageMimeType(bytes);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mimeType });
  return URL.createObjectURL(blob);
}
