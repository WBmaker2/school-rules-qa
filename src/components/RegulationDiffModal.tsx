import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileDiff,
  GitCompare,
  Loader2,
  MinusCircle,
  PencilLine,
  PlusCircle,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  RegulationDiffChangeType,
  RegulationDocument,
  RegulationVersionDiffReport,
} from '../types/rulesQa';

interface RegulationDiffModalProps {
  open: boolean;
  schoolName: string;
  hasActiveCredential: boolean;
  documents: RegulationDocument[];
  report: RegulationVersionDiffReport | null;
  running: boolean;
  error: string | null;
  onRunDiff: (oldDocId: string | null, newDocId: string | null) => Promise<void>;
  onOpenAsRevisionDraft: (report: RegulationVersionDiffReport) => void;
  onClose: () => void;
}

function getChangeBadge(type: RegulationDiffChangeType) {
  switch (type) {
    case 'ADDED':
      return {
        label: '신설',
        cls: 'bg-emerald-600 text-white',
        card: 'border-emerald-200 bg-emerald-50/40',
        icon: PlusCircle,
      };
    case 'REMOVED':
      return {
        label: '삭제',
        cls: 'bg-rose-600 text-white',
        card: 'border-rose-200 bg-rose-50/40',
        icon: MinusCircle,
      };
    default:
      return {
        label: '개정',
        cls: 'bg-blue-600 text-white',
        card: 'border-blue-200 bg-blue-50/40',
        icon: PencilLine,
      };
  }
}

