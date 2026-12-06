import { useState } from 'react';
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Sparkles,
} from 'lucide-react';
import { getMonthlyBriefing } from '../services/academicCalendarBriefing';

interface MonthlyBriefingBannerProps {
  checkedMap: Record<string, boolean>;
  onToggleChecked: (taskId: string) => void;
  onAskQuestion: (question: string) => void;
}

export function MonthlyBriefingBanner({
  checkedMap,
  onToggleChecked,
  onAskQuestion,
}: MonthlyBriefingBannerProps) {
  const [month, setMonth] = useState<number>(() => new Date().getMonth() + 1);
  const [expanded, setExpanded] = useState(false);

  const briefing = getMonthlyBriefing(month);
  const doneCount = briefing.checklist.filter((c) => checkedMap[c.id]).length;

  const shiftMonth = (delta: number) => {
    setMonth((prev) => ((prev - 1 + delta + 12) % 12) + 1);
  };

  return (
    <div
      data-testid="monthly-briefing-banner"
      className="no-print border-b border-slate-200 bg-gradient-to-r from-blue-50/80 via-white to-teal-50/70 px-4 py-2"
    >
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-blue-700 px-2 py-0.5 text-[10px] font-bold text-white">
              <CalendarDays className="h-3 w-3" />
              {month}월 학사 브리핑
            </span>
            <span className="truncate text-xs font-bold text-slate-800">
              {briefing.themeTitle}
            </span>
            <span className="hidden shrink-0 rounded-full bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 ring-1 ring-slate-200 sm:inline">
              점검 {doneCount}/{briefing.checklist.length}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="이전 달 브리핑"
              className="rounded p-1 text-slate-500 hover:bg-white hover:text-slate-900"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="다음 달 브리핑"
              className="rounded p-1 text-slate-500 hover:bg-white hover:text-slate-900"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              data-testid="toggle-monthly-briefing-btn"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-0.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-50"
            >
              <span>{expanded ? '접기' : '체크·질의'}</span>
              {expanded ? (
                <ChevronUp className="h-3 w-3" />
              ) : (
                <ChevronDown className="h-3 w-3" />
              )}
            </button>
          </div>
        </div>

        {expanded && (
          <div className="mt-2.5 space-y-2.5 border-t border-slate-200/70 pt-2.5 text-xs">
            <p className="text-[11px] leading-relaxed text-slate-600">{briefing.summary}</p>

            <div className="space-y-1">
              {briefing.checklist.map((item) => (
                <label
                  key={item.id}
                  className="flex cursor-pointer items-center gap-2 rounded-lg bg-white/80 px-2.5 py-1.5 text-[11px] ring-1 ring-slate-200/70"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(checkedMap[item.id])}
                    onChange={() => onToggleChecked(item.id)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
                  />
                  <span
                    className={
                      checkedMap[item.id]
                        ? 'text-slate-400 line-through'
                        : 'font-medium text-slate-800'
                    }
                  >
                    [{item.category}] {item.label}
                  </span>
                </label>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-800">
                <Sparkles className="h-3 w-3" />
                이달 추천 질의:
              </span>
              {briefing.recommendedQuestions.map((q) => (
                <button
                  key={q}
                  type="button"
                  data-testid="monthly-briefing-question-chip"
                  onClick={() => {
                    setExpanded(false);
                    onAskQuestion(q);
                  }}
                  className="rounded-full border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-medium text-blue-900 hover:bg-blue-50"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
