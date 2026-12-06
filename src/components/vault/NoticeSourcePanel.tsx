import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  ExternalLink,
  Globe,
  Paperclip,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { NoticeFallbackAttachment, NoticeFetchStatus, NoticeSource } from '../../types/rulesQa';
import { MAX_NOTICE_URLS, validateNoticeUrl } from '../../services/gemini/urlContextService';
import { extractTextFromHwpx } from '../../services/hwpx/hwpxTextExtractor';
import {
  extractTextFromDocx,
  extractTextFromXlsx,
  isLegacyHwpFile,
} from '../../services/parsers/officeTextExtractor';
import { scanAndSanitizePii } from '../../services/piiSanitizer';
import type { FilePiiDecision, FilePiiReviewRequest } from '../FilePiiReviewModal';

interface NoticeSourcePanelProps {
  notices: NoticeSource[];
  isRecheckingUrls?: boolean;
  onAddNotice: (url: string, label?: string) => void;
  onToggleNotice: (noticeId: string) => void;
  onDeleteNotice: (noticeId: string) => void;
  onAttachFallback: (noticeId: string, attachment: NoticeFallbackAttachment) => void;
  onRemoveFallback: (noticeId: string) => void;
  onAddStandaloneFallback: (attachment: NoticeFallbackAttachment) => void;
  onLoadSampleNotice: () => void;
  onRecheckAllUrls?: () => Promise<void>;
  onLegacyHwpDetected?: (fileName: string) => void;
  onRequestPiiReview?: (request: FilePiiReviewRequest) => Promise<FilePiiDecision>;
}

function getStatusBadge(status: NoticeFetchStatus) {
  switch (status) {
    case 'success':
      return {
        label: '정상 로드',
        className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        icon: CheckCircle2,
      };
    case 'paywall':
      return {
        label: '로그인 필요',
        className: 'bg-amber-50 text-amber-800 border-amber-200',
        icon: AlertCircle,
      };
    case 'unsafe':
      return {
        label: '접근 차단됨',
        className: 'bg-rose-50 text-rose-700 border-rose-200',
        icon: AlertCircle,
      };
    case 'error':
      return {
        label: '접근 불가',
        className: 'bg-rose-50 text-rose-700 border-rose-200',
        icon: AlertCircle,
      };
    default:
      return {
        label: '대기',
        className: 'bg-slate-100 text-slate-600 border-slate-200',
        icon: Globe,
      };
  }
}

