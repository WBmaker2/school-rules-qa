import { CheckCircle2, GitCompareArrows, Globe, BookOpen, Loader2, ShieldAlert } from 'lucide-react';
import type { PipelineStepState } from '../../types/rulesQa';

interface PipelineStepperProps {
  state: PipelineStepState;
}

export function PipelineStepper({ state }: PipelineStepperProps) {
  if (state.stage === 'idle' || state.stage === 'done') return null;

  const isCrossCheck = state.mode === 'cross_check';
  const branchDone = state.stage === 'merging';

  return (
    <div
      data-testid="pipeline-stepper"
      className="mx-auto my-3 max-w-2xl rounded-2xl border border-blue-200 bg-white p-4 shadow-xs"
    >
      <div className="flex items-center gap-2 text-xs font-bold text-blue-900">
        <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
        <span>{state.message || '규정 및 공지를 분석하고 있습니다...'}</span>
      </div>

      {isCrossCheck && (
        <div className="mt-3 grid grid-cols-3 gap-2">
          <div
            className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-[11px] ${
              branchDone
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-blue-200 bg-blue-50/70 text-blue-800'
            }`}
          >
            {branchDone ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            ) : (
              <BookOpen className="h-3.5 w-3.5 shrink-0 text-blue-600" />
            )}
            <div className="min-w-0">
              <div className="font-semibold">Branch A</div>
              <div className="truncate text-[10px] opacity-80">학교 규정 검색</div>
            </div>
          </div>

          <div
            className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-[11px] ${
              branchDone
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-teal-200 bg-teal-50/70 text-teal-800'
            }`}
          >
            {branchDone ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            ) : (
              <Globe className="h-3.5 w-3.5 shrink-0 text-teal-600" />
            )}
            <div className="min-w-0">
              <div className="font-semibold">Branch B</div>
              <div className="truncate text-[10px] opacity-80">교육청 공지 분석</div>
            </div>
          </div>

          <div
            className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-[11px] ${
              state.stage === 'merging'
                ? 'border-indigo-300 bg-indigo-50 text-indigo-900'
                : 'border-slate-200 bg-slate-50 text-slate-400'
            }`}
          >
            <GitCompareArrows
              className={`h-3.5 w-3.5 shrink-0 ${
                state.stage === 'merging' ? 'animate-pulse text-indigo-600' : 'text-slate-400'
              }`}
            />
            <div className="min-w-0">
              <div className="font-semibold">Merge 교차검증</div>
              <div className="truncate text-[10px] opacity-80">충돌·우선순위 판정</div>
            </div>
          </div>
        </div>
      )}

      {state.rateLimitFallbackUsed && (
        <div className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span>무료 티어 RPM 제한(429)이 감지되어 자동 백오프 순차 수집으로 전환했습니다.</span>
        </div>
      )}
    </div>
  );
}
