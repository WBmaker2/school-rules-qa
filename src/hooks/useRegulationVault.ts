import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AppSettings,
  RegulationCategory,
  RegulationDocument,
} from '../types/rulesQa';
import {
  deleteRegulationFromStore,
  ensureSchoolStore,
  uploadRegulationToStore,
} from '../services/gemini/fileSearchService';
import { formatGeminiError } from '../services/gemini/geminiClient';
import { extractTextFromHwpx } from '../services/hwpx/hwpxTextExtractor';
import { calculateQuotaStatus, checkUploadQuota } from '../services/quotaEstimator';
import {
  deleteLocalPdfBuffer,
  loadDocuments,
  saveDocuments,
  saveLocalPdfBuffer,
} from '../services/storageManager';

export interface UseRegulationVaultParams {
  settings: AppSettings;
  onStoreNameChange: (storeName: string) => void;
}

export function useRegulationVault({
  settings,
  onStoreNameChange,
}: UseRegulationVaultParams) {
  const [documents, setDocuments] = useState<RegulationDocument[]>(() => loadDocuments());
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

  const uploadFiles = useCallback(
    async (
      files: FileList | File[],
      category: RegulationCategory,
      schoolYear: number
    ) => {
      const fileArray = Array.from(files);
      if (fileArray.length === 0) return;

      setUploadError(null);
      setQuotaWarning(null);

      let runningRawTotal = documents.reduce((acc, doc) => acc + doc.sizeBytes, 0);
      let currentStoreName = settings.fileSearchStoreName;

      for (const file of fileArray) {
        const lowerName = file.name.toLowerCase();
        const isHwpx = lowerName.endsWith('.hwpx');
        const isPdf = lowerName.endsWith('.pdf');
        const isTxt = lowerName.endsWith('.txt') || lowerName.endsWith('.md');

        if (!isHwpx && !isPdf && !isTxt) {
          setUploadError(
            `지원하지 않는 파일 형식입니다 (${file.name}). PDF, HWPX, TXT 파일만 업로드할 수 있습니다.`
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

          if (isHwpx) {
            setUploadProgressText(`[${file.name}] HWPX 문단 및 표 구조 추출 중...`);
            const extracted = await extractTextFromHwpx(file, file.name);
            uploadBlob = new Blob([extracted.text], { type: 'text/plain;charset=utf-8' });
            extractedPreview = extracted.preview;
            statsSummary = `구역 ${extracted.sectionCount} · 문단 ${extracted.paragraphCount} · 표 ${extracted.tableCount}`;
          } else if (isPdf) {
            setUploadProgressText(`[${file.name}] 로컬 PDF 미리보기 캐시 준비 중...`);
            const buffer = await file.arrayBuffer();
            hasLocalPdf = await saveLocalPdfBuffer(docId, buffer);
            uploadBlob = new Blob([buffer], { type: 'application/pdf' });
            statsSummary = hasLocalPdf ? 'PDF 원문 · 페이지 미리보기 가능' : 'PDF 원문';
          } else {
            const rawText = await file.text();
            extractedPreview = rawText.slice(0, 400);
            uploadBlob = new Blob([rawText], { type: 'text/plain;charset=utf-8' });
            statsSummary = `${rawText.length.toLocaleString()}자 텍스트`;
          }

          let remoteDocumentName: string | undefined;

          if (settings.apiKey.trim()) {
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
    [documents, settings.apiKey, settings.fileSearchStoreName, settings.schoolName, onStoreNameChange]
  );

  const toggleDocumentSelection = useCallback((docId: string) => {
    setDocuments((prev) =>
      prev.map((doc) => (doc.id === docId ? { ...doc, selected: !doc.selected } : doc))
    );
  }, []);

  const deleteDocument = useCallback(
    async (docId: string) => {
      const target = documents.find((d) => d.id === docId);
      if (!target) return;

      if (target.remoteDocumentName && settings.apiKey.trim()) {
        try {
          await deleteRegulationFromStore(settings.apiKey, target.remoteDocumentName);
        } catch {
          // Proceed with local removal even if remote document was already removed
        }
      }
      if (target.hasLocalPdf) {
        await deleteLocalPdfBuffer(docId);
      }

      setDocuments((prev) => prev.filter((d) => d.id !== docId));
    },
    [documents, settings.apiKey]
  );

  const loadSampleDocuments = useCallback(() => {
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
        uploadedAt: new Date().toISOString(),
        statsSummary: '샘플 체험 규정집 · 42쪽',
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
        uploadedAt: new Date().toISOString(),
        statsSummary: '샘플 HWPX · 문단 68 · 표 6',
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

  return {
    documents,
    quotaStatus,
    uploadProgressText,
    uploadError,
    quotaWarning,
    clearUploadFeedback: () => {
      setUploadError(null);
      setQuotaWarning(null);
    },
    uploadFiles,
    toggleDocumentSelection,
    deleteDocument,
    loadSampleDocuments,
  };
}
