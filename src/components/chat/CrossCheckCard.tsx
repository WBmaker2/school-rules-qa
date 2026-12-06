import { Fragment, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileDiff,
  FileDown,
  FileSpreadsheet,
  HelpCircle,
  ListChecks,
  RefreshCw,
  Scale,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  ActiveCitationSelection,
  ChatMessage,
  ConfidenceLevel,
  CrossCheckVerdict,
} from '../../types/rulesQa';

interface CrossCheckCardProps {
  message: ChatMessage;
  isSelected: boolean;
  isRunning?: boolean;
  onSelectMessage: (messageId: string) => void;
  onClickFootnote: (selection: ActiveCitationSelection) => void;
  onToggleStep: (messageId: string, stepOrder: number) => void;
  onFollowUpClick: (question: string) => void;
  onExportSingleHwpx: (message: ChatMessage) => Promise<void>;
  onOpenRevisionDraft: (message: ChatMessage) => Promise<void>;
  onOpenAdminDocStudio?: (message: ChatMessage) => void;
  onRegenerate?: (messageId: string) => Promise<void>;
  onDeleteTurn?: (messageId: string) => void;
}

function getVerdictStyle(verdict: CrossCheckVerdict) {
  switch (verdict) {
    case 'MATCH':
      return {
        label: '규정·공지 일치',
        desc: '확인된 규정과 지침이 상호 부합합니다.',
        bg: 'bg-emerald-50 border-emerald-200 text-emerald-900',
        pill: 'bg-emerald-600 text-white',
        icon: CheckCircle2,
      };
    case 'NOTICE_SUPERSEDES':
      return {
        label: '교육청 최신 공지 우선 주의',
        desc: '학교 규정 외 교육청 최신 변경 기준을 함께 적용해야 합니다.',
        bg: 'bg-amber-50 border-amber-300 text-amber-950',
        pill: 'bg-amber-600 text-white',
        icon: AlertTriangle,
      };
    case 'CONFLICT_REVIEW_NEEDED':
      return {
        label: '규정 상충 · 개정 검토 필요',
        desc: '우리 학교 규정과 교육청 최신 공지 내용이 서로 다릅니다.',
        bg: 'bg-rose-50 border-rose-300 text-rose-950',
        pill: 'bg-rose-600 text-white',
        icon: AlertOctagon,
      };
    case 'INSUFFICIENT_DATA':
      return {
        label: '자료 미확인',
        desc: '업로드된 규정집·공지에서 직접적인 근거를 찾지 못했습니다.',
        bg: 'bg-slate-100 border-slate-300 text-slate-800',
        pill: 'bg-slate-600 text-white',
        icon: HelpCircle,
      };
  }
}

function getConfidenceLabel(level: ConfidenceLevel) {
  switch (level) {
    case 'HIGH_GROUNDED':
      return { text: '원문 근거 확인됨', cls: 'bg-white/80 text-emerald-800 border-emerald-200' };
    case 'PARTIAL':
      return { text: '부분 근거 확인', cls: 'bg-white/80 text-amber-800 border-amber-200' };
    case 'UNVERIFIED':
      return { text: '근거 미확인', cls: 'bg-white/80 text-slate-700 border-slate-300' };
  }
}

function renderSummaryWithFootnotes(
  text: string,
  messageId: string,
  onClickFootnote: (selection: ActiveCitationSelection) => void
) {
  const tokenRegex = /(\[(?:규정|공지|법령)\s*\d+\])/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    const match = part.match(/^\[(규정|공지|법령)\s*(\d+)\]$/);
    if (!match) {
      return <Fragment key={idx}>{part}</Fragment>;
    }
    const kind =
      match[1] === '규정' ? 'rule' : match[1] === '공지' ? 'notice' : 'law';
    const refIndex = Math.max(0, Number(match[2]) - 1);

    const toneCls =
      kind === 'rule'
        ? 'bg-blue-100 text-blue-800 hover:bg-blue-200'
        : kind === 'notice'
          ? 'bg-teal-100 text-teal-800 hover:bg-teal-200'
          : 'bg-purple-100 text-purple-800 hover:bg-purple-200';

    return (
      <button
        key={idx}
        type="button"
        data-testid={`footnote-${kind}-${refIndex + 1}`}
        onClick={(e) => {
          e.stopPropagation();
          onClickFootnote({ messageId, kind, index: refIndex });
        }}
        className={`mx-0.5 inline-flex -translate-y-0.5 items-center rounded px-1.5 py-0.5 text-[11px] font-bold transition ${toneCls}`}
        title="클릭하여 우측 원문 출처 패널에서 바로 대조"
      >
        {part}
      </button>
    );
  });
}

