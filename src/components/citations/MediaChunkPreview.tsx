import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, FileImage, FileText, Loader2 } from 'lucide-react';
import { downloadCitationMediaObjectUrl } from '../../services/gemini/fileSearchService';
import { loadLocalPdfBuffer } from '../../services/storageManager';

interface MediaChunkPreviewProps {
  apiKey: string;
  mediaId?: string;
  localDocId?: string;
  initialPage?: number;
  fileName: string;
}

export function MediaChunkPreview({
  apiKey,
  mediaId,
  localDocId,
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

  if (!mediaId && !localDocId) return null;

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

      {/* Local PDF Page Jump Preview */}
      {localDocId && (
        <div>
          <button
            type="button"
            onClick={() => setPdfOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50/70 px-2 py-1 text-[10px] font-semibold text-blue-800 hover:bg-blue-100"
          >
            <FileText className="h-3 w-3" />
            <span>
              {pdfOpen
                ? '로컬 PDF 미리보기 닫기'
                : `로컬 PDF ${initialPage}쪽 원문 바로 보기`}
            </span>
          </button>

          {pdfOpen && (
            <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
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
        </div>
      )}
    </div>
  );
}
