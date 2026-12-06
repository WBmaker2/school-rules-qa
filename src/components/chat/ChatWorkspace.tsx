import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  GitCompareArrows,
  Globe,
  Send,
  ShieldAlert,
  Sparkles,
  Zap,
  Brain,
} from 'lucide-react';
import type {
  ActiveCitationSelection,
  ChatMessage,
  PipelineStepState,
  QaMode,
} from '../../types/rulesQa';
import { scanAndSanitizePii } from '../../services/piiSanitizer';
import { CrossCheckCard } from './CrossCheckCard';
import { PipelineStepper } from './PipelineStepper';

const PRESET_QUESTIONS = [
  {
    category: '학업성적',
    text: '지필평가 당일 병결 학생의 인정점 산출 기준은?',
  },
  {
    category: '교직원 복무',
    text: '경조사 휴가 일수와 나이스 복무 상신 시 증빙서류는?',
  },
  {
    category: '출장·여비',
    text: '관내 출장과 관외 출장 여비 지급 기준 차이는?',
  },
  {
    category: '방과후·학운위',
    text: '방과후학교 강사 교체 시 학교운영위원회 심의 절차는?',
  },
];

interface ChatWorkspaceProps {
  messages: ChatMessage[];
  activeMessageId: string | null;
  currentMode: QaMode;
  hasApiKey: boolean;
  deepVerifyMode: boolean;
  isRunning: boolean;
  pipelineState: PipelineStepState;
  onToggleDeepVerify: () => void;
  onAskQuestion: (question: string) => Promise<void>;
  onSelectMessage: (messageId: string) => void;
  onClickFootnote: (selection: ActiveCitationSelection) => void;
  onToggleStep: (messageId: string, stepOrder: number) => void;
  onExportSingleHwpx: (message: ChatMessage) => Promise<void>;
  onOpenApiKeyModal: () => void;
  onSetupDemoWorkspace: () => void;
}

function getModeBadgeInfo(mode: QaMode) {
  switch (mode) {
    case 'cross_check':
      return {
        label: '규정+공지 교차검증',
        icon: GitCompareArrows,
        className: 'border-indigo-200 bg-indigo-50 text-indigo-800',
      };
    case 'notice_only':
      return {
        label: '공지 단독',
        icon: Globe,
        className: 'border-teal-200 bg-teal-50 text-teal-800',
      };
    default:
      return {
        label: '규정 단독',
        icon: BookOpen,
        className: 'border-blue-200 bg-blue-50 text-blue-800',
      };
  }
}