export function CrossCheckCard({
  message,
  isSelected,
  isRunning = false,
  onSelectMessage,
  onClickFootnote,
  onToggleStep,
  onFollowUpClick,
  onExportSingleHwpx,
  onOpenRevisionDraft,
  onOpenAdminDocStudio,
  onRegenerate,
  onDeleteTurn,
}: CrossCheckCardProps) {
  const [checklistOpen, setChecklistOpen] = useState(true);
  const [thoughtOpen, setThoughtOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  if (message.errorMessage) {
    return (
      <article className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 text-xs text-rose-900">
        <div className="flex items-center gap-2 font-bold">
          <AlertOctagon className="h-4 w-4 text-rose-600" />
          <span>질의 처리 중 오류가 발생했습니다</span>
        </div>
        <p className="mt-1.5 leading-relaxed">{message.errorMessage}</p>
      </article>
    );
  }

  const answer = message.answer;
  if (!answer) return null;

  const verdictStyle = getVerdictStyle(answer.verdict);
  const VerdictIcon = verdictStyle.icon;
  const confidenceBadge = getConfidenceLabel(answer.confidenceLevel);
  const checkedCount = answer.actionChecklist.filter(
    (item) => message.checkedSteps?.[item.stepOrder]
  ).length;
  const needsRevisionTable =
    answer.verdict === 'CONFLICT_REVIEW_NEEDED' ||
    answer.verdict === 'NOTICE_SUPERSEDES';

  const handleSingleExport = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setExporting(true);
    try {
      await onExportSingleHwpx(message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <article
      onClick={() => onSelectMessage(message.id)}
      data-testid="cross-check-card"
      className={`print-break-inside-avoid cursor-pointer overflow-hidden rounded-2xl border bg-white shadow-xs transition ${
        isSelected
          ? 'border-blue-400 ring-2 ring-blue-100'
          : 'border-slate-200 hover:border-slate-300'
      }`}
    >
      {/* Top Verdict Banner */}
      <div className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 ${verdictStyle.bg}`}>
        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid="verdict-badge"
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold shadow-2xs ${verdictStyle.pill}`}
          >
            <VerdictIcon className="h-3.5 w-3.5" />
            {verdictStyle.label}
          </span>
          <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${confidenceBadge.cls}`}>
            {confidenceBadge.text}
          </span>
          {message.isDemoResponse && (
            <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
              <Sparkles className="h-2.5 w-2.5" />
              샘플 체험 응답
            </span>
          )}
        </div>

        <div className="no-print flex flex-wrap items-center gap-1.5">
          {needsRevisionTable && (
            <button
              type="button"
              data-testid="open-revision-draft-btn"
              onClick={(e) => {
                e.stopPropagation();
                void onOpenRevisionDraft(message);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-400 bg-amber-100/80 px-2.5 py-1 text-[11px] font-bold text-amber-950 transition hover:bg-amber-200"
            >
              <FileDiff className="h-3.5 w-3.5 text-amber-800" />
              <span>신·구조문대비표</span>
            </button>
          )}
          {onOpenAdminDocStudio && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenAdminDocStudio(message);
              }}
              title="이 검증 결과로 위원회 안건지·가정통신문 .hwpx 생성"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300/80 bg-white/90 px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-white hover:text-amber-800"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-amber-600" />
              <span className="hidden sm:inline">안건·안내문</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleSingleExport}
            disabled={exporting}
            data-testid="card-export-hwpx-btn"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300/80 bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-white hover:text-blue-800"
          >
            <FileDown className="h-3.5 w-3.5 text-blue-700" />
            <span>{exporting ? '생성 중...' : '근거서 .hwpx'}</span>
          </button>
          {onRegenerate && (
            <button
              type="button"
              disabled={isRunning}
              data-testid="regenerate-answer-btn"
              onClick={(e) => {
                e.stopPropagation();
                void onRegenerate(message.id);
              }}
              title="동일 질문으로 다시 답변 생성"
              aria-label="답변 재생성"
              className="rounded-lg border border-slate-200 bg-white/90 p-1.5 text-slate-500 transition hover:bg-white hover:text-blue-700 disabled:opacity-40"
            >
              <RefreshCw className="h-3 w-3" />
            </button>
          )}
          {onDeleteTurn && (
            <button
              type="button"
              disabled={isRunning}
              onClick={(e) => {
                e.stopPropagation();
                onDeleteTurn(message.id);
              }}
              title="이 질의·응답 턴 삭제"
              aria-label="질의응답 턴 삭제"
              className="rounded-lg border border-slate-200 bg-white/90 p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Main Summary Body */}
      <div className="space-y-4 p-4">
        <div className="text-[14px] leading-7 text-slate-800">
          {renderSummaryWithFootnotes(answer.summaryAnswer, message.id, onClickFootnote)}
        </div>

        {/* Collapsible AI Thought Summary (from streaming) */}
        {message.thoughtSummary && (
          <div className="no-print">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setThoughtOpen((v) => !v);
              }}
              className="inline-flex items-center gap-1 rounded-md bg-indigo-50/80 px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              <Brain className="h-3 w-3" />
              <span>AI 교차검증 추론 요약 {thoughtOpen ? '접기' : '보기'}</span>
            </button>
            {thoughtOpen && (
              <div className="mt-1.5 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3 text-[11px] leading-relaxed text-indigo-950">
                {message.thoughtSummary}
              </div>
            )}
          </div>
        )}

        {/* Quick Citation Chips */}
        {(answer.schoolRuleRefs.length > 0 ||
          answer.officeNoticeRefs.length > 0 ||
          (answer.nationalLawRefs && answer.nationalLawRefs.length > 0)) && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
            <span className="mr-1 text-[11px] font-semibold text-slate-500">근거 바로보기:</span>
            {answer.schoolRuleRefs.map((ref, idx) => (
              <button
                key={`rule-chip-${idx}`}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClickFootnote({ messageId: message.id, kind: 'rule', index: idx });
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/70 px-2 py-1 text-[11px] font-semibold text-blue-800 transition hover:bg-blue-100"
              >
                <span>[규정{idx + 1}]</span>
                <span className="max-w-[180px] truncate font-medium">
                  {ref.articleRef}
                </span>
              </button>
            ))}
            {answer.officeNoticeRefs.map((ref, idx) => (
              <button
                key={`notice-chip-${idx}`}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClickFootnote({ messageId: message.id, kind: 'notice', index: idx });
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50/70 px-2 py-1 text-[11px] font-semibold text-teal-800 transition hover:bg-teal-100"
              >
                <span>[공지{idx + 1}]</span>
                <span className="max-w-[180px] truncate font-medium">{ref.noticeTitle}</span>
              </button>
            ))}
            {(answer.nationalLawRefs ?? []).map((ref, idx) => (
              <button
                key={`law-chip-${idx}`}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClickFootnote({ messageId: message.id, kind: 'law', index: idx });
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-purple-200 bg-purple-50/70 px-2 py-1 text-[11px] font-semibold text-purple-800 transition hover:bg-purple-100"
              >
                <span>[법령{idx + 1}]</span>
                <span className="max-w-[180px] truncate font-medium">{ref.lawName}</span>
              </button>
            ))}
          </div>
        )}

        {/* Conflict Detail Callout */}
        {answer.conflictDetail && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-950">
                <Scale className="h-4 w-4 text-amber-700" />
                <span>학교 규정 vs 교육청 공지 대조 주의사항</span>
              </div>
              {needsRevisionTable && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void onOpenRevisionDraft(message);
                  }}
                  className="no-print text-[11px] font-bold text-amber-800 underline hover:text-amber-950"
                >
                  개정안 신·구조문대비표 작성 →
                </button>
              )}
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-amber-900">{answer.conflictDetail}</p>
          </div>
        )}

        {/* Collapsible Action Checklist */}
        {answer.actionChecklist.length > 0 && (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/60">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setChecklistOpen((v) => !v);
              }}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-bold text-slate-800 hover:bg-slate-100/70"
            >
              <span className="flex items-center gap-2">
                <ListChecks className="h-4 w-4 text-blue-700" />
                담당 교사 실무 처리 체크리스트
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 tabular-nums ring-1 ring-slate-200">
                  {checkedCount}/{answer.actionChecklist.length} 완료
                </span>
              </span>
              {checklistOpen ? (
                <ChevronUp className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              )}
            </button>

            {checklistOpen && (
              <ul className="divide-y divide-slate-200/70 border-t border-slate-200/80 bg-white">
                {answer.actionChecklist.map((item) => {
                  const isChecked = Boolean(message.checkedSteps?.[item.stepOrder]);
                  return (
                    <li
                      key={item.stepOrder}
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-start gap-2.5 px-3.5 py-2.5"
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => onToggleStep(message.id, item.stepOrder)}
                        aria-label={`${item.stepOrder}단계 완료 표시`}
                        className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-700 focus:ring-blue-500"
                      />
                      <div className="min-w-0 flex-1 text-xs">
                        <div
                          className={`font-medium leading-relaxed ${
                            isChecked ? 'text-slate-400 line-through' : 'text-slate-800'
                          }`}
                        >
                          <span className="mr-1.5 font-bold text-blue-700">{item.stepOrder}.</span>
                          {item.task}
                        </div>
                        {(item.requiredForm || item.warningNote) && (
                          <div className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
                            {item.requiredForm && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">
                                서식/결재: {item.requiredForm}
                              </span>
                            )}
                            {item.warningNote && (
                              <span className="rounded bg-rose-50 px-1.5 py-0.5 font-medium text-rose-700">
                                유의: {item.warningNote}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {/* Follow-up Question Suggestions */}
        {answer.followUpQuestions.length > 0 && (
          <div className="no-print space-y-1.5 pt-1">
            <div className="text-[11px] font-semibold text-slate-500">
              이어서 물어보면 좋은 후속 질문 (Implicit Caching 문맥 유지)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {answer.followUpQuestions.map((fq, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onFollowUpClick(fq);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-left text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-900"
                >
                  <span>{fq}</span>
                  <ArrowRight className="h-3 w-3 shrink-0 opacity-60" />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Token/Mode Metadata Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[10px] text-slate-400">
          <div className="flex items-center gap-2">
            <span>
              모드:{' '}
              {message.mode === 'cross_check'
                ? '규정+공지 교차검증'
                : message.mode === 'notice_only'
                  ? '교육청 공지 단독'
                  : '학교 규정 단독'}
            </span>
            <span>·</span>
            <span>추론: {message.thinkingLevel}</span>
            {message.rateLimitFallbackUsed && (
              <>
                <span>·</span>
                <span className="text-amber-600">429 순차 폴백 적용</span>
              </>
            )}
          </div>
          {message.usage && (
            <span className="tabular-nums">
              입력 {message.usage.inputTokens.toLocaleString()}
              {message.usage.cachedTokens > 0 &&
                ` (캐시 ${message.usage.cachedTokens.toLocaleString()})`}{' '}
              · 출력 {message.usage.outputTokens.toLocaleString()}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
