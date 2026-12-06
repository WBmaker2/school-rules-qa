import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FileImage,
  FileText,
  Loader2,
  Search,
} from 'lucide-react';
import { extractArticleContextSnippet } from '../../services/gemini/citationMatcher';
import { downloadCitationMediaObjectUrl } from '../../services/gemini/fileSearchService';
import { loadLocalPdfBuffer, loadLocalTextDocument } from '../../services/storageManager';

interface MediaChunkPreviewProps {
  apiKey: string;
  mediaId?: string;
  localDocId?: string;
  localTextDocId?: string;
  articleRef?: string;
  exactQuote?: string;
  initialPage?: number;
  fileName: string;
}

export function MediaChunkPreview({
  apiKey,
  mediaId,
  localDocId,
  localTextDocId,
  articleRef = '',
  exactQuote = '',
  initialPage = 1,
  fileName,
}: MediaChunkPreviewProps) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);

  // Local PDF preview state
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfPage, setPdfPage] = useState(Math.max(1, initialPage));
  const [pdfTotalPages, setPdfTotalPages] = useState<number>(0);
  const [pdfError, setPdfError] = useState<string | null>(null);

  // Local HWPX/TXT article context viewer state
  const [textOpen, setTextOpen] = useState(false);
  const [textLoading, setTextLoading] = useState(false);
  const [cachedFullText, setCachedFullText] = useState<string | null>(null);
  const [textError, setTextError] = useState<string | null>(null);
  const [textSearchQuery, setTextSearchQuery] = useState('');

  useEffect(() => {
    setPdfPage(Math.max(1, initialPage));
  }, [initialPage]);

  useEffect(() => {
    let revokedUrl: string | null = null;
    if (!mediaId || !apiKey.trim()) return;

    setLoadingMedia(true);
    setMediaError(null);
    downloadCitationMediaObjectUrl(apiKey, mediaId)
      .then((url) => {
        revokedUrl = url;
        setImageUrl(url);
      })
      .catch((err) => {
        setMediaError(err instanceof Error ? err.message : '원문 이미지 청크를 불러오지 못했습니다.');
      })
      .finally(() => setLoadingMedia(false));

    return () => {
      if (revokedUrl) URL.revokeObjectURL(revokedUrl);
    };
  }, [mediaId, apiKey]);

  useEffect(() => {
    if (!pdfOpen || !localDocId) return;
    let cancelled = false;

    const renderPage = async () => {
      setPdfLoading(true);
      setPdfError(null);
      try {
        const buffer = await loadLocalPdfBuffer(localDocId);
        if (!buffer) {
          setPdfError('로컬 PDF 캐시를 찾을 수 없습니다.');
          return;
        }
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          'pdfjs-dist/build/pdf.worker.min.mjs',
          import.meta.url
        ).toString();

        const pdfDoc = await pdfjs.getDocument({ data: buffer.slice(0) }).promise;
        if (cancelled) return;
        setPdfTotalPages(pdfDoc.numPages);

        const clampedPage = Math.min(Math.max(1, pdfPage), pdfDoc.numPages);
        const page = await pdfDoc.getPage(clampedPage);
        const viewport = page.getViewport({ scale: 1.15 });
        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;

        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      } catch (err) {
        if (!cancelled) {
          setPdfError(err instanceof Error ? err.message : 'PDF 페이지 렌더링에 실패했습니다.');
        }
      } finally {
        if (!cancelled) setPdfLoading(false);
      }
    };

    void renderPage();
    return () => {
      cancelled = true;
    };
  }, [pdfOpen, localDocId, pdfPage]);

  useEffect(() => {
    if (!textOpen || !localTextDocId) return;
    let cancelled = false;

    const fetchText = async () => {
      setTextLoading(true);
      setTextError(null);
      try {
        const text = await loadLocalTextDocument(localTextDocId);
        if (cancelled) return;
        if (!text) {
          setTextError('로컬 원문 텍스트 캐시를 찾을 수 없습니다. 문서를 다시 업로드해 주세요.');
        } else {
          setCachedFullText(text);
        }
      } catch (err) {
        if (!cancelled) {
          setTextError(err instanceof Error ? err.message : '원문 텍스트를 불러오지 못했습니다.');
        }
      } finally {
        if (!cancelled) setTextLoading(false);
      }
    };

    void fetchText();
    return () => {
      cancelled = true;
    };
  }, [textOpen, localTextDocId]);

  const contextSnippet = useMemo(() => {
    if (!cachedFullText) return null;
    const customQuery = textSearchQuery.trim();
    if (customQuery) {
      return extractArticleContextSnippet(cachedFullText, customQuery, customQuery, 360);
    }
    return extractArticleContextSnippet(cachedFullText, articleRef, exactQuote, 320);
  }, [cachedFullText, articleRef, exactQuote, textSearchQuery]);

  if (!mediaId && !localDocId && !localTextDocId) return null;

  return (
    <div className="mt-2 space-y-2 border-t border-slate-100 pt-2">
      {/* Multimodal media_id preview */}
      {mediaId && (
        <div className="rounded-lg border border-indigo-100 bg-indigo-50/40 p-2">
          <div className="mb-1.5 flex items-center gap-1 text-[10px] font-semibold text-indigo-800">
            <FileImage className="h-3 w-3" />
            <span>멀티모달 원문 표·도식 청크 미리보기</span>
          </div>
          {loadingMedia && (
            <div className="flex items-center gap-1.5 py-2 text-[11px] text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              원문 청크 이미지 불러오는 중...
            </div>
          )}
          {mediaError && <p className="text-[11px] text-rose-600">{mediaError}</p>}
          {imageUrl && (
            <img
              src={imageUrl}
              alt={`${fileName} 인용 원문 이미지`}
              className="max-h-56 w-full rounded border border-slate-200 bg-white object-contain"
            />
          )}
        </div>
      )}

      {/* Action Triggers Row */}
      <div className="flex flex-wrap items-center gap-1.5">
        {localDocId && (
          <button
            type="button"
            onClick={() => setPdfOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50/70 px-2 py-1 text-[10px] font-semibold text-blue-800 hover:bg-blue-100"
          >
            <FileText className="h-3 w-3" />
            <span>
              {pdfOpen ? '로컬 PDF 미리보기 닫기' : `로컬 PDF ${initialPage}쪽 원문 보기`}
            </span>
          </button>
        )}

        {localTextDocId && (
          <button
            type="button"
            data-testid="toggle-text-context-viewer-btn"
            onClick={() => setTextOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50/70 px-2 py-1 text-[10px] font-semibold text-indigo-800 hover:bg-indigo-100"
          >
            <BookOpen className="h-3 w-3" />
            <span>{textOpen ? '원문 조항 뷰어 닫기' : '원문 조항 전후 맥락 보기'}</span>
          </button>
        )}
      </div>

      {/* Local PDF Page Jump Preview */}
      {localDocId && pdfOpen && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-2">
          <div className="mb-1.5 flex items-center justify-between text-[10px] text-slate-600">
            <span className="truncate font-semibold">{fileName}</span>
            {pdfTotalPages > 0 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={pdfPage <= 1}
                  onClick={() => setPdfPage((p) => Math.max(1, p - 1))}
                  className="rounded border border-slate-300 bg-white p-0.5 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3 w-3" />
                </button>
                <span className="tabular-nums">
                  {pdfPage} / {pdfTotalPages}
                </span>
                <button
                  type="button"
                  disabled={pdfPage >= pdfTotalPages}
                  onClick={() => setPdfPage((p) => Math.min(pdfTotalPages, p + 1))}
                  className="rounded border border-slate-300 bg-white p-0.5 disabled:opacity-40"
                >
                  <ChevronRight className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>

          {pdfLoading && (
            <div className="flex items-center justify-center py-6 text-[11px] text-slate-500">
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              PDF 페이지 렌더링 중...
            </div>
          )}
          {pdfError && <p className="text-[11px] text-rose-600">{pdfError}</p>}
          <canvas
            ref={canvasRef}
            className={`w-full rounded border border-slate-200 bg-white ${pdfLoading ? 'hidden' : 'block'}`}
          />
        </div>
      )}

      {/* Local HWPX/TXT Article Context Viewer */}
      {localTextDocId && textOpen && (
        <div
          data-testid="local-text-context-viewer"
          className="rounded-lg border border-indigo-200 bg-slate-50 p-2.5"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="truncate text-[10px] font-bold text-indigo-900">
              {fileName}
              {contextSnippet?.found ? ` (약 ${contextSnippet.lineNumber}행)` : ''}
            </span>
            <div className="relative w-32 shrink-0">
              <Search className="pointer-events-none absolute top-1/2 left-1.5 h-2.5 w-2.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={textSearchQuery}
                onChange={(e) => setTextSearchQuery(e.target.value)}
                placeholder="조항·단어 찾기"
                aria-label="원문 내 조항 검색"
                className="w-full rounded border border-slate-200 bg-white py-0.5 pr-1.5 pl-5 text-[10px] text-slate-700 outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {textLoading && (
            <div className="flex items-center gap-1.5 py-3 text-[11px] text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              원문 조항 맥락 불러오는 중...
            </div>
          )}

          {textError && <p className="text-[11px] text-rose-600">{textError}</p>}

          {!textLoading && !textError && contextSnippet && (
            <div
              data-testid="local-text-context-body"
              className="workspace-scroll max-h-56 overflow-y-auto whitespace-pre-wrap rounded border border-slate-200 bg-white p-2.5 font-mono text-[11px] leading-relaxed text-slate-700"
            >
              {contextSnippet.found ? (
                <>
                  <span>{contextSnippet.before}</span>
                  <mark className="rounded bg-amber-200/90 px-0.5 font-semibold text-slate-900">
                    {contextSnippet.match}
                  </mark>
                  <span>{contextSnippet.after}</span>
                </>
              ) : (
                <>
                  <div className="mb-1.5 text-[10px] font-sans font-semibold text-amber-700">
                    일치하는 조항 문구를 직접 찾지 못해 문서 앞부분을 표시합니다.
                  </div>
                  <span>{contextSnippet.after}</span>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
