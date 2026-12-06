import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileDiff,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  HwpxApprovalMode,
  HwpxExportOptions,
  RevisionComparisonRow,
  RevisionDraft,
} from '../types/rulesQa';
import { buildEdufineDraftText } from '../services/gemini/regulationAuditService';

interface RevisionDraftModalProps {
  open: boolean;
  loading: boolean;
  error: string | null;
  draft: RevisionDraft | null;
  schoolName: string;
  exportOptions: HwpxExportOptions;
  onUpdateExportOptions: (patch: Partial<HwpxExportOptions>) => void;
  onDownloadHwpx: (draft: RevisionDraft) => Promise<void>;
  onCopyEdufineDraft?: (text: string) => void;
  onClose: () => void;
}

function cloneDraftWithRowIds(source: RevisionDraft): RevisionDraft {
  return {
    ...source,
    rows: source.rows.map((row, idx) => ({
      ...row,
      id: row.id || `rev-row-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    })),
  };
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
  onCopyEdufineDraft,
  onClose,
}: RevisionDraftModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [downloading, setDownloading] = useState(false);
  const [copiedEdufine, setCopiedEdufine] = useState(false);

  // Editable local copy + original snapshot for reset
  const [editedDraft, setEditedDraft] = useState<RevisionDraft | null>(null);
  const [initialSnapshot, setInitialSnapshot] = useState<RevisionDraft | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (draft) {
      const cloned = cloneDraftWithRowIds(draft);
      setEditedDraft(cloned);
      setInitialSnapshot(cloned);
      setCopiedEdufine(false);
    } else {
      setEditedDraft(null);
      setInitialSnapshot(null);
    }
  }, [draft]);

  const updateMeta = (
    field: 'regulationName' | 'committeeName' | 'effectiveDateProposal' | 'summaryReason',
    value: string
  ) => {
    setEditedDraft((prev) => (prev ? { ...prev, [field]: value } : prev));
  };

  const updateRow = (
    rowIndex: number,
    field: keyof Omit<RevisionComparisonRow, 'id'>,
    value: string
  ) => {
    setEditedDraft((prev) => {
      if (!prev) return prev;
      const nextRows = prev.rows.map((r, idx) =>
        idx === rowIndex ? { ...r, [field]: value } : r
      );
      return { ...prev, rows: nextRows };
    });
  };

  const handleAddRow = () => {
    setEditedDraft((prev) => {
      if (!prev) return prev;
      const newRow: RevisionComparisonRow = {
        id: `rev-row-custom-${Date.now()}`,
        articleRef: `제○조 신설`,
        currentClause: '<신 설>',
        proposedClause: '',
        revisionReason: '',
        basisNotice: '교육청 최신 공지',
      };
      return { ...prev, rows: [...prev.rows, newRow] };
    });
  };

  const handleDeleteRow = (rowIndex: number) => {
    setEditedDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        rows: prev.rows.filter((_, idx) => idx !== rowIndex),
      };
    });
  };

  const handleResetToOriginal = () => {
    if (!initialSnapshot) return;
    setEditedDraft(cloneDraftWithRowIds(initialSnapshot));
  };

  const handleCopyEdufine = async () => {
    if (!editedDraft) return;
    const text = buildEdufineDraftText(editedDraft, schoolName);
    await navigator.clipboard.writeText(text);
    setCopiedEdufine(true);
    onCopyEdufineDraft?.(text);
    setTimeout(() => setCopiedEdufine(false), 2400);
  };

  const handleDownload = async () => {
    if (!editedDraft) return;
    setDownloading(true);
    try {
      await onDownloadHwpx(editedDraft);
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
      className="w-full max-w-5xl rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
            <FileDiff className="h-4 w-4" />
          </div>
          <div>
            <h1 id="revision-draft-modal-title" className="text-base font-bold text-slate-900">
              학교 규정 개정(안) 신·구조문대비표 편집기
            </h1>
            <p className="text-[11px] text-slate-500">
              {schoolName} 위원회 심의용 3열 대비표 — 문구를 직접 수정·추가한 뒤 `.hwpx` 또는 K-에듀파인 기안문으로 출력하세요.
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

      <div className="workspace-scroll max-h-[66dvh] space-y-4 overflow-y-auto px-5 py-4">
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

        {!loading && editedDraft && (
          <>
            {/* Editable Metadata Grid */}
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs sm:grid-cols-3">
              <div>
                <label
                  htmlFor="rev-regulation-name"
                  className="mb-1 block text-[10px] font-bold text-slate-500"
                >
                  개정 대상 규정명
                </label>
                <input
                  id="rev-regulation-name"
                  type="text"
                  data-testid="rev-regulation-name-input"
                  value={editedDraft.regulationName}
                  onChange={(e) => updateMeta('regulationName', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <div>
                <label
                  htmlFor="rev-committee-name"
                  className="mb-1 block text-[10px] font-bold text-slate-500"
                >
                  심의 기구
                </label>
                <input
                  id="rev-committee-name"
                  type="text"
                  value={editedDraft.committeeName}
                  onChange={(e) => updateMeta('committeeName', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <div>
                <label
                  htmlFor="rev-effective-date"
                  className="mb-1 block text-[10px] font-bold text-slate-500"
                >
                  시행 예정일
                </label>
                <input
                  id="rev-effective-date"
                  type="text"
                  value={editedDraft.effectiveDateProposal}
                  onChange={(e) => updateMeta('effectiveDateProposal', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-blue-800 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <div className="sm:col-span-3">
                <label
                  htmlFor="rev-summary-reason"
                  className="mb-1 block text-[10px] font-bold text-slate-500"
                >
                  개정 취지 요약
                </label>
                <textarea
                  id="rev-summary-reason"
                  rows={2}
                  value={editedDraft.summaryReason}
                  onChange={(e) => updateMeta('summaryReason', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs leading-relaxed text-slate-700 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>

            {/* Toolbar above comparison table */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {editedDraft.isDemo && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                    <Sparkles className="h-3 w-3" />
                    체험 모드 샘플 대비표 (자유 편집 가능)
                  </span>
                )}
                <span className="text-[11px] font-semibold text-slate-500">
                  총 {editedDraft.rows.length}개 조문
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleResetToOriginal}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3 w-3" />
                  원본 초안 복원
                </button>
                <button
                  type="button"
                  data-testid="add-revision-row-btn"
                  onClick={handleAddRow}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-800 hover:bg-blue-100"
                >
                  <Plus className="h-3.5 w-3.5" />
                  조항 행 추가
                </button>
              </div>
            </div>

            {/* Editable 3-Column Comparison Table */}
            <div className="overflow-hidden rounded-xl border border-slate-200">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-800">
                    <th className="w-[32%] border-b border-r border-slate-200 px-3 py-2 text-left font-bold">
                      현 행
                    </th>
                    <th className="w-[34%] border-b border-r border-slate-200 bg-blue-50/80 px-3 py-2 text-left font-bold text-blue-950">
                      개 정 (안)
                    </th>
                    <th className="w-[34%] border-b border-slate-200 px-3 py-2 text-left font-bold">
                      개정 사유 및 근거 공지
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {editedDraft.rows.map((row, idx) => (
                    <tr key={row.id ?? idx} data-testid={`revision-row-${idx}`} className="align-top">
                      <td className="border-r border-slate-200 p-2.5">
                        <input
                          type="text"
                          aria-label={`${idx + 1}번째 조항 번호`}
                          value={row.articleRef}
                          onChange={(e) => updateRow(idx, 'articleRef', e.target.value)}
                          placeholder="예: 제14조 제2항"
                          className="mb-1.5 w-full rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-bold text-slate-700 outline-none focus:border-blue-500 focus:bg-white"
                        />
                        <textarea
                          rows={4}
                          aria-label={`${idx + 1}번째 현행 조문`}
                          value={row.currentClause}
                          onChange={(e) => updateRow(idx, 'currentClause', e.target.value)}
                          placeholder="현행 조문 (신설 시 <신 설>)"
                          className="w-full rounded border border-slate-200 p-2 text-xs leading-relaxed text-slate-700 outline-none focus:border-blue-500"
                        />
                      </td>
                      <td className="border-r border-slate-200 bg-blue-50/20 p-2.5">
                        <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-blue-700">
                          <span>[{row.articleRef || '조항 미입력'}] 개정(안)</span>
                        </div>
                        <textarea
                          rows={4}
                          data-testid={`revision-proposed-input-${idx}`}
                          aria-label={`${idx + 1}번째 개정안 조문`}
                          value={row.proposedClause}
                          onChange={(e) => updateRow(idx, 'proposedClause', e.target.value)}
                          placeholder="개정(안) 조문 내용을 입력하세요..."
                          className="w-full rounded border border-blue-200 bg-white p-2 text-xs font-medium leading-relaxed text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                        />
                      </td>
                      <td className="p-2.5">
                        <div className="mb-1.5 flex items-center justify-between">
                          <span className="text-[10px] font-bold text-slate-500">개정 사유</span>
                          <button
                            type="button"
                            disabled={editedDraft.rows.length <= 1}
                            onClick={() => handleDeleteRow(idx)}
                            aria-label={`${idx + 1}번째 조항 행 삭제`}
                            className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-30"
                          >
                            <Trash2 className="h-3 w-3" />
                            삭제
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          aria-label={`${idx + 1}번째 개정 사유`}
                          value={row.revisionReason}
                          onChange={(e) => updateRow(idx, 'revisionReason', e.target.value)}
                          placeholder="개정 사유 입력"
                          className="w-full rounded border border-slate-200 p-2 text-xs leading-relaxed text-slate-700 outline-none focus:border-blue-500"
                        />
                        <input
                          type="text"
                          aria-label={`${idx + 1}번째 근거 공지`}
                          value={row.basisNotice}
                          onChange={(e) => updateRow(idx, 'basisNotice', e.target.value)}
                          placeholder="근거 공지명 / 상위 법령"
                          className="mt-1.5 w-full rounded border border-teal-200 bg-teal-50/50 px-2 py-1 text-[11px] font-semibold text-teal-900 outline-none focus:border-teal-600 focus:bg-white"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Footer with Approval Box, K-Edufine Copy & HWPX Save */}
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

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!editedDraft || loading}
            data-testid="copy-edufine-draft-btn"
            onClick={() => void handleCopyEdufine()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-900 transition hover:bg-teal-100 disabled:opacity-40"
          >
            {copiedEdufine ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-teal-700" />
            )}
            <span>{copiedEdufine ? '기안문 복사 완료!' : 'K-에듀파인 기안문 복사'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            닫기
          </button>

          <button
            type="button"
            disabled={!editedDraft || loading || downloading || editedDraft.rows.length === 0}
            data-testid="download-revision-hwpx-btn"
            onClick={() => void handleDownload()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-900 disabled:bg-slate-300"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{downloading ? '생성 중...' : '편집본 신·구조문대비표 .hwpx 저장'}</span>
          </button>
        </div>
      </div>
    </dialog>
  );
}
