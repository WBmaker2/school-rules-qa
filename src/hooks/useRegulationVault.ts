import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AppSettings,
  RegulationCategory,
  RegulationDocument,
  RemoteFileSearchStoreInfo,
} from '../types/rulesQa';
import {
  deleteRegulationFromStore,
  ensureSchoolStore,
  listFileSearchStores,
  syncStoreDocuments,
  uploadRegulationToStore,
} from '../services/gemini/fileSearchService';
import { formatGeminiError } from '../services/gemini/geminiClient';
import {
  canManageVaultDocuments,
  hasActiveAiCredential,
} from '../services/gemini/proxyTransport';
import { extractTextFromHwpx } from '../services/hwpx/hwpxTextExtractor';
import {
  extractTextFromDocx,
  extractTextFromXlsx,
  isLegacyHwpFile,
} from '../services/parsers/officeTextExtractor';
import { scanAndSanitizePii } from '../services/piiSanitizer';
import { calculateQuotaStatus, checkUploadQuota } from '../services/quotaEstimator';
import {
  deleteLocalPdfBuffer,
  deleteLocalTextDocument,
  loadDocuments,
  saveDocuments,
  saveLocalPdfBuffer,
  saveLocalTextDocument,
} from '../services/storageManager';
import type {
  FilePiiDecision,
  FilePiiReviewRequest,
} from '../components/FilePiiReviewModal';

export interface UseRegulationVaultParams {
  settings: AppSettings;
  onStoreNameChange: (storeName: string | null) => void;
  onLegacyHwpDetected?: (fileName: string) => void;
  onRequestPiiReview?: (request: FilePiiReviewRequest) => Promise<FilePiiDecision>;
}

