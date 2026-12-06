import { useCallback, useEffect, useState } from 'react';
import type {
  ActiveCitationSelection,
  AppSettings,
  ChatMessage,
  NoticeSource,
  PipelineStepState,
  RegulationDocument,
  SessionTokenStats,
  UrlContextCheckResult,
} from '../types/rulesQa';
import { formatGeminiError } from '../services/gemini/geminiClient';
import {
  determineQaMode,
  executeQaPipeline,
  runDemoQaPipeline,
} from '../services/gemini/qaOrchestrator';
import {
  DEFAULT_STATS,
  loadMessages,
  loadSessionStats,
  saveMessages,
  saveSessionStats,
} from '../services/storageManager';

export interface UseQaChatParams {
  settings: AppSettings;
  documents: RegulationDocument[];
  notices: NoticeSource[];
  onApplyUrlResults: (results: UrlContextCheckResult[]) => void;
}

export function useQaChat({
  settings,
  documents,
  notices,
  onApplyUrlResults,
}: UseQaChatParams) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messagesLoaded, setMessagesLoaded] = useState(false);
  const [stats, setStats] = useState<SessionTokenStats>(() => loadSessionStats());
  const [isRunning, setIsRunning] = useState(false);
  const [pipelineState, setPipelineState] = useState<PipelineStepState>({
    stage: 'idle',
    mode: 'school_only',
    message: '',
  });
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
  const [activeCitation, setActiveCitation] = useState<ActiveCitationSelection | null>(null);

  useEffect(() => {
    let active = true;
    loadMessages().then((loaded) => {
      if (!active) return;
      setMessages(loaded);
      const lastAssistant = [...loaded].reverse().find((m) => m.role === 'assistant');
      if (lastAssistant) {
        setActiveMessageId(lastAssistant.id);
      }
      setMessagesLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!messagesLoaded) return;
    void saveMessages(messages);
  }, [messages, messagesLoaded]);

  useEffect(() => {
    saveSessionStats(stats);
  }, [stats]);

  const currentMode = determineQaMode(documents, notices);

  const askQuestion = useCallback(
    async (questionText: string, forceDemo = false) => {
      const trimmed = questionText.trim();
      if (!trimmed || isRunning) return;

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

      setMessages((prev) => [...prev, userMessage]);
      setIsRunning(true);
      setActiveCitation(null);

      const useDemo = forceDemo || !settings.apiKey.trim();

      try {
        const selectedNotices = notices.filter((n) => n.selected);
        const result = useDemo
          ? await runDemoQaPipeline({
              question: trimmed,
              mode,
              deepVerifyMode: settings.deepVerifyMode,
              hasFallbackAttachment: selectedNotices.some((n) => Boolean(n.fallbackAttachment)),
              noticeUrls: selectedNotices.map((n) => n.url).filter(Boolean),
              onProgress: setPipelineState,
            })
          : await executeQaPipeline({
              apiKey: settings.apiKey,
              schoolName: settings.schoolName,
              fileSearchStoreName: settings.fileSearchStoreName,
              selectedDocuments: documents,
              selectedNotices: notices,
              question: trimmed,
              previousInteractionId: stats.lastInteractionId,
              deepVerifyMode: settings.deepVerifyMode,
              enableWebSearchFallback: settings.enableWebSearchFallback,
              onProgress: setPipelineState,
            });

        if (result.urlContextResults.length > 0) {
          onApplyUrlResults(result.urlContextResults);
        }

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
        };

        setMessages((prev) => [...prev, assistantMessage]);
        setActiveMessageId(assistantId);

        setStats((prev) => ({
          totalInputTokens: prev.totalInputTokens + result.usage.inputTokens,
          totalOutputTokens: prev.totalOutputTokens + result.usage.outputTokens,
          totalCachedTokens: prev.totalCachedTokens + result.usage.cachedTokens,
          totalThoughtTokens: prev.totalThoughtTokens + result.usage.thoughtTokens,
          turns: prev.turns + 1,
          implicitCacheActive: Boolean(result.interactionId) || prev.implicitCacheActive,
          lastInteractionId: useDemo
            ? prev.lastInteractionId
            : (result.interactionId ?? prev.lastInteractionId),
        }));
      } catch (error) {
        const errMessage = formatGeminiError(error);
        const errorMsgId = `msg-err-${Date.now()}`;
        setPipelineState({
          stage: 'error',
          mode,
          message: errMessage,
        });
        setMessages((prev) => [
          ...prev,
          {
            id: errorMsgId,
            role: 'assistant',
            createdAt: new Date().toISOString(),
            question: trimmed,
            mode,
            thinkingLevel: settings.deepVerifyMode ? 'high' : 'medium',
            errorMessage: errMessage,
          },
        ]);
        setActiveMessageId(errorMsgId);
      } finally {
        setIsRunning(false);
      }
    },
    [
      documents,
      notices,
      isRunning,
      settings.apiKey,
      settings.schoolName,
      settings.fileSearchStoreName,
      settings.deepVerifyMode,
      settings.enableWebSearchFallback,
      stats.lastInteractionId,
      onApplyUrlResults,
    ]
  );

  const toggleChecklistStep = useCallback((messageId: string, stepOrder: number) => {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId) return m;
        const current = m.checkedSteps ?? {};
        return {
          ...m,
          checkedSteps: {
            ...current,
            [stepOrder]: !current[stepOrder],
          },
        };
      })
    );
  }, []);

  const selectCitation = useCallback((selection: ActiveCitationSelection) => {
    setActiveMessageId(selection.messageId);
    setActiveCitation(selection);
  }, []);

  const clearSession = useCallback(() => {
    setMessages([]);
    setStats(DEFAULT_STATS);
    setActiveMessageId(null);
    setActiveCitation(null);
    setPipelineState({ stage: 'idle', mode: currentMode, message: '' });
  }, [currentMode]);

  const activeMessage =
    messages.find((m) => m.id === activeMessageId && m.role === 'assistant') ??
    [...messages].reverse().find((m) => m.role === 'assistant') ??
    null;

  return {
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
    toggleChecklistStep,
    clearSession,
  };
}