export function ChatWorkspace({
  messages,
  activeMessageId,
  currentMode,
  hasApiKey,
  deepVerifyMode,
  isRunning,
  pipelineState,
  onToggleDeepVerify,
  onAskQuestion,
  onSelectMessage,
  onClickFootnote,
  onToggleStep,
  onExportSingleHwpx,
  onOpenApiKeyModal,
  onSetupDemoWorkspace,
}: ChatWorkspaceProps) {
  const [inputValue, setInputValue] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const piiScan = useMemo(() => scanAndSanitizePii(inputValue), [inputValue]);
  const modeInfo = getModeBadgeInfo(currentMode);
  const ModeIcon = modeInfo.icon;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, pipelineState.stage]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || isRunning || piiScan.hasPii) return;
    const question = inputValue.trim();
    setInputValue('');
    await onAskQuestion(question);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (inputValue.trim() && !isRunning && !piiScan.hasPii) {
        const question = inputValue.trim();
        setInputValue('');
        void onAskQuestion(question);
      }
    }
  };

  return (
    <main className="flex min-h-0 flex-1 flex-col bg-[#F4F6FA]">
      {/* Scrollable Chat History */}
      <div className="workspace-scroll min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        {messages.length === 0 ? (
          <div className="mx-auto flex max-w-2xl flex-col items-center pt-6 pb-8">
            <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-white px-3 py-1 text-[11px] font-semibold text-blue-800 shadow-2xs">
              <Sparkles className="h-3.5 w-3.5 text-blue-600" />
              <span>File Search 영구 RAG + URL Context 자동 교차 검증</span>
            </div>

            <h1 className="text-center text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              우리 학교 규정과 교육청 최신 공지를 한 번에 대조하세요
            </h1>
            <p className="mt-2 max-w-lg text-center text-xs leading-relaxed text-slate-600 sm:text-[13px]">
              수백 쪽 규정집(PDF·HWPX)과 교육청 공지 링크를 연결하면 <strong>몇 조 몇 항</strong>인지
              원문 출처와 함께 답변하고, 규정과 공지가 다르면 즉시 경고 배지를 띄워줍니다.
            </p>

            {!hasApiKey && (
              <div className="mt-5 flex w-full flex-col items-start justify-between gap-3 rounded-2xl border border-blue-200/80 bg-white p-4 shadow-xs sm:flex-row sm:items-center">
                <div className="text-xs leading-relaxed text-slate-700">
                  <strong className="font-bold text-slate-900">API 키 없이도 바로 체험 가능:</strong>{' '}
                  아래 빈출 질문을 클릭하면 교차 검증·충돌 판정·각주 점프·HWPX 내보내기를 즉시 테스트할 수 있습니다.
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={onSetupDemoWorkspace}
                    data-testid="setup-demo-workspace-btn"
                    className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                  >
                    샘플 자료 채우기
                  </button>
                  <button
                    type="button"
                    onClick={onOpenApiKeyModal}
                    className="rounded-lg bg-[#1E3A8A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-900"
                  >
                    무료 키 연결
                  </button>
                </div>
              </div>
            )}

            {/* Preset Question Chips */}
            <div className="mt-6 w-full">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                  신규·전입 교사 빈출 업무 질문
                </span>
                <span className="text-[11px] text-slate-400">클릭하면 바로 질의합니다</span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {PRESET_QUESTIONS.map((preset) => (
                  <button
                    key={preset.text}
                    type="button"
                    disabled={isRunning}
                    data-testid="preset-question-chip"
                    onClick={() => void onAskQuestion(preset.text)}
                    className="group flex flex-col items-start rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-2xs transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-sm disabled:opacity-50"
                  >
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 group-hover:bg-blue-50 group-hover:text-blue-700">
                      {preset.category}
                    </span>
                    <span className="mt-2 text-xs font-semibold leading-relaxed text-slate-800 group-hover:text-blue-950">
                      “{preset.text}”
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-4 pb-4">
            {messages.map((msg) =>
              msg.role === 'user' ? (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#1E3A8A] px-4 py-2.5 text-xs leading-relaxed text-white shadow-xs sm:text-[13px]">
                    <div className="mb-1 flex items-center gap-1.5 text-[10px] text-blue-200">
                      <span>교사 질의</span>
                      <span>·</span>
                      <span>
                        {msg.mode === 'cross_check'
                          ? '규정+공지 교차검증'
                          : msg.mode === 'notice_only'
                            ? '공지 단독'
                            : '규정 단독'}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap font-medium">{msg.question}</p>
                  </div>
                </div>
              ) : (
                <CrossCheckCard
                  key={msg.id}
                  message={msg}
                  isSelected={activeMessageId === msg.id}
                  onSelectMessage={onSelectMessage}
                  onClickFootnote={onClickFootnote}
                  onToggleStep={onToggleStep}
                  onFollowUpClick={(q) => void onAskQuestion(q)}
                  onExportSingleHwpx={onExportSingleHwpx}
                />
              )
            )}

            <PipelineStepper state={pipelineState} />
            <div ref={endRef} />
          </div>
        )}
      </div>

      {/* Bottom Sticky Composer */}
      <div className="no-print shrink-0 border-t border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div className="mx-auto max-w-3xl space-y-2">
          {/* PII Warning Guard Banner */}
          {piiScan.hasPii && (
            <div
              data-testid="pii-warning-banner"
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-900"
            >
              <div className="flex items-start gap-2">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <div>
                  <strong className="font-bold">개인정보 전송 차단 (PiiSanitizer):</strong>{' '}
                  {Array.from(new Set(piiScan.findings.map((f) => f.label))).join(', ')} 패턴이
                  감지되었습니다. 비식별화 치환 후 질문해 주세요.
                </div>
              </div>
              <button
                type="button"
                data-testid="pii-sanitize-btn"
                onClick={() => setInputValue(piiScan.sanitizedText)}
                className="shrink-0 rounded-lg bg-rose-600 px-2.5 py-1.5 text-[11px] font-bold text-white shadow-2xs transition hover:bg-rose-700"
              >
                비식별화 자동 치환 (학생 A 등)
              </button>
            </div>
          )}

          {/* Mode + Thinking Level Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                data-testid="active-mode-badge"
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${modeInfo.className}`}
              >
                <ModeIcon className="h-3 w-3" />
                자동 모드: {modeInfo.label}
              </span>
              {!hasApiKey && (
                <span className="text-[11px] font-medium text-amber-700">
                  (API 키 미설정 · 체험 모드 동작)
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={onToggleDeepVerify}
              data-testid="thinking-level-toggle"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                deepVerifyMode
                  ? 'border-indigo-300 bg-indigo-50 text-indigo-800'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
              title="Merge 교차 검증 추론 강도 전환"
            >
              {deepVerifyMode ? (
                <>
                  <Brain className="h-3 w-3 text-indigo-600" />
                  <span>정밀 대조 (thinking: high)</span>
                </>
              ) : (
                <>
                  <Zap className="h-3 w-3 text-amber-500" />
                  <span>빠른 답변 (thinking: medium)</span>
                </>
              )}
            </button>
          </div>

          {/* Textarea + Submit */}
          <form onSubmit={handleSubmit} className="relative flex items-end gap-2">
            <textarea
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={2}
              placeholder="예: 지필평가 당일 독감으로 등교중지된 학생의 인정점은 몇 %인가요? (Shift+Enter 줄바꿈)"
              data-testid="question-input"
              className="min-h-[48px] max-h-36 flex-1 resize-none rounded-xl border border-slate-300 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-100"
            />
            <button
              type="submit"
              disabled={!inputValue.trim() || isRunning || piiScan.hasPii}
              data-testid="send-question-btn"
              className="inline-flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 text-xs font-bold text-white shadow-xs transition hover:bg-blue-900 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">질의하기</span>
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
