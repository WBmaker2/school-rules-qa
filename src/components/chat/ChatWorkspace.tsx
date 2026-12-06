import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Brain,
  GitCompareArrows,
  Globe,
  Pencil,
  Scale,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Zap,
} from 'lucide-react';
import type {
  ActiveCitationSelection,
  ChatMessage,
  PipelineStepState,
  PresetQuestionItem,
  QaMode,
  QaSession,
  SessionCategory,
} from '../../types/rulesQa';
import { scanAndSanitizePii } from '../../services/piiSanitizer';
import { MonthlyBriefingBanner } from '../MonthlyBriefingBanner';
import { CrossCheckCard } from './CrossCheckCard';
import { PipelineStepper } from './PipelineStepper';
import { SessionSidebarBar } from './SessionSidebarBar';

interface ChatWorkspaceProps {
  sessions: QaSession[];
  activeSessionId: string;
  sessionSearchQuery: string;
  onSessionSearchChange: (q: string) => void;
  onSelectSession: (sessionId: string) => void;
  onCreateSession: (title?: string, category?: SessionCategory) => void;
  onDeleteSession: (sessionId: string) => void;
  messages: ChatMessage[];
  presetQuestions: PresetQuestionItem[];
  activeMessageId: string | null;
  currentMode: QaMode;
  hasApiKey: boolean;
  deepVerifyMode: boolean;
  enableNationalLawCheck: boolean;
  isRunning: boolean;
  pipelineState: PipelineStepState;
  briefingCheckedMap: Record<string, boolean>;
  onToggleBriefingTask: (taskId: string) => void;
  onToggleDeepVerify: () => void;
  onToggleNationalLawCheck: () => void;
  onAskQuestion: (question: string) => Promise<void>;
  onCancelRequest: () => void;
  onRegenerateAnswer: (messageId: string) => Promise<void>;
  onEditAndResendQuestion: (userMessageId: string, nextText: string) => Promise<void>;
  onDeleteTurn: (messageId: string) => void;
  onSelectMessage: (messageId: string) => void;
  onClickFootnote: (selection: ActiveCitationSelection) => void;
  onToggleStep: (messageId: string, stepOrder: number) => void;
  onExportSingleHwpx: (message: ChatMessage) => Promise<void>;
  onOpenRevisionDraft: (message: ChatMessage) => Promise<void>;
  onOpenAdminDocStudio: (message: ChatMessage) => void;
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
  sessions,
  activeSessionId,
  sessionSearchQuery,
  onSessionSearchChange,
  onSelectSession,
  onCreateSession,
  onDeleteSession,
  messages,
  presetQuestions,
  activeMessageId,
  currentMode,
  hasApiKey,
  deepVerifyMode,
  enableNationalLawCheck,
  isRunning,
  pipelineState,
  briefingCheckedMap,
  onToggleBriefingTask,
  onToggleDeepVerify,
  onToggleNationalLawCheck,
  onAskQuestion,
  onCancelRequest,
  onRegenerateAnswer,
  onEditAndResendQuestion,
  onDeleteTurn,
  onSelectMessage,
  onClickFootnote,
  onToggleStep,
  onExportSingleHwpx,
  onOpenRevisionDraft,
  onOpenAdminDocStudio,
  onOpenApiKeyModal,
  onSetupDemoWorkspace,
}: ChatWorkspaceProps) {
  const [inputValue, setInputValue] = useState('');
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const piiScan = useMemo(() => scanAndSanitizePii(inputValue), [inputValue]);
  const modeInfo = getModeBadgeInfo(currentMode);
  const ModeIcon = modeInfo.icon;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, pipelineState.stage, pipelineState.thoughtSummary]);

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
      {/* Multi-Session Tab Bar & Keyword Search */}
      <SessionSidebarBar
        sessions={sessions}
        activeSessionId={activeSessionId}
        searchQuery={sessionSearchQuery}
        onSearchChange={onSessionSearchChange}
        onSelectSession={onSelectSession}
        onCreateSession={onCreateSession}
        onDeleteSession={onDeleteSession}
      />

      {/* Monthly Academic Calendar Proactive Briefing */}
      <MonthlyBriefingBanner
        checkedMap={briefingCheckedMap}
        onToggleChecked={onToggleBriefingTask}
        onAskQuestion={(q) => void onAskQuestion(q)}
      />

      {/* Scrollable Chat History */}
      <div className="workspace-scroll min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        {messages.length === 0 ? (
          <div className="mx-auto flex max-w-2xl flex-col items-center pt-5 pb-8">
            <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-white px-3 py-1 text-[11px] font-semibold text-blue-800 shadow-2xs">
              <Sparkles className="h-3.5 w-3.5 text-blue-600" />
              <span>File Search 영구 RAG + URL Context 자동 교차 검증</span>
            </div>

            <h1 className="text-center text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              우리 학교 규정과 교육청 최신 공지를 한 번에 대조하세요
            </h1>
            <p className="mt-2 max-w-lg text-center text-xs leading-relaxed text-slate-600 sm:text-[13px]">
              수백 쪽 규정집(PDF·HWPX)과 교육청 공지 링크를 연결하면 <strong>몇 조 몇 항</strong>인지
              원문 출처와 함께 답변하고, 규정과 공지가 다르면 신·구조문대비표(`.hwpx`)까지 자동 작성합니다.
            </p>

            {!hasApiKey && (
              <div className="mt-5 flex w-full flex-col items-start justify-between gap-3 rounded-2xl border border-blue-200/80 bg-white p-4 shadow-xs sm:flex-row sm:items-center">
                <div className="text-xs leading-relaxed text-slate-700">
                  <strong className="font-bold text-slate-900">API 키 없이도 바로 체험 가능:</strong>{' '}
                  경상북도교육청 샘플 공지와 규정집으로 교차 검증·충돌 판정·신·구조문대비표 `.hwpx`를 바로 테스트해 보세요.
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={onSetupDemoWorkspace}
                    data-testid="setup-demo-workspace-btn"
                    className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                  >
                    경북 샘플 채우기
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
                {presetQuestions.map((preset) => (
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
                <div key={msg.id} className="group flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#1E3A8A] px-4 py-2.5 text-xs leading-relaxed text-white shadow-xs sm:text-[13px]">
                    <div className="mb-1 flex items-center justify-between gap-2 text-[10px] text-blue-200">
                      <div className="flex items-center gap-1.5">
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
                      {!isRunning && editingMsgId !== msg.id && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMsgId(msg.id);
                            setEditingText(msg.question);
                          }}
                          title="질문 수정 후 재질의"
                          className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] text-blue-200 opacity-70 hover:bg-white/10 hover:text-white hover:opacity-100"
                        >
                          <Pencil className="h-2.5 w-2.5" />
                          <span>수정</span>
                        </button>
                      )}
                    </div>

                    {editingMsgId === msg.id ? (
                      <div className="space-y-1.5">
                        <textarea
                          rows={2}
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          className="w-full rounded-lg bg-white/95 p-2 text-xs text-slate-900 outline-none"
                        />
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingMsgId(null)}
                            className="rounded bg-white/15 px-2 py-1 text-[10px] font-semibold text-white hover:bg-white/25"
                          >
                            취소
                          </button>
                          <button
                            type="button"
                            disabled={!editingText.trim() || scanAndSanitizePii(editingText).hasPii}
                            onClick={() => {
                              const next = editingText.trim();
                              setEditingMsgId(null);
                              void onEditAndResendQuestion(msg.id, next);
                            }}
                            className="rounded bg-white px-2.5 py-1 text-[10px] font-bold text-blue-900 hover:bg-blue-50 disabled:opacity-50"
                          >
                            수정 후 재질의
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="whitespace-pre-wrap font-medium">{msg.question}</p>
                    )}
                  </div>
                </div>
              ) : (
                <CrossCheckCard
                  key={msg.id}
                  message={msg}
                  isSelected={activeMessageId === msg.id}
                  isRunning={isRunning}
                  onSelectMessage={onSelectMessage}
                  onClickFootnote={onClickFootnote}
                  onToggleStep={onToggleStep}
                  onFollowUpClick={(q) => void onAskQuestion(q)}
                  onExportSingleHwpx={onExportSingleHwpx}
                  onOpenRevisionDraft={onOpenRevisionDraft}
                  onOpenAdminDocStudio={onOpenAdminDocStudio}
                  onRegenerate={onRegenerateAnswer}
                  onDeleteTurn={onDeleteTurn}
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

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleNationalLawCheck}
                data-testid="national-law-toggle"
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                  enableNationalLawCheck
                    ? 'border-purple-300 bg-purple-50 text-purple-800'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
                title="상위 국가법령(law.go.kr) → 교육청 공지 → 학교 규정 3단 계층 교차 검증"
              >
                <Scale className="h-3 w-3 text-purple-600" />
                <span>3단 법령 검증 {enableNationalLawCheck ? 'ON' : 'OFF'}</span>
              </button>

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
                    <span>정밀 대조 (high)</span>
                  </>
                ) : (
                  <>
                    <Zap className="h-3 w-3 text-amber-500" />
                    <span>빠른 답변 (medium)</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Textarea + Submit / Cancel */}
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
            {isRunning ? (
              <button
                type="button"
                data-testid="cancel-question-btn"
                onClick={onCancelRequest}
                className="inline-flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-bold text-white shadow-xs transition hover:bg-rose-700"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>중지</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!inputValue.trim() || piiScan.hasPii}
                data-testid="send-question-btn"
                className="inline-flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 text-xs font-bold text-white shadow-xs transition hover:bg-blue-900 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">질의하기</span>
              </button>
            )}
          </form>
        </div>
      </div>
    </main>
  );
}