export function NoticeSourcePanel({
  notices,
  isRecheckingUrls = false,
  onAddNotice,
  onToggleNotice,
  onDeleteNotice,
  onAttachFallback,
  onRemoveFallback,
  onAddStandaloneFallback,
  onLoadSampleNotice,
  onRecheckAllUrls,
  onLegacyHwpDetected,
  onRequestPiiReview,
}: NoticeSourcePanelProps) {
  const [urlInput, setUrlInput] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);

  // Paste fallback dialog state
  const pasteDialogRef = useRef<HTMLDialogElement>(null);
  const [pasteTargetNoticeId, setPasteTargetNoticeId] = useState<string | null>(null);
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteText, setPasteText] = useState('');

  // File fallback input
  const fallbackFileInputRef = useRef<HTMLInputElement>(null);
  const [fileTargetNoticeId, setFileTargetNoticeId] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileProgress, setFileProgress] = useState<string | null>(null);

  const pastePiiScan = scanAndSanitizePii(pasteText);
  const selectedCount = notices.filter((n) => n.selected).length;
  const hasFailedUrl = notices.some(
    (n) => n.status === 'error' || n.status === 'paywall' || n.status === 'unsafe'
  );

  useEffect(() => {
    const dialog = pasteDialogRef.current;
    if (!dialog) return;
    if (pasteModalOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [pasteModalOpen]);

  const handleAddUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setUrlError(null);

    if (notices.length >= MAX_NOTICE_URLS) {
      setUrlError(`교육청 공지 URL은 최대 ${MAX_NOTICE_URLS}개까지 등록할 수 있습니다.`);
      return;
    }

    const check = validateNoticeUrl(urlInput);
    if (!check.valid) {
      setUrlError(check.error ?? '유효한 URL이 아닙니다.');
      return;
    }

    if (notices.some((n) => n.url === check.normalized)) {
      setUrlError('이미 등록된 공지 URL입니다.');
      return;
    }

    onAddNotice(check.normalized);
    setUrlInput('');
  };

  const openPasteModal = (noticeId: string | null) => {
    const target = noticeId ? notices.find((n) => n.id === noticeId) : null;
    setPasteTargetNoticeId(noticeId);
    setPasteTitle(target?.fallbackAttachment?.title ?? target?.label ?? '교육청 공지 본문');
    setPasteText(target?.fallbackAttachment?.extractedText ?? '');
    setPasteModalOpen(true);
  };

  const handleSavePaste = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteText.trim()) return;

    const attachment: NoticeFallbackAttachment = {
      id: `fb-${Date.now()}`,
      title: pasteTitle.trim() || '교육청 공지 본문',
      sourceType: 'pasted_text',
      extractedText: pasteText.trim(),
      addedAt: new Date().toISOString(),
    };

    if (pasteTargetNoticeId) {
      onAttachFallback(pasteTargetNoticeId, attachment);
    } else {
      onAddStandaloneFallback(attachment);
    }
    setPasteModalOpen(false);
  };

  const triggerFallbackFile = (noticeId: string | null) => {
    setFileTargetNoticeId(noticeId);
    setFileError(null);
    fallbackFileInputRef.current?.click();
  };

  const handleFallbackFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFileError(null);
    if (isLegacyHwpFile(file.name)) {
      onLegacyHwpDetected?.(file.name);
      return;
    }
    const lower = file.name.toLowerCase();

    try {
      let extractedText = '';
      let sourceType: NoticeFallbackAttachment['sourceType'] = 'txt_file';

      if (lower.endsWith('.hwpx')) {
        const res = await extractTextFromHwpx(file, file.name);
        extractedText = res.text;
        sourceType = 'hwpx_file';
      } else if (lower.endsWith('.docx')) {
        const res = await extractTextFromDocx(file, file.name);
        extractedText = res.text;
        sourceType = 'docx_file';
      } else if (lower.endsWith('.xlsx')) {
        const res = await extractTextFromXlsx(file, file.name);
        extractedText = res.text;
        sourceType = 'xlsx_file';
      } else if (lower.endsWith('.txt') || lower.endsWith('.md')) {
        extractedText = await file.text();
        sourceType = 'txt_file';
      } else if (lower.endsWith('.pdf')) {
        // Extract text client-side using pdfjs-dist (up to 100 pages with progress)
        setFileProgress(`[${file.name}] PDF 문서 읽는 중...`);
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          'pdfjs-dist/build/pdf.worker.min.mjs',
          import.meta.url
        ).toString();
        const buffer = await file.arrayBuffer();
        const pdf = await pdfjs.getDocument({ data: buffer }).promise;
        const pageTexts: string[] = [];
        const maxPages = Math.min(pdf.numPages, 100);
        for (let p = 1; p <= maxPages; p += 1) {
          if (p === 1 || p % 5 === 0 || p === maxPages) {
            setFileProgress(`[${file.name}] PDF 텍스트 추출 중 (${p}/${maxPages}쪽)...`);
          }
          const page = await pdf.getPage(p);
          const content = await page.getTextContent();
          const text = content.items
            .map((item) => ('str' in item ? item.str : ''))
            .join(' ');
          pageTexts.push(`[${p}쪽]\n${text}`);
        }
        const truncationNote =
          pdf.numPages > 100
            ? `\n\n[※ 전체 ${pdf.numPages}쪽 중 100쪽까지 추출됨]`
            : '';
        extractedText = `[공지 PDF: ${file.name} / ${pdf.numPages}쪽]\n\n${pageTexts.join('\n\n')}${truncationNote}`;
        sourceType = 'pdf_file';
      } else {
        setFileError('HWPX, DOCX, XLSX, PDF, TXT 파일만 첨부할 수 있습니다.');
        return;
      }

      // Pre-upload PII check for notice attachments
      const piiScan = scanAndSanitizePii(extractedText);
      if (piiScan.hasPii && onRequestPiiReview) {
        const decision = await onRequestPiiReview({
          fileName: file.name,
          targetLabel: '공지 첨부',
          canAutoMask: true,
          scanResult: piiScan,
        });
        if (decision === 'cancel') return;
        if (decision === 'mask_and_upload') {
          extractedText = piiScan.sanitizedText;
        }
      }

      const attachment: NoticeFallbackAttachment = {
        id: `fb-${Date.now()}`,
        title: file.name,
        sourceType,
        fileName: file.name,
        extractedText,
        addedAt: new Date().toISOString(),
      };

      if (fileTargetNoticeId) {
        onAttachFallback(fileTargetNoticeId, attachment);
      } else {
        onAddStandaloneFallback(attachment);
      }
    } catch (error) {
      setFileError(
        error instanceof Error ? error.message : '공지 파일 텍스트 추출 중 오류가 발생했습니다.'
      );
    } finally {
      setFileProgress(null);
    }
  };

  return (
    <section className="flex min-h-0 flex-1 flex-col bg-white">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 pt-3 pb-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <Globe className="h-4 w-4 shrink-0 text-teal-700" />
          <h2 className="truncate text-xs font-bold tracking-tight text-slate-900">교육청 최신 공지</h2>
          <span className="rounded-full bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800 tabular-nums">
            {selectedCount}/{notices.length}
          </span>
        </div>
        {onRecheckAllUrls && notices.some((n) => /^https?:\/\//i.test(n.url)) ? (
          <button
            type="button"
            disabled={isRecheckingUrls}
            data-testid="recheck-all-urls-btn"
            onClick={() => void onRecheckAllUrls()}
            title="등록된 모든 교육청 공지 URL 접근 상태 일괄 재점검"
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 py-1 text-[10px] font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50"
          >
            <RefreshCw className={`h-2.5 w-2.5 ${isRecheckingUrls ? 'animate-spin' : ''}`} />
            <span>일괄 재점검</span>
          </button>
        ) : (
          <span className="text-[10px] font-medium text-slate-400">URL Context (최대 20개)</span>
        )}
      </div>

      {/* URL Input Form */}
      <div className="space-y-2 px-3.5 pb-2.5">
        <form onSubmit={handleAddUrl} className="flex gap-1.5">
          <input
            type="url"
            value={urlInput}
            onChange={(e) => {
              setUrlInput(e.target.value);
              if (urlError) setUrlError(null);
            }}
            placeholder="https://교육청 공지 URL 입력"
            data-testid="notice-url-input"
            className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 outline-none transition focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-100"
          />
          <button
            type="submit"
            data-testid="add-notice-url-btn"
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-teal-700 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-800"
          >
            <Plus className="h-3.5 w-3.5" />
            추가
          </button>
        </form>

        {/* Direct Fallback Action Row */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openPasteModal(null)}
            data-testid="standalone-paste-fallback-btn"
            className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100"
          >
            <ClipboardPaste className="h-3 w-3 text-slate-500" />
            공지 본문 붙여넣기
          </button>
          <button
            type="button"
            onClick={() => triggerFallbackFile(null)}
            data-testid="standalone-file-fallback-btn"
            className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100"
          >
            <Paperclip className="h-3 w-3 text-slate-500" />
            공지 PDF/HWPX 첨부
          </button>
        </div>

        <input
          ref={fallbackFileInputRef}
          type="file"
          accept=".hwpx,.docx,.xlsx,.pdf,.txt,.md,.hwp"
          onChange={handleFallbackFileChange}
          className="hidden"
          data-testid="notice-fallback-file-input"
        />

        {urlError && (
          <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">
            {urlError}
          </p>
        )}
        {fileProgress && (
          <p className="rounded-lg bg-teal-50 px-2.5 py-1.5 text-[11px] font-medium text-teal-800">
            {fileProgress}
          </p>
        )}
        {fileError && (
          <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">
            {fileError}
          </p>
        )}

        {hasFailedUrl && (
          <div
            data-testid="url-fallback-banner"
            className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
            <div>
              <strong className="font-semibold">접근 제한 공지 감지:</strong> 로그인 벽이나 보안
              차단으로 읽지 못한 URL이 있습니다. 해당 항목의{' '}
              <span className="font-semibold underline">본문 붙여넣기</span> 또는{' '}
              <span className="font-semibold underline">HWPX/PDF 첨부</span> 폴백을 이용해 주세요.
            </div>
          </div>
        )}
      </div>

      {/* Notice List */}
      <div className="workspace-scroll min-h-0 flex-1 overflow-y-auto px-3.5 pb-3.5">
        {notices.length === 0 ? (
          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-center">
            <p className="text-[11px] text-slate-500">
              교육청 공지 URL이나 첨부 공지를 추가하면 우리 학교 규정집과 자동 교차 검증합니다.
            </p>
            <button
              type="button"
              onClick={onLoadSampleNotice}
              data-testid="load-sample-notice-btn"
              className="mt-2 inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-teal-800 transition hover:bg-teal-50"
            >
              <Sparkles className="h-3 w-3" />
              샘플 교육청 공지 추가
            </button>
          </div>
        ) : (
          <ul className="space-y-2">
            {notices.map((notice) => {
              const badge = getStatusBadge(notice.status);
              const StatusIcon = badge.icon;
              const isFailed =
                notice.status === 'error' ||
                notice.status === 'paywall' ||
                notice.status === 'unsafe';

              return (
                <li
                  key={notice.id}
                  className={`rounded-xl border p-2.5 transition ${
                    isFailed
                      ? 'border-amber-300 bg-amber-50/50'
                      : notice.selected
                        ? 'border-teal-200 bg-teal-50/35'
                        : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      checked={notice.selected}
                      onChange={() => onToggleNotice(notice.id)}
                      aria-label={`${notice.label || notice.url} 교차 검증 대상 선택`}
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded border-slate-300 text-teal-700 focus:ring-teal-500"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${badge.className}`}
                        >
                          <StatusIcon className="h-2.5 w-2.5" />
                          {badge.label}
                        </span>
                        <div className="flex items-center gap-1">
                          {notice.url && (
                            <a
                              href={notice.url}
                              target="_blank"
                              rel="noreferrer"
                              aria-label="공지 새 탭에서 열기"
                              className="rounded p-0.5 text-slate-400 hover:text-teal-700"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteNotice(notice.id)}
                            aria-label="공지 삭제"
                            className="rounded p-0.5 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>

                      {notice.label && (
                        <div className="mt-1 truncate text-xs font-semibold text-slate-800">
                          {notice.label}
                        </div>
                      )}
                      {notice.url && (
                        <div className="mt-0.5 truncate text-[11px] text-slate-500" title={notice.url}>
                          {notice.url}
                        </div>
                      )}

                      {/* Attached Fallback Chip */}
                      {notice.fallbackAttachment && (
                        <div className="mt-1.5 flex items-center justify-between gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2 py-1 text-[10px] text-indigo-900">
                          <span className="flex min-w-0 items-center gap-1 truncate font-medium">
                            <span className="truncate">
                              📎 폴백 첨부: {notice.fallbackAttachment.title} (
                              {notice.fallbackAttachment.extractedText.length.toLocaleString()}자)
                            </span>
                            {notice.fallbackAttachment.extractedText.length > 14000 && (
                              <span
                                title="14,000자 초과 대용량 공지는 질의 키워드 기준 핵심 구간을 자동 선별 발췌합니다"
                                className="shrink-0 rounded bg-indigo-600 px-1 py-0.5 text-[9px] font-bold text-white"
                              >
                                스마트 발췌
                              </span>
                            )}
                          </span>
                          <button
                            type="button"
                            onClick={() => onRemoveFallback(notice.id)}
                            aria-label="폴백 첨부 제거"
                            className="shrink-0 font-bold text-indigo-600 hover:text-indigo-900"
                          >
                            ×
                          </button>
                        </div>
                      )}

                      {/* Highlighted One-Click Fallback Buttons when URL failed */}
                      {isFailed && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            data-testid="fallback-paste-trigger"
                            onClick={() => openPasteModal(notice.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-1 text-[10px] font-semibold text-amber-900 hover:bg-amber-100"
                          >
                            <ClipboardPaste className="h-3 w-3" />
                            공지 본문 붙여넣기
                          </button>
                          <button
                            type="button"
                            data-testid="fallback-file-trigger"
                            onClick={() => triggerFallbackFile(notice.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-1 text-[10px] font-semibold text-amber-900 hover:bg-amber-100"
                          >
                            <Paperclip className="h-3 w-3" />
                            PDF/HWPX 첨부
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Native Dialog: Paste Fallback Notice Content with PII Guard */}
      <dialog
        ref={pasteDialogRef}
        aria-labelledby="paste-fallback-title"
        {...({ closedby: 'any' } as Record<string, string>)}
        onClose={() => {
          if (pasteDialogRef.current) pasteDialogRef.current.returnValue = '';
          setPasteModalOpen(false);
        }}
        className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <h1 id="paste-fallback-title" className="text-sm font-bold text-slate-900">
            교육청 공지 본문 직접 붙여넣기 (접근 제한 폴백)
          </h1>
          <button
            type="button"
            onClick={() => setPasteModalOpen(false)}
            aria-label="닫기"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSavePaste} className="space-y-3 px-5 py-4">
          <div>
            <label htmlFor="fallback-notice-title" className="mb-1 block text-xs font-semibold text-slate-700">
              공지 제목
            </label>
            <input
              id="fallback-notice-title"
              type="text"
              value={pasteTitle}
              onChange={(e) => setPasteTitle(e.target.value)}
              placeholder="예: 2026학년도 학업성적관리 시행지침 개정 안내"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
            />
          </div>

          <div>
            <label htmlFor="fallback-notice-body" className="mb-1 block text-xs font-semibold text-slate-700">
              공지 본문 텍스트
            </label>
            <textarea
              id="fallback-notice-body"
              rows={8}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder="교육청 공지사항이나 공문 본문을 그대로 복사해 붙여넣으세요..."
              autoFocus
              className="w-full rounded-lg border border-slate-300 p-3 text-xs leading-relaxed outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
            />
          </div>

          {pastePiiScan.hasPii && (
            <div className="flex items-start justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
              <div className="flex items-start gap-2">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <div>
                  <strong className="font-semibold">개인정보 의심 패턴 감지 ({pastePiiScan.findings.length}건):</strong>{' '}
                  {Array.from(new Set(pastePiiScan.findings.map((f) => f.label))).join(', ')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPasteText(pastePiiScan.sanitizedText)}
                className="shrink-0 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
              >
                비식별화 치환
              </button>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => setPasteModalOpen(false)}
              className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={!pasteText.trim() || pastePiiScan.hasPii}
              className="rounded-lg bg-teal-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              공지 자료로 적용
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
