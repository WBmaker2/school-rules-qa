import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Download,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { FaqAnalyticsEvent } from '../types/rulesQa';
import {
  computeFaqAnalyticsSummary,
  fetchRemoteSchoolFaqEvents,
} from '../services/faqAnalyticsService';
import { isSchoolProxyActive } from '../services/gemini/proxyTransport';

interface SchoolAnalyticsModalProps {
  open: boolean;
  schoolName: string;
  localEvents: FaqAnalyticsEvent[];
  onClearLocalEvents: () => void;
  onAskTopQuestion: (question: string) => void;
  onExportSessionFaqHwpx: () => Promise<void>;
  hasExportableAnswers: boolean;
  onClose: () => void;
}

export function SchoolAnalyticsModal({
  open,
  schoolName,
  localEvents,
  onClearLocalEvents,
  onAskTopQuestion,
  onExportSessionFaqHwpx,
  hasExportableAnswers,
  onClose,
}: SchoolAnalyticsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [remoteEvents, setRemoteEvents] = useState<FaqAnalyticsEvent[] | null>(null);
  const [loadingRemote, setLoadingRemote] = useState(false);

  const proxyActive = isSchoolProxyActive();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
      if (proxyActive) {
        setLoadingRemote(true);
        void fetchRemoteSchoolFaqEvents()
          .then((list) => setRemoteEvents(list))
          .finally(() => setLoadingRemote(false));
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, proxyActive]);

  const combinedEvents = useMemo(() => {
    if (remoteEvents && remoteEvents.length > 0) {
      const seen = new Set(remoteEvents.map((e) => e.id));
      return [...remoteEvents, ...localEvents.filter((e) => !seen.has(e.id))];
    }
    return localEvents;
  }, [remoteEvents, localEvents]);

  const summary = useMemo(
    () => computeFaqAnalyticsSummary(combinedEvents),
    [combinedEvents]
  );

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="school-analytics-title"
      data-testid="school-analytics-modal"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
      className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h1 id="school-analytics-title" className="text-base font-bold text-slate-900">
              {schoolName} 신규 교사 TOP 빈출 질문 대시보드
            </h1>
            <p className="text-[11px] text-slate-500">
              PII가 자동 비식별화된 익명 질의 통계로 학교 부서별 규정 FAQ를 한눈에 파악합니다.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="통계 대시보드 닫기"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="workspace-scroll max-h-[64dvh] space-y-4 overflow-y-auto px-5 py-4">
        {/* KPI Row */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <div className="text-[11px] font-semibold text-slate-500">누적 익명 질의 수</div>
            <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
              {summary.totalQueries}건
            </div>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3">
            <div className="text-[11px] font-semibold text-amber-800">규정 상충·공지 우선 비율</div>
            <div className="mt-1 text-2xl font-bold text-amber-900 tabular-nums">
              {summary.conflictRatePercent}%
            </div>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
            <div className="flex items-center gap-1 text-[11px] font-semibold text-emerald-800">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>개인정보 보호 상태</span>
            </div>
            <div className="mt-1 text-xs font-bold text-emerald-900">
              {proxyActive ? '학교 공동 KV + 로컬 익명 집계' : '로컬 브라우저 익명 집계'}
            </div>
          </div>
        </div>

        {/* Category Breakdown */}
        {summary.categoryBreakdown.length > 0 && (
          <div className="rounded-xl border border-slate-200 p-3.5">
            <div className="mb-2.5 text-xs font-bold text-slate-800">업무 영역별 질의 비중</div>
            <div className="space-y-2">
              {summary.categoryBreakdown.map((item) => (
                <div key={item.category} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-700">{item.category}</span>
                    <span className="text-slate-500 tabular-nums">
                      {item.count}건 ({item.percent}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-blue-600"
                      style={{ width: `${Math.max(4, item.percent)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Top Questions List */}
        <div className="rounded-xl border border-slate-200 p-3.5">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">
              TOP 빈출 질문 리스트 ({summary.topQuestions.length}건)
            </span>
            {proxyActive && (
              <button
                type="button"
                disabled={loadingRemote}
                onClick={() => {
                  setLoadingRemote(true);
                  void fetchRemoteSchoolFaqEvents()
                    .then((list) => setRemoteEvents(list))
                    .finally(() => setLoadingRemote(false));
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline"
              >
                <RefreshCw className={`h-3 w-3 ${loadingRemote ? 'animate-spin' : ''}`} />
                학교 통계 새로고침
              </button>
            )}
          </div>

          {summary.topQuestions.length === 0 ? (
            <div className="rounded-lg bg-slate-50 py-8 text-center text-xs text-slate-400">
              아직 누적된 질의 통계가 없습니다. 질문을 실행하면 익명 빈도가 자동 집계됩니다.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {summary.topQuestions.map((item, idx) => (
                <li
                  key={item.question}
                  className="flex items-center justify-between gap-3 py-2 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onAskTopQuestion(item.question);
                    }}
                    className="min-w-0 flex-1 text-left hover:text-blue-800"
                  >
                    <span className="mr-1.5 inline-block w-5 font-bold text-blue-700 tabular-nums">
                      {idx + 1}.
                    </span>
                    <span className="mr-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                      {item.category}
                    </span>
                    <span className="font-medium text-slate-800">{item.question}</span>
                  </button>
                  <div className="flex shrink-0 items-center gap-1.5 text-[11px]">
                    {item.conflictCount > 0 && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                        주의 {item.conflictCount}
                      </span>
                    )}
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 font-bold text-blue-800 tabular-nums">
                      {item.count}회
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5">
        <button
          type="button"
          disabled={localEvents.length === 0}
          onClick={onClearLocalEvents}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40"
        >
          <Trash2 className="h-3.5 w-3.5" />
          로컬 통계 초기화
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!hasExportableAnswers}
            onClick={() => void onExportSessionFaqHwpx()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-900 disabled:bg-slate-300"
          >
            <Download className="h-3.5 w-3.5" />
            <Sparkles className="h-3 w-3" />
            <span>인수인계 FAQ집 .hwpx 발행</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            닫기
          </button>
        </div>
      </div>
    </dialog>
  );
}
