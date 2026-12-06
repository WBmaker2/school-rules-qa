import { useEffect, useRef } from 'react';
import { AlertTriangle, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import type { PiiScanResult } from '../services/piiSanitizer';

export interface FilePiiReviewRequest {
  fileName: string;
  targetLabel: '규정집 서고' | '공지 첨부';
  canAutoMask: boolean;
  scanResult: PiiScanResult;
}

export type FilePiiDecision = 'mask_and_upload' | 'upload_original' | 'cancel';

interface FilePiiReviewModalProps {
  request: FilePiiReviewRequest | null;
  onDecide: (decision: FilePiiDecision) => void;
}

export function FilePiiReviewModal({ request, onDecide }: FilePiiReviewModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (request) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [request]);

  const categorySummary = request
    ? Array.from(
        request.scanResult.findings.reduce((map, f) => {
          map.set(f.label, (map.get(f.label) ?? 0) + 1);
          return map;
        }, new Map<string, number>())
      )
    : [];

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="file-pii-review-title"
      data-testid="file-pii-review-modal"
      {...({ closedby: 'none' } as Record<string, string>)}
      onCancel={(e) => {
        e.preventDefault();
        onDecide('cancel');
      }}
      className="w-full max-w-lg rounded-2xl border border-rose-200 bg-white p-0 shadow-2xl"
    >
      {request && (
        <>
          <div className="flex items-center justify-between border-b border-rose-100 bg-rose-50 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-rose-600" />
              <div>
                <h1 id="file-pii-review-title" className="text-sm font-bold text-rose-950">
                  업로드 파일 개인정보(PII) 사전 감지 경고
                </h1>
                <p className="text-[11px] text-rose-700">
                  {request.targetLabel} 업로드 전 민감정보 {request.scanResult.findings.length}건이
                  발견되었습니다.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onDecide('cancel')}
              aria-label="업로드 취소"
              className="rounded-lg p-1 text-rose-400 hover:bg-white hover:text-rose-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-3.5 px-5 py-4 text-xs text-slate-700">
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
              <div className="text-[10px] font-bold text-slate-500">검사 파일</div>
              <div className="mt-0.5 truncate font-bold text-slate-900">{request.fileName}</div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {categorySummary.map(([label, count]) => (
                  <span
                    key={label}
                    className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800"
                  >
                    {label} {count}건
                  </span>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-[11px] font-bold text-slate-700">
                감지 항목 미리보기 (상위 6건)
              </div>
              <ul className="workspace-scroll max-h-36 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 text-[11px]">
                {request.scanResult.findings.slice(0, 6).map((item, idx) => (
                  <li
                    key={`${item.index}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded bg-slate-50 px-2 py-1"
                  >
                    <span className="truncate font-mono text-rose-700">{item.matchedText}</span>
                    <span className="shrink-0 font-semibold text-emerald-700">
                      → {item.replacement}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {!request.canAutoMask && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  PDF 바이너리 원본은 자동 마스킹할 수 없습니다. 비식별화된 텍스트(.txt)로 안전
                  업로드하거나, 원본 PDF에서 개인정보를 제거한 뒤 다시 올려 주세요.
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                data-testid="pii-file-cancel-btn"
                onClick={() => onDecide('cancel')}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                업로드 취소
              </button>
              <button
                type="button"
                data-testid="pii-file-original-btn"
                onClick={() => onDecide('upload_original')}
                className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                원본 그대로 업로드
              </button>
              <button
                type="button"
                data-testid="pii-file-mask-btn"
                onClick={() => onDecide('mask_and_upload')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>비식별화 마스킹 후 안전 업로드</span>
              </button>
            </div>
          </div>
        </>
      )}
    </dialog>
  );
}
