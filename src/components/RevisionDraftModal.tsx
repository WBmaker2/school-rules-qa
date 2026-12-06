import { useEffect, useRef, useState } from 'react';
import { Download, FileDiff, Loader2, Sparkles, X } from 'lucide-react';
import type {
  HwpxApprovalMode,
  HwpxExportOptions,
  RevisionDraft,
} from '../types/rulesQa';

interface RevisionDraftModalProps {
  open: boolean;
  loading: boolean;
  error: string | null;
  draft: RevisionDraft | null;
  schoolName: string;
  exportOptions: HwpxExportOptions;
  onUpdateExportOptions: (patch: Partial<HwpxExportOptions>) => void;
  onDownloadHwpx: (draft: RevisionDraft) => Promise<void>;
  onClose: () => void;
}

export function RevisionDraftModal({
  open,
  loading,
  error,
  draft,
  schoolName,
  exportOptions,
  onUpdateExportOptions,
  onDownloadHwpx,
  onClose,
}: RevisionDraftModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleDownload = async () => {
    if (!draft) return;
    setDownloading(true);
    try {
      await onDownloadHwpx(draft);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="revision-draft-modal-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
      className="w-full max-w-4xl rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
            <FileDiff className="h-4 w-4" />
          </div>
          <div>
            <h1 id="revision-draft-modal-title" className="text-base font-bold text-slate-900">
              학교 규정 개정(안) 신·구조문대비표 초안
            </h1>
            <p className="text-[11px] text-slate-500">
              {schoolName} 위원회 심의용 3열 대비표(.hwpx) 즉시 내보내기
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="신·구조문대비표 닫기"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="workspace-scroll max-h-[70dvh] space-y-4 overflow-y-auto px-5 py-4">
        {loading && (
          <div className="flex flex-col items-center justify-center py-14 text-slate-600">
            <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
            <p className="mt-3 text-xs font-semibold">
              충돌 조항과 교육청 최신 공지를 대조해 신·구조문대비표 초안을 작성 중입니다...
            </p>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
            {error}
          </div>
        )}

        {!loading && draft && (
          <>
            <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs sm:grid-cols-3">
              <div>
                <div className="text-[10px] font-semibold text-slate-400">개정 대상 규정</div>
                <div className="mt-0.5 font-bold text-slate-900">{draft.regulationName}</div>
              </div>
              <div>
                <div className="text-[10px] font-semibold text-slate-400">심의 기구</div>
                <div className="mt-0.5 font-semibold text-slate-800">{draft.committeeName}</div>
              </div>
              <div>
                <div className="text-[10px] font-semibold text-slate-400">시행 예정일</div>
                <div className="mt-0.5 font-semibold text-blue-800">
                  {draft.effectiveDateProposal}
                </div>
              </div>
              <div className="sm:col-span-3">
                <div className="text-[10px] font-semibold text-slate-400">개정 취지 요약</div>
                <div className="mt-0.5 leading-relaxed text-slate-700">{draft.summaryReason}</div>
              </div>
            </div>

            {draft.isDemo && (
              <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                <Sparkles className="h-3 w-3" />
                체험 모드 샘플 신·구조문대비표 (실제 API 키 연결 시 업로드 규정집 기반 자동 작성)
              </div>
            )}

            {/* 3-Column Comparison Table */}
            <div className="overflow-hidden rounded-xl border border-slate-200">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-800">
                    <th className="w-[33%] border-b border-r border-slate-200 px-3 py-2 text-left font-bold">
                      현 행
                    </th>
                    <th className="w-[34%] border-b border-r border-slate-200 bg-blue-50/80 px-3 py-2 text-left font-bold text-blue-950">
                      개 정 (안)
                    </th>
                    <th className="w-[33%] border-b border-slate-200 px-3 py-2 text-left font-bold">
                      개정 사유 및 근거 공지
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {draft.rows.map((row, idx) => (
                    <tr key={idx} className="align-top">
                      <td className="border-r border-slate-200 p-3 leading-relaxed text-slate-700">
                        <div className="mb-1 text-[11px] font-bold text-slate-500">
                          [{row.articleRef}]
                        </div>
                        <p className="whitespace-pre-wrap">{row.currentClause}</p>
                      </td>
                      <td className="border-r border-slate-200 bg-blue-50/25 p-3 leading-relaxed text-slate-900">
                        <div className="mb-1 text-[11px] font-bold text-blue-700">
                          [{row.articleRef}]
                        </div>
                        <p className="whitespace-pre-wrap font-medium">{row.proposedClause}</p>
                      </td>
                      <td className="p-3 leading-relaxed text-slate-700">
                        <p>{row.revisionReason}</p>
                        <div className="mt-2 rounded bg-teal-50 px-2 py-1 text-[11px] font-semibold text-teal-800">
                          근거: {row.basisNotice}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Footer with Approval Box & Page Number Options */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-600">결재란:</span>
            {(['3col', '4col', 'none'] as HwpxApprovalMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onUpdateExportOptions({ approvalMode: mode })}
                className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
                  exportOptions.approvalMode === mode
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                {mode === '3col'
                  ? '3칸 (담당·교감·교장)'
                  : mode === '4col'
                    ? '4칸 (부장 포함)'
                    : '없음'}
              </button>
            ))}
          </div>

          <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-700">
            <input
              type="checkbox"
              checked={exportOptions.includePageNumbers}
              onChange={(e) =>
                onUpdateExportOptions({ includePageNumbers: e.target.checked })
              }
              className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
            />
            <span>쪽 번호 표시</span>
          </label>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            닫기
          </button>
          <button
            type="button"
            disabled={!draft || loading || downloading}
            data-testid="download-revision-hwpx-btn"
            onClick={() => void handleDownload()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-900 disabled:bg-slate-300"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{downloading ? '생성 중...' : '신·구조문대비표 .hwpx 저장'}</span>
          </button>
        </div>
      </div>
    </dialog>
  );
}
