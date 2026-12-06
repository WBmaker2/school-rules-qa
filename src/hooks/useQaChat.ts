import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ActiveCitationSelection,
  AppSettings,
  ChatMessage,
  FaqAnalyticsEvent,
  NoticeSource,
  PipelineStepState,
  QaSession,
  RegulationDocument,
  SessionCategory,
  UrlContextCheckResult,
} from '../types/rulesQa';
import { createAnonymousFaqEvent, reportFaqEventToSchoolProxy } from '../services/faqAnalyticsService';
import { formatGeminiError } from '../services/gemini/geminiClient';
import { hasActiveAiCredential } from '../services/gemini/proxyTransport';
import {
  determineQaMode,
  executeQaPipeline,
  isAbortError,
  runDemoQaPipeline,
} from '../services/gemini/qaOrchestrator';
import {
  createNewSession,
  DEFAULT_STATS,
  loadActiveSessionId,
  loadSessions,
  saveActiveSessionId,
  saveSessions,
  searchSessionsByKeyword,
} from '../services/storageManager';

export interface UseQaChatParams {
  settings: AppSettings;
  documents: RegulationDocument[];
  notices: NoticeSource[];
  onApplyUrlResults: (results: UrlContextCheckResult[]) => void;
  onRecordFaqEvent?: (event: FaqAnalyticsEvent) => void;
}