export function RegulationDiffModal({
  open,
  schoolName,
  hasActiveCredential,
  documents,
  report,
  running,
  error,
  onRunDiff,
  onOpenAsRevisionDraft,
  onClose,
}: RegulationDiffModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const readyDocs = useMemo(
    () => documents.filter((d) => d.status === 'ready'),
    [documents]
  );

  const [oldDocId, setOldDocId] = useState<string>('');
  const [newDocId, setNewDocId] = useState<string>('');
  const [filter, setFilter] = useState<RegulationDiffChangeType | 'ALL'>('ALL');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (readyDocs.length >= 2) {
        const sorted = [...readyDocs].sort((a, b) => a.schoolYear - b.schoolYear);
        setOldDocId((prev) => prev || sorted[0].id);
        setNewDocId((prev) => prev || sorted[sorted.length - 1].id);
      }
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, readyDocs]);

  const filteredItems = useMemo(() => {
    const items = report?.items ?? [];
    if (filter === 'ALL') return items;
    return items.filter((item) => item.changeType === filter);
  }, [report, filter]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="regulation-diff-modal-title"
      data-testid="regulation-diff-modal"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
      className="w-full max-w-5xl rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
            <GitCompare className="h-5 w-5" />
          </div>
          <div>
            <h1 id="regulation-diff-modal-title" className="text-base font-bold text-slate-900">
              학년도별 규정집 자체 비교 (구버전 vs 신버전 Diff)
            </h1>
            <p className="text-[11px] text-slate-500">
              {schoolName}의 전년도 규정과 올해 개정 규정을 대조해 전입·복직 교사용 변경 요약을 자동 생성합니다.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="규정집 비교 모달 닫기"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Selector Bar */}
      <div className="flex flex-wrap items-end gap-2.5 border-b border-slate-100 bg-slate-50/70 px-5 py-3">
        <div className="min-w-[180px] flex-1">
          <label htmlFor="diff-old-doc" className="mb-1 block text-[10px] font-bold text-slate-500">
            기준 규정집 (구버전 · 예: 2025년)
          </label>
          <select
            id="diff-old-doc"
            value={oldDocId}
            onChange={(e) => setOldDocId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-blue-600"
          >
            {readyDocs.length === 0 ? (
              <option value="">샘플 2025 학업성적관리규정 (체험)</option>
            ) : (
              readyDocs.map((d) => (
                <option key={d.id} value={d.id}>
                  [{d.schoolYear}년] {d.displayName}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="min-w-[180px] flex-1">
          <label htmlFor="diff-new-doc" className="mb-1 block text-[10px] font-bold text-slate-500">
            비교 규정집 (신버전 · 예: 2026년)
          </label>
          <select
            id="diff-new-doc"
            value={newDocId}
            onChange={(e) => setNewDocId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-blue-600"
          >
            {readyDocs.length === 0 ? (
              <option value="">샘플 2026 학업성적관리규정 (체험)</option>
            ) : (
              readyDocs.map((d) => (
                <option key={d.id} value={d.id}>
                  [{d.schoolYear}년] {d.displayName}
                </option>
              ))
            )}
          </select>
        </div>

        <button
          type="button"
          disabled={running}
          data-testid="run-version-diff-btn"
          onClick={() => void onRunDiff(oldDocId || null, newDocId || null)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-blue-900 disabled:bg-slate-300"
        >
          {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <GitCompare className="h-3.5 w-3.5" />}
          <span>{running ? '변경 조항 분석 중...' : '변경 조항 비교 실행'}</span>
        </button>
      </div>

      {/* Body */}
      <div className="workspace-scroll max-h-[60dvh] space-y-4 overflow-y-auto px-5 py-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800">
            {error}
          </div>
        )}

        {!running && !report && !error && (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-10 text-center">
            <GitCompare className="mx-auto mb-2 h-8 w-8 text-blue-300" />
            <p className="text-sm font-bold text-slate-800">
              전년도 대비 달라진 조항만 한눈에 정리해 드립니다
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {hasActiveCredential
                ? '서고에 업로드된 구버전·신버전 규정집을 선택하고 비교를 실행하세요.'
                : 'API 키 없이도 샘플 2025 vs 2026 학업성적관리규정 Diff를 바로 체험할 수 있습니다.'}
            </p>
          </div>
        )}

        {!running && report && (
          <>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                  <span>변경 요약 ({report.oldDocName} → {report.newDocName})</span>
                  {report.isDemo && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                      <Sparkles className="h-2.5 w-2.5" />
                      체험 샘플
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1 text-[11px]">
                  {(['ALL', 'ADDED', 'MODIFIED', 'REMOVED'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setFilter(t)}
                      className={`rounded-md px-2 py-0.5 font-semibold transition ${
                        filter === t
                          ? 'bg-blue-700 text-white'
                          : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {t === 'ALL'
                        ? `전체 (${report.items.length})`
                        : t === 'ADDED'
                          ? `신설 (${report.items.filter((i) => i.changeType === 'ADDED').length})`
                          : t === 'MODIFIED'
                            ? `개정 (${report.items.filter((i) => i.changeType === 'MODIFIED').length})`
                            : `삭제 (${report.items.filter((i) => i.changeType === 'REMOVED').length})`}
                    </button>
                  ))}
                </div>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                {report.overallSummary}
              </p>
            </div>

            <div className="space-y-3">
              {filteredItems.map((item) => {
                const badge = getChangeBadge(item.changeType);
                const Icon = badge.icon;
                return (
                  <article
                    key={item.id}
                    data-testid="diff-item-card"
                    data-change-type={item.changeType}
                    className={`rounded-xl border p-3.5 ${badge.card}`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}
                      >
                        <Icon className="h-3 w-3" />
                        {badge.label}
                      </span>
                      <span className="text-xs font-bold text-slate-900">{item.articleRef}</span>
                    </div>
                    <p className="mt-1.5 text-xs font-semibold text-slate-800">
                      {item.changeSummary}
                    </p>
                    <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2">
                      <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-[11px]">
                        <div className="font-bold text-slate-400">변경 전 (구 규정)</div>
                        <p className="mt-1 whitespace-pre-wrap leading-relaxed text-slate-600">
                          {item.oldClause}
                        </p>
                      </div>
                      <div className="rounded-lg border border-blue-200 bg-white p-2.5 text-[11px]">
                        <div className="font-bold text-blue-700">변경 후 (신 규정)</div>
                        <p className="mt-1 whitespace-pre-wrap font-medium leading-relaxed text-slate-900">
                          {item.newClause}
                        </p>
                      </div>
                    </div>
                    <p className="mt-2 text-[11px] text-slate-600">
                      <strong>실무 영향:</strong> {item.impactNote}
                    </p>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          닫기
        </button>
        <button
          type="button"
          disabled={!report || report.items.length === 0 || running}
          data-testid="diff-to-revision-btn"
          onClick={() => report && onOpenAsRevisionDraft(report)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-blue-900 disabled:bg-slate-300"
        >
          <FileDiff className="h-3.5 w-3.5" />
          <span>비교 결과를 신·구조문대비표(.hwpx)로 열기</span>
        </button>
      </div>
    </dialog>
  );
}