export function useRegulationVault({
  settings,
  onStoreNameChange,
  onLegacyHwpDetected,
  onRequestPiiReview,
}: UseRegulationVaultParams) {
  const [documents, setDocuments] = useState<RegulationDocument[]>(() => loadDocuments());
  const [remoteStores, setRemoteStores] = useState<RemoteFileSearchStoreInfo[]>([]);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [cloudSyncMessage, setCloudSyncMessage] = useState<string | null>(null);
  const [uploadProgressText, setUploadProgressText] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [quotaWarning, setQuotaWarning] = useState<string | null>(null);

  useEffect(() => {
    saveDocuments(documents);
  }, [documents]);

  const quotaStatus = useMemo(
    () => calculateQuotaStatus(documents.map((d) => d.sizeBytes)),
    [documents]
  );

  const syncFromCloudStore = useCallback(
    async (storeNameOverride?: string) => {
      if (!hasActiveAiCredential(settings)) {
        setUploadError('클라우드 Store 동기화를 사용하려면 먼저 상단에서 API 키 또는 학교 프록시를 설정해 주세요.');
        return { syncedCount: 0, storeName: null as string | null };
      }

      setIsSyncingCloud(true);
      setUploadError(null);
      setCloudSyncMessage('클라우드 규정집 Store 목록을 조회 중입니다...');

      try {
        const stores = await listFileSearchStores(settings.apiKey);
        setRemoteStores(stores);

        let targetStoreName = storeNameOverride ?? settings.fileSearchStoreName;

        if (!targetStoreName && stores.length > 0) {
          const matchedBySchool = stores.find((s) =>
            s.displayName.includes(settings.schoolName || '')
          );
          targetStoreName = (matchedBySchool ?? stores[0]).name;
        }

        if (!targetStoreName) {
          setCloudSyncMessage('연결된 클라우드 Store가 없습니다. 첫 규정집 업로드 시 자동 생성됩니다.');
          return { syncedCount: 0, storeName: null };
        }

        if (targetStoreName !== settings.fileSearchStoreName) {
          onStoreNameChange(targetStoreName);
        }

        const remoteDocs = await syncStoreDocuments(settings.apiKey, targetStoreName);

        setDocuments((prev) => {
          const prevByRemoteName = new Map(
            prev
              .filter((d) => d.remoteDocumentName)
              .map((d) => [d.remoteDocumentName!, d])
          );

          const mergedRemote: RegulationDocument[] = remoteDocs.map((rDoc) => {
            const existing = rDoc.remoteDocumentName
              ? prevByRemoteName.get(rDoc.remoteDocumentName)
              : undefined;
            if (!existing) return rDoc;
            return {
              ...rDoc,
              id: existing.id,
              selected: existing.selected,
              hasLocalPdf: existing.hasLocalPdf,
              hasLocalText: existing.hasLocalText,
              extractedTextPreview: existing.extractedTextPreview,
              statsSummary: existing.hasLocalPdf
                ? '클라우드 동기화 · 로컬 PDF 미리보기 가능'
                : existing.hasLocalText
                  ? '클라우드 동기화 · 원문 조항 뷰어 가능'
                  : rDoc.statsSummary,
            };
          });

          // Preserve local-only sample or unindexed documents so nothing is silently lost
          const localOnly = prev.filter((d) => !d.remoteDocumentName && !d.syncedFromCloud);
          return [...mergedRemote, ...localOnly];
        });

        const msg = `클라우드 동기화 완료 (${remoteDocs.length}건 복원)`;
        setCloudSyncMessage(msg);
        return { syncedCount: remoteDocs.length, storeName: targetStoreName };
      } catch (error) {
        const errMsg = formatGeminiError(error);
        setUploadError(`클라우드 동기화 오류: ${errMsg}`);
        setCloudSyncMessage(null);
        return { syncedCount: 0, storeName: null };
      } finally {
        setIsSyncingCloud(false);
      }
    },
    [
      settings,
      onStoreNameChange,
    ]
  );

  const uploadFiles = useCallback(
    async (
      files: FileList | File[],
      category: RegulationCategory,
      schoolYear: number
    ) => {
      if (!canManageVaultDocuments(settings)) {
        setUploadError('현재 일반 교사(읽기 전용) 모드입니다. 규정집 업로드는 관리자 계정에서만 가능합니다.');
        return;
      }

      const fileArray = Array.from(files);
      if (fileArray.length === 0) return;

      setUploadError(null);
      setQuotaWarning(null);

      let runningRawTotal = documents.reduce((acc, doc) => acc + doc.sizeBytes, 0);
      let currentStoreName = settings.fileSearchStoreName;

      for (const file of fileArray) {
        const lowerName = file.name.toLowerCase();

        if (isLegacyHwpFile(file.name)) {
          onLegacyHwpDetected?.(file.name);
          continue;
        }

        const isHwpx = lowerName.endsWith('.hwpx');
        const isDocx = lowerName.endsWith('.docx');
        const isXlsx = lowerName.endsWith('.xlsx');
        const isPdf = lowerName.endsWith('.pdf');
        const isTxt = lowerName.endsWith('.txt') || lowerName.endsWith('.md');

        if (!isHwpx && !isDocx && !isXlsx && !isPdf && !isTxt) {
          setUploadError(
            `지원하지 않는 파일 형식입니다 (${file.name}). PDF, HWPX, DOCX, XLSX, TXT 파일만 업로드할 수 있습니다.`
          );
          continue;
        }

        const quotaCheck = checkUploadQuota(runningRawTotal, file.size);
        if (!quotaCheck.allowed) {
          setUploadError(quotaCheck.reason ?? '무료 저장소 용량 한도를 초과했습니다.');
          continue;
        }
        if (quotaCheck.warning && quotaCheck.reason) {
          setQuotaWarning(quotaCheck.reason);
        }

        const docId = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const originalFormat: RegulationDocument['originalFormat'] = isHwpx
          ? 'hwpx'
          : isDocx
            ? 'docx'
            : isXlsx
              ? 'xlsx'
              : isPdf
                ? 'pdf'
                : 'txt';

        const placeholderDoc: RegulationDocument = {
          id: docId,
          displayName: file.name,
          originalFileName: file.name,
          originalFormat,
          category,
          schoolYear,
          sizeBytes: file.size,
          status: 'indexing',
          selected: true,
          uploadedAt: new Date().toISOString(),
        };

        setDocuments((prev) => [placeholderDoc, ...prev]);

        try {
          let uploadBlob: Blob = file;
          let extractedPreview: string | undefined;
          let statsSummary: string | undefined;
          let hasLocalPdf = false;
          let hasLocalText = false;
          let extractedFullText: string | null = null;

          if (isHwpx) {
            setUploadProgressText(`[${file.name}] HWPX 문단 및 병합 표 구조 추출 중...`);
            const extracted = await extractTextFromHwpx(file, file.name);
            extractedFullText = extracted.text;
            statsSummary = `구역 ${extracted.sectionCount} · 문단 ${extracted.paragraphCount} · 표 ${extracted.tableCount}`;
          } else if (isDocx) {
            setUploadProgressText(`[${file.name}] DOCX 문단 및 표 구조 추출 중...`);
            const extracted = await extractTextFromDocx(file, file.name);
            extractedFullText = extracted.text;
            statsSummary = `DOCX 문단 ${extracted.unitCount} · 표 ${extracted.tableCount}`;
          } else if (isXlsx) {
            setUploadProgressText(`[${file.name}] XLSX 시트·단가표 마크다운 변환 중...`);
            const extracted = await extractTextFromXlsx(file, file.name);
            extractedFullText = extracted.text;
            statsSummary = `XLSX 시트 ${extracted.unitCount} · 표 ${extracted.tableCount}`;
          } else if (isPdf) {
            setUploadProgressText(`[${file.name}] 로컬 PDF 미리보기 캐시 및 PII 사전 검사 중...`);
            const buffer = await file.arrayBuffer();
            // Lightweight PII pre-scan on first 12 pages of PDF
            let pdfSampleText = '';
            try {
              const pdfjs = await import('pdfjs-dist');
              pdfjs.GlobalWorkerOptions.workerSrc = new URL(
                'pdfjs-dist/build/pdf.worker.min.mjs',
                import.meta.url
              ).toString();
              const pdf = await pdfjs.getDocument({ data: buffer.slice(0) }).promise;
              const pagesToScan = Math.min(pdf.numPages, 12);
              const chunks: string[] = [];
              for (let p = 1; p <= pagesToScan; p += 1) {
                const page = await pdf.getPage(p);
                const content = await page.getTextContent();
                chunks.push(content.items.map((it) => ('str' in it ? it.str : '')).join(' '));
              }
              pdfSampleText = chunks.join('\n');
            } catch {
              // Ignore PDF text scan errors on scanned image PDFs
            }

            const pdfPii = pdfSampleText ? scanAndSanitizePii(pdfSampleText) : null;
            if (pdfPii?.hasPii && onRequestPiiReview) {
              const decision = await onRequestPiiReview({
                fileName: file.name,
                targetLabel: '규정집 서고',
                canAutoMask: false,
                scanResult: pdfPii,
              });
              if (decision === 'cancel') {
                setDocuments((prev) => prev.filter((d) => d.id !== docId));
                continue;
              }
              if (decision === 'mask_and_upload') {
                extractedFullText = `[문서명: ${file.name} / 비식별 마스킹 텍스트]\n\n${pdfPii.sanitizedText}`;
                statsSummary = 'PDF 비식별 마스킹 텍스트 업로드';
              }
            }

            if (!extractedFullText) {
              hasLocalPdf = await saveLocalPdfBuffer(docId, buffer);
              uploadBlob = new Blob([buffer], { type: 'application/pdf' });
              statsSummary = hasLocalPdf ? 'PDF 원문 · 페이지 미리보기 가능' : 'PDF 원문';
            }
          } else {
            extractedFullText = await file.text();
            statsSummary = `${extractedFullText.length.toLocaleString()}자 텍스트`;
          }

          // Pre-upload PII scan for extracted text formats (HWPX/DOCX/XLSX/TXT)
          if (extractedFullText !== null) {
            const piiScan = scanAndSanitizePii(extractedFullText);
            if (piiScan.hasPii && onRequestPiiReview) {
              const decision = await onRequestPiiReview({
                fileName: file.name,
                targetLabel: '규정집 서고',
                canAutoMask: true,
                scanResult: piiScan,
              });
              if (decision === 'cancel') {
                setDocuments((prev) => prev.filter((d) => d.id !== docId));
                continue;
              }
              if (decision === 'mask_and_upload') {
                extractedFullText = piiScan.sanitizedText;
                statsSummary = `${statsSummary ?? ''} · PII 비식별화 적용`;
              }
            }

            uploadBlob = new Blob([extractedFullText], { type: 'text/plain;charset=utf-8' });
            extractedPreview = extractedFullText.slice(0, 400);
            hasLocalText = await saveLocalTextDocument(docId, extractedFullText);
            if (hasLocalText) {
              statsSummary = `${statsSummary ? `${statsSummary} · ` : ''}원문 뷰어 가능`;
            }
          }

          let remoteDocumentName: string | undefined;

          if (hasActiveAiCredential(settings)) {
            setUploadProgressText(`[${file.name}] 학교 규정집 Store 확인 중...`);
            currentStoreName = await ensureSchoolStore(
              settings.apiKey,
              currentStoreName,
              settings.schoolName
            );
            if (currentStoreName !== settings.fileSearchStoreName) {
              onStoreNameChange(currentStoreName);
            }

            const uploadRes = await uploadRegulationToStore({
              apiKey: settings.apiKey,
              storeName: currentStoreName,
              fileBlob: uploadBlob,
              displayName: file.name,
              category,
              schoolYear,
              onStatusUpdate: (msg) => setUploadProgressText(`[${file.name}] ${msg}`),
            });
            remoteDocumentName = uploadRes.remoteDocumentName;
          } else {
            statsSummary = `${statsSummary ? `${statsSummary} · ` : ''}로컬 준비(API 키 설정 시 클라우드 색인)`;
          }

          runningRawTotal += file.size;

          setDocuments((prev) =>
            prev.map((d) =>
              d.id === docId
                ? {
                    ...d,
                    status: 'ready',
                    remoteDocumentName,
                    extractedTextPreview: extractedPreview,
                    statsSummary,
                    hasLocalPdf,
                    hasLocalText,
                  }
                : d
            )
          );
        } catch (error) {
          const message = formatGeminiError(error);
          setUploadError(`[${file.name}] ${message}`);
          setDocuments((prev) =>
            prev.map((d) =>
              d.id === docId
                ? {
                    ...d,
                    status: 'error',
                    errorMessage: message,
                    selected: false,
                  }
                : d
            )
          );
        } finally {
          setUploadProgressText(null);
        }
      }
    },
    [
      documents,
      settings,
      onStoreNameChange,
      onLegacyHwpDetected,
      onRequestPiiReview,
    ]
  );

  const toggleDocumentSelection = useCallback((docId: string) => {
    setDocuments((prev) =>
      prev.map((doc) => (doc.id === docId ? { ...doc, selected: !doc.selected } : doc))
    );
  }, []);

  const deleteDocument = useCallback(
    async (docId: string) => {
      if (!canManageVaultDocuments(settings)) {
        setUploadError('일반 교사(읽기 전용) 모드에서는 규정집을 삭제할 수 없습니다.');
        return;
      }
      const target = documents.find((d) => d.id === docId);
      if (!target) return;

      if (target.remoteDocumentName && hasActiveAiCredential(settings)) {
        try {
          await deleteRegulationFromStore(settings.apiKey, target.remoteDocumentName);
        } catch {
          // Proceed with local removal even if remote document was already removed
        }
      }
      if (target.hasLocalPdf) {
        await deleteLocalPdfBuffer(docId);
      }
      if (target.hasLocalText) {
        await deleteLocalTextDocument(docId);
      }

      setDocuments((prev) => prev.filter((d) => d.id !== docId));
    },
    [documents, settings]
  );

  const loadSampleDocuments = useCallback(() => {
    const sampleAcademicFullText = `[문서명: 2026_우리학교_학업성적관리규정.pdf / 샘플 체험 원문]

제13조(지필평가의 실시)
① 지필평가는 학기당 2회 실시하는 것을 원칙으로 한다.
② 평가 문항은 교육과정 성취기준에 근거하여 공동 출제한다.

제14조(결시생 인정점 부여)
① 지필평가에 결시한 학생은 결시 사유에 따라 학업성적관리위원회 심의를 거쳐 인정점을 부여한다.
② 제1호: 질병으로 인하여 지필평가에 결시한 학생이 의사의 진단서 또는 소견서를 결시일로부터 5일 이내에 제출한 경우, 해당 학기 내 동일 과목 지필평가 성적의 80%를 인정점으로 부여한다.
③ 제2호: 경조사, 천재지변, 학교장 허가 대회 참가 등 출석인정 결석 사유에 해당하는 경우 100%를 인정점으로 부여한다.

제15조(성적 이의신청)
학생 및 학부모는 성적 공개일로부터 3일 이내에 담당 교사에게 이의신청을 할 수 있다.`;

    const sampleServiceFullText = `[문서명: 2025_교직원_복무_매뉴얼.hwpx / 샘플 체험 원문]

제7조(연가 및 병가)
① 교직원의 연가 및 병가는 나이스(NEIS) 개인근무상황신청을 통해 사전 결재를 받아야 한다.

제8조(경조사 휴가)
① 별표 1 — 경조사별 휴가일수: 본인 결혼 5일, 배우자·본인 및 배우자의 부모 사망 5일, 조부모·외조부모 사망 2일. 사유 발생일 전후로 연속하여 실시한다.
② 나이스 복무 상신 시 가족관계증명서 또는 사망진단서·청첩장 등 증빙서류를 첨부한다.

제9조(출장 및 여비)
관내 출장은 4시간 미만 1만원, 4시간 이상 2만원을 지급하며 공용차량 이용 시 1만원을 감액한다.`;

    void saveLocalTextDocument('sample-doc-academic', sampleAcademicFullText);
    void saveLocalTextDocument('sample-doc-service', sampleServiceFullText);

    const sampleDocs: RegulationDocument[] = [
      {
        id: 'sample-doc-academic',
        displayName: '2026_우리학교_학업성적관리규정.pdf',
        originalFileName: '2026_우리학교_학업성적관리규정.pdf',
        originalFormat: 'pdf',
        category: '학업성적',
        schoolYear: 2026,
        sizeBytes: 2_450_000,
        status: 'ready',
        selected: true,
        hasLocalText: true,
        uploadedAt: new Date().toISOString(),
        statsSummary: '샘플 체험 규정집 · 42쪽 · 원문 뷰어 가능',
        extractedTextPreview:
          '제14조(인정점 부여) 질병으로 인하여 지필평가에 결시한 학생이 의사의 진단서를 5일 이내 제출한 경우 80%를 인정점으로 부여한다.',
      },
      {
        id: 'sample-doc-service',
        displayName: '2025_교직원_복무_매뉴얼.hwpx',
        originalFileName: '2025_교직원_복무_매뉴얼.hwpx',
        originalFormat: 'hwpx',
        category: '복무',
        schoolYear: 2025,
        sizeBytes: 680_000,
        status: 'ready',
        selected: true,
        hasLocalText: true,
        uploadedAt: new Date().toISOString(),
        statsSummary: '샘플 HWPX · 문단 68 · 표 6 · 원문 뷰어 가능',
        extractedTextPreview:
          '제8조(경조사 휴가) 본인 결혼 5일, 부모 사망 5일, 조부모·외조부모 사망 2일. 나이스 복무 상신 시 증빙서류 첨부.',
      },
    ];

    setDocuments((prev) => {
      const existingIds = new Set(prev.map((d) => d.id));
      const additions = sampleDocs.filter((d) => !existingIds.has(d.id));
      return [...additions, ...prev];
    });
  }, []);

  const replaceDocuments = useCallback((nextDocs: RegulationDocument[]) => {
    setDocuments(nextDocs);
  }, []);

  return {
    documents,
    remoteStores,
    isSyncingCloud,
    cloudSyncMessage,
    quotaStatus,
    uploadProgressText,
    uploadError,
    quotaWarning,
    clearUploadFeedback: () => {
      setUploadError(null);
      setQuotaWarning(null);
      setCloudSyncMessage(null);
    },
    syncFromCloudStore,
    uploadFiles,
    toggleDocumentSelection,
    deleteDocument,
    loadSampleDocuments,
    replaceDocuments,
  };
}