export function useQaChat({
  settings,
  documents,
  notices,
  onApplyUrlResults,
  onRecordFaqEvent,
}: UseQaChatParams) {
  const [sessions, setSessions] = useState<QaSession[]>(() => [
    createNewSession('기본 업무 상담', '전체'),
  ]);
  const [activeSessionId, setActiveSessionId] = useState<string>('');
  const [sessionsLoaded, setSessionsLoaded] = useState(false);
  const [sessionSearchQuery, setSessionSearchQuery] = useState('');

  const [isRunning, setIsRunning] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const [pipelineState, setPipelineState] = useState<PipelineStepState>({
    stage: 'idle',
    mode: 'school_only',
    message: '',
  });
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
  const [activeCitation, setActiveCitation] = useState<ActiveCitationSelection | null>(null);

  // Load persisted sessions (with lossless migration from v1 messages)
  useEffect(() => {
    let active = true;
    loadSessions().then((loaded) => {
      if (!active) return;
      const validSessions =
        loaded.length > 0 ? loaded : [createNewSession('기본 업무 상담', '전체')];
      setSessions(validSessions);

      const savedId = loadActiveSessionId();
      const targetSession =
        validSessions.find((s) => s.id === savedId) ?? validSessions[0];
      setActiveSessionId(targetSession.id);

      const lastAssistant = [...targetSession.messages]
        .reverse()
        .find((m) => m.role === 'assistant');
      setActiveMessageId(lastAssistant?.id ?? null);
      setSessionsLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!sessionsLoaded) return;
    void saveSessions(sessions);
  }, [sessions, sessionsLoaded]);

  useEffect(() => {
    if (!sessionsLoaded || !activeSessionId) return;
    saveActiveSessionId(activeSessionId);
  }, [activeSessionId, sessionsLoaded]);

  const activeSession = useMemo(() => {
    return sessions.find((s) => s.id === activeSessionId) ?? sessions[0];
  }, [sessions, activeSessionId]);

  const filteredSessions = useMemo(
    () => searchSessionsByKeyword(sessions, sessionSearchQuery),
    [sessions, sessionSearchQuery]
  );

  const messages = activeSession?.messages ?? [];
  const stats = activeSession?.stats ?? DEFAULT_STATS;
  const currentMode = determineQaMode(documents, notices);

  const selectSession = useCallback(
    (sessionId: string) => {
      const target = sessions.find((s) => s.id === sessionId);
      if (!target) return;
      setActiveSessionId(target.id);
      setActiveCitation(null);
      const lastAssistant = [...target.messages]
        .reverse()
        .find((m) => m.role === 'assistant');
      setActiveMessageId(lastAssistant?.id ?? null);
    },
    [sessions]
  );

  const createSession = useCallback(
    (title?: string, category: SessionCategory = '전체') => {
      const label =
        title?.trim() ||
        (category !== '전체' ? `${category} 업무 상담` : `업무 상담 ${sessions.length + 1}`);
      const next = createNewSession(label, category);
      setSessions((prev) => [next, ...prev]);
      setActiveSessionId(next.id);
      setActiveMessageId(null);
      setActiveCitation(null);
      setPipelineState({ stage: 'idle', mode: currentMode, message: '' });
      return next;
    },
    [sessions.length, currentMode]
  );

  const renameSession = useCallback((sessionId: string, newTitle: string) => {
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    setSessions((prev) =>
      prev.map((s) =>
        s.id === sessionId
          ? { ...s, title: trimmed, updatedAt: new Date().toISOString() }
          : s
      )
    );
  }, []);

  const updateSessionCategory = useCallback(
    (sessionId: string, category: SessionCategory) => {
      setSessions((prev) =>
        prev.map((s) =>
          s.id === sessionId
            ? { ...s, category, updatedAt: new Date().toISOString() }
            : s
        )
      );
    },
    []
  );

  const deleteSession = useCallback(
    (sessionId: string) => {
      setSessions((prev) => {
        const remaining = prev.filter((s) => s.id !== sessionId);
        if (remaining.length === 0) {
          const fresh = createNewSession('기본 업무 상담', '전체');
          setActiveSessionId(fresh.id);
          setActiveMessageId(null);
          return [fresh];
        }
        if (sessionId === activeSessionId) {
          const next = remaining[0];
          setActiveSessionId(next.id);
          const lastAssistant = [...next.messages]
            .reverse()
            .find((m) => m.role === 'assistant');
          setActiveMessageId(lastAssistant?.id ?? null);
        }
        return remaining;
      });
      setActiveCitation(null);
    },
    [activeSessionId]
  );

  const clearCurrentSession = useCallback(() => {
    if (!activeSession) return;
    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSession.id
          ? {
              ...s,
              messages: [],
              stats: { ...DEFAULT_STATS },
              updatedAt: new Date().toISOString(),
            }
          : s
      )
    );
    setActiveMessageId(null);
    setActiveCitation(null);
    setPipelineState({ stage: 'idle', mode: currentMode, message: '' });
  }, [activeSession, currentMode]);

  const askQuestion = useCallback(
    async (questionText: string, forceDemo = false) => {
      const trimmed = questionText.trim();
      if (!trimmed || isRunning || !activeSession) return;

      const targetSessionId = activeSession.id;
      const mode = determineQaMode(documents, notices);
      const userMessageId = `msg-user-${Date.now()}`;
      const nowIso = new Date().toISOString();

      const userMessage: ChatMessage = {
        id: userMessageId,
        role: 'user',
        createdAt: nowIso,
        question: trimmed,
        mode,
        thinkingLevel: settings.deepVerifyMode ? 'high' : 'medium',
      };

      setSessions((prev) =>
        prev.map((s) => {
          if (s.id !== targetSessionId) return s;
          const isDefaultTitle =
            s.messages.length === 0 &&
            (s.title === '기본 업무 상담' || /^업무 상담 \d+$/.test(s.title));
          const autoTitle = isDefaultTitle
            ? trimmed.length > 20
              ? `${trimmed.slice(0, 20)}…`
              : trimmed
            : s.title;
          return {
            ...s,
            title: autoTitle,
            updatedAt: nowIso,
            messages: [...s.messages, userMessage],
          };
        })
      );

      setIsRunning(true);
      setActiveCitation(null);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      const useDemo = forceDemo || !hasActiveAiCredential(settings);

      try {
        const selectedNotices = notices.filter((n) => n.selected);
        const result = useDemo
          ? await runDemoQaPipeline({
              question: trimmed,
              mode,
              deepVerifyMode: settings.deepVerifyMode,
              enableNationalLawCheck: settings.enableNationalLawCheck,
              hasFallbackAttachment: selectedNotices.some((n) => Boolean(n.fallbackAttachment)),
              noticeUrls: selectedNotices.map((n) => n.url).filter(Boolean),
              signal: controller.signal,
              onProgress: setPipelineState,
            })
          : await executeQaPipeline({
              apiKey: settings.apiKey,
              schoolName: settings.schoolName,
              fileSearchStoreName: settings.fileSearchStoreName,
              selectedDocuments: documents,
              selectedNotices: notices,
              question: trimmed,
              previousInteractionId: activeSession.stats.lastInteractionId,
              deepVerifyMode: settings.deepVerifyMode,
              enableWebSearchFallback: settings.enableWebSearchFallback,
              enableNationalLawCheck: settings.enableNationalLawCheck,
              signal: controller.signal,
              onProgress: setPipelineState,
            });

        if (result.urlContextResults.length > 0) {
          onApplyUrlResults(result.urlContextResults);
        }

        // Record anonymous FAQ analytics (PII-sanitized)
        const faqEvent = createAnonymousFaqEvent({
          question: trimmed,
          verdict: result.answer.verdict,
          mode: result.mode,
        });
        onRecordFaqEvent?.(faqEvent);
        void reportFaqEventToSchoolProxy(faqEvent);

        const assistantId = `msg-ai-${Date.now()}`;
        const assistantMessage: ChatMessage = {
          id: assistantId,
          role: 'assistant',
          createdAt: new Date().toISOString(),
          question: trimmed,
          mode: result.mode,
          thinkingLevel: result.thinkingLevel,
          interactionId: result.interactionId,
          answer: result.answer,
          fileCitations: result.fileCitations,
          urlCitations: result.urlCitations,
          urlContextResults: result.urlContextResults,
          usage: result.usage,
          rateLimitFallbackUsed: result.rateLimitFallbackUsed,
          isDemoResponse: useDemo,
          checkedSteps: {},
          thoughtSummary: result.thoughtSummary,
        };

        setSessions((prev) =>
          prev.map((s) => {
            if (s.id !== targetSessionId) return s;
            return {
              ...s,
              updatedAt: new Date().toISOString(),
              messages: [...s.messages, assistantMessage],
              stats: {
                totalInputTokens: s.stats.totalInputTokens + result.usage.inputTokens,
                totalOutputTokens: s.stats.totalOutputTokens + result.usage.outputTokens,
                totalCachedTokens: s.stats.totalCachedTokens + result.usage.cachedTokens,
                totalThoughtTokens: s.stats.totalThoughtTokens + result.usage.thoughtTokens,
                turns: s.stats.turns + 1,
                implicitCacheActive:
                  Boolean(result.interactionId) || s.stats.implicitCacheActive,
                lastInteractionId: useDemo
                  ? s.stats.lastInteractionId
                  : (result.interactionId ?? s.stats.lastInteractionId),
              },
            };
          })
        );
        setActiveMessageId(assistantId);
      } catch (error) {
        if (isAbortError(error)) {
          setPipelineState({
            stage: 'idle',
            mode,
            message: '질의 실행이 중지되었습니다.',
          });
          return;
        }
        const errMessage = formatGeminiError(error);
        const errorMsgId = `msg-err-${Date.now()}`;
        setPipelineState({
          stage: 'error',
          mode,
          message: errMessage,
        });
        setSessions((prev) =>
          prev.map((s) =>
            s.id !== targetSessionId
              ? s
              : {
                  ...s,
                  updatedAt: new Date().toISOString(),
                  messages: [
                    ...s.messages,
                    {
                      id: errorMsgId,
                      role: 'assistant',
                      createdAt: new Date().toISOString(),
                      question: trimmed,
                      mode,
                      thinkingLevel: settings.deepVerifyMode ? 'high' : 'medium',
                      errorMessage: errMessage,
                    },
                  ],
                }
          )
        );
        setActiveMessageId(errorMsgId);
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setIsRunning(false);
      }
    },
    [
      activeSession,
      documents,
      notices,
      isRunning,
      settings,
      onApplyUrlResults,
      onRecordFaqEvent,
    ]
  );

  const cancelActiveRequest = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const deleteMessagePair = useCallback(
    (messageId: string) => {
      if (!activeSession || isRunning) return;
      const targetSessionId = activeSession.id;
      setSessions((prev) =>
        prev.map((s) => {
          if (s.id !== targetSessionId) return s;
          const idx = s.messages.findIndex((m) => m.id === messageId);
          if (idx === -1) return s;
          const target = s.messages[idx];
          const toRemove = new Set<string>([messageId]);
          if (target.role === 'assistant' && idx > 0 && s.messages[idx - 1].role === 'user') {
            toRemove.add(s.messages[idx - 1].id);
          } else if (
            target.role === 'user' &&
            idx + 1 < s.messages.length &&
            s.messages[idx + 1].role === 'assistant'
          ) {
            toRemove.add(s.messages[idx + 1].id);
          }
          return {
            ...s,
            updatedAt: new Date().toISOString(),
            messages: s.messages.filter((m) => !toRemove.has(m.id)),
          };
        })
      );
      setActiveCitation(null);
    },
    [activeSession, isRunning]
  );

  const regenerateAnswer = useCallback(
    async (assistantMessageId: string) => {
      if (!activeSession || isRunning) return;
      const idx = activeSession.messages.findIndex((m) => m.id === assistantMessageId);
      if (idx === -1) return;
      const targetMsg = activeSession.messages[idx];
      const questionText = targetMsg.question;
      // Remove the target user+assistant turn (and any subsequent messages) before re-asking
      const cutIndex =
        idx > 0 && activeSession.messages[idx - 1].role === 'user' ? idx - 1 : idx;
      const targetSessionId = activeSession.id;
      setSessions((prev) =>
        prev.map((s) =>
          s.id === targetSessionId
            ? {
                ...s,
                updatedAt: new Date().toISOString(),
                messages: s.messages.slice(0, cutIndex),
              }
            : s
        )
      );
      await askQuestion(questionText);
    },
    [activeSession, isRunning, askQuestion]
  );

  const editAndResendQuestion = useCallback(
    async (userMessageId: string, newQuestionText: string) => {
      const trimmed = newQuestionText.trim();
      if (!activeSession || isRunning || !trimmed) return;
      const idx = activeSession.messages.findIndex((m) => m.id === userMessageId);
      if (idx === -1) return;
      const targetSessionId = activeSession.id;
      setSessions((prev) =>
        prev.map((s) =>
          s.id === targetSessionId
            ? {
                ...s,
                updatedAt: new Date().toISOString(),
                messages: s.messages.slice(0, idx),
              }
            : s
        )
      );
      await askQuestion(trimmed);
    },
    [activeSession, isRunning, askQuestion]
  );

  const toggleChecklistStep = useCallback(
    (messageId: string, stepOrder: number) => {
      if (!activeSession) return;
      const targetSessionId = activeSession.id;
      setSessions((prev) =>
        prev.map((s) => {
          if (s.id !== targetSessionId) return s;
          return {
            ...s,
            messages: s.messages.map((m) => {
              if (m.id !== messageId) return m;
              const current = m.checkedSteps ?? {};
              return {
                ...m,
                checkedSteps: {
                  ...current,
                  [stepOrder]: !current[stepOrder],
                },
              };
            }),
          };
        })
      );
    },
    [activeSession]
  );

  const selectCitation = useCallback((selection: ActiveCitationSelection) => {
    setActiveMessageId(selection.messageId);
    setActiveCitation(selection);
  }, []);

  const replaceSessions = useCallback((nextSessions: QaSession[]) => {
    const valid =
      nextSessions.length > 0 ? nextSessions : [createNewSession('기본 업무 상담', '전체')];
    setSessions(valid);
    setActiveSessionId(valid[0].id);
    const lastAssistant = [...valid[0].messages]
      .reverse()
      .find((m) => m.role === 'assistant');
    setActiveMessageId(lastAssistant?.id ?? null);
    setActiveCitation(null);
  }, []);

  const activeMessage =
    messages.find((m) => m.id === activeMessageId && m.role === 'assistant') ??
    [...messages].reverse().find((m) => m.role === 'assistant') ??
    null;

  return {
    sessions,
    filteredSessions,
    activeSession,
    activeSessionId: activeSession?.id ?? '',
    sessionSearchQuery,
    setSessionSearchQuery,
    createSession,
    selectSession,
    renameSession,
    updateSessionCategory,
    deleteSession,
    replaceSessions,
    clearSession: clearCurrentSession,
    messages,
    stats,
    currentMode,
    isRunning,
    pipelineState,
    activeMessage,
    activeCitation,
    setActiveMessageId,
    selectCitation,
    askQuestion,
    cancelActiveRequest,
    regenerateAnswer,
    editAndResendQuestion,
    deleteMessagePair,
    toggleChecklistStep,
  };
}
