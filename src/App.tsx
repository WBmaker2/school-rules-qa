import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ActiveCitationSelection,
  AdminDocType,
  AppSettings,
  ChatMessage,
  FaqAnalyticsEvent,
  HwpxExportOptions,
  NoticeFallbackAttachment,
  NoticeSource,
  PresetQuestionItem,
  RegulationAuditReport,
  RegulationVersionDiffReport,
  RevisionDraft,
  SchoolOnboardingPack,
  UrlContextCheckResult,
  WorkspaceBackupPayload,
} from './types/rulesQa';
import { AdminDocStudioModal } from './components/AdminDocStudioModal';
import { ApiKeyModal } from './components/ApiKeyModal';
import { AuditDashboardModal } from './components/AuditDashboardModal';
import { ChatWorkspace } from './components/chat/ChatWorkspace';
import { CitationPanel } from './components/citations/CitationPanel';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import {
  FilePiiReviewModal,
  type FilePiiDecision,
  type FilePiiReviewRequest,
} from './components/FilePiiReviewModal';
import { HeaderBar } from './components/HeaderBar';
import { HwpConvertGuideModal } from './components/HwpConvertGuideModal';
import { OnboardingPackModal } from './components/OnboardingPackModal';
import { RegulationDiffModal } from './components/RegulationDiffModal';
import { RevisionDraftModal } from './components/RevisionDraftModal';
import { SchoolAnalyticsModal } from './components/SchoolAnalyticsModal';
import { NoticeSourcePanel } from './components/vault/NoticeSourcePanel';
import { RegulationVaultPanel } from './components/vault/RegulationVaultPanel';
import { useQaChat } from './hooks/useQaChat';
import { useRegulationVault } from './hooks/useRegulationVault';
import { generateAdminDocumentDraft } from './services/gemini/adminDocGeneratorService';
import { formatGeminiError } from './services/gemini/geminiClient';
import {
  canManageVaultDocuments,
  hasActiveAiCredential,
  setActiveProxyConfigFromSettings,
} from './services/gemini/proxyTransport';
import {
  buildRevisionDraftFromAuditFindings,
  executeRegulationAudit,
  type AuditProgressState,
} from './services/gemini/regulationAuditService';
import {
  convertDiffReportToRevisionDraft,
  executeRegulationVersionDiff,
  runDemoRegulationVersionDiff,
} from './services/gemini/regulationDiffService';
import { generateRevisionDraft } from './services/gemini/revisionDraftService';
import { recheckNoticeUrlsBatch } from './services/gemini/urlContextService';
import {
  buildMarkdownReport,
  buildRevisionComparisonHwpx,
  buildSessionFaqHwpx,
  buildSingleQaHwpx,
  triggerBlobDownload,
} from './services/hwpx/hwpxExportBuilder';
import { getModeKoreanLabel, getVerdictKoreanLabel } from './services/hwpx/templates/qaSectionXml';
import { convertPackNoticesToSources } from './services/onboardingPack';
import type { BeforeInstallPromptEvent } from './services/pwaManager';
import {
  buildWorkspaceBackup,
  loadAuditReports,
  loadBriefingChecked,
  loadFaqAnalyticsEvents,
  loadNotices,
  loadSettings,
  saveAuditReports,
  saveBriefingChecked,
  saveFaqAnalyticsEvents,
  saveNotices,
  saveSettings,
} from './services/storageManager';

export function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [notices, setNotices] = useState<NoticeSource[]>(() => loadNotices());
  const [apiModalOpen, setApiModalOpen] = useState(false);
  const [onboardingModalOpen, setOnboardingModalOpen] = useState(false);
  const [vaultDrawerOpen, setVaultDrawerOpen] = useState(false);
  const [citationDrawerOpen, setCitationDrawerOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Batch Regulation Audit Dashboard state
  const [auditModalOpen, setAuditModalOpen] = useState(false);
  const [auditReports, setAuditReports] = useState<RegulationAuditReport[]>([]);
  const [activeAuditReportId, setActiveAuditReportId] = useState<string | null>(null);
  const [auditReportsLoaded, setAuditReportsLoaded] = useState(false);
  const [auditRunning, setAuditRunning] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditProgress, setAuditProgress] = useState<AuditProgressState>({
    stage: 'idle',
    message: '',
  });

  // Revision Comparison Draft modal state
  const [revisionModalOpen, setRevisionModalOpen] = useState(false);
  const [revisionLoading, setRevisionLoading] = useState(false);
  const [revisionError, setRevisionError] = useState<string | null>(null);
  const [revisionDraft, setRevisionDraft] = useState<RevisionDraft | null>(null);

  // Phase 5~7 Modals & States
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [legacyHwpFileName, setLegacyHwpFileName] = useState<string | null>(null);
  const [piiReviewRequest, setPiiReviewRequest] = useState<FilePiiReviewRequest | null>(null);
  const piiReviewResolverRef = useRef<((decision: FilePiiDecision) => void) | null>(null);
  const [isRecheckingUrls, setIsRecheckingUrls] = useState(false);

  // Regulation Version Diff state
  const [diffModalOpen, setDiffModalOpen] = useState(false);
  const [diffRunning, setDiffRunning] = useState(false);
  const [diffError, setDiffError] = useState<string | null>(null);
  const [diffReport, setDiffReport] = useState<RegulationVersionDiffReport | null>(null);

  // Admin Document Studio state
  const [adminDocModalOpen, setAdminDocModalOpen] = useState(false);
  const [adminDocTargetMessage, setAdminDocTargetMessage] = useState<ChatMessage | null>(null);

  // Anonymous FAQ Analytics & Monthly Briefing state
  const [analyticsModalOpen, setAnalyticsModalOpen] = useState(false);
  const [faqEvents, setFaqEvents] = useState<FaqAnalyticsEvent[]>([]);
  const [faqEventsLoaded, setFaqEventsLoaded] = useState(false);
  const [briefingChecked, setBriefingChecked] = useState<Record<string, boolean>>(() =>
    loadBriefingChecked()
  );

  // PWA Online/Offline & Install Prompt state
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [installPromptEvent, setInstallPromptEvent] =
    useState<BeforeInstallPromptEvent | null>(null);

  // Flag to trigger cloud sync right after saving API key / School Proxy
  const [pendingCloudSync, setPendingCloudSync] = useState(false);

  // Keep global proxy transport synchronized with settings
  useEffect(() => {
    setActiveProxyConfigFromSettings(settings);
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveNotices(notices);
  }, [notices]);

  useEffect(() => {
    saveBriefingChecked(briefingChecked);
  }, [briefingChecked]);

  useEffect(() => {
    let active = true;
    loadFaqAnalyticsEvents().then((loaded) => {
      if (!active) return;
      setFaqEvents(loaded);
      setFaqEventsLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!faqEventsLoaded) return;
    void saveFaqAnalyticsEvents(faqEvents);
  }, [faqEvents, faqEventsLoaded]);

  // Global Cmd/Ctrl+K shortcut for Command Palette + Online/Offline & PWA Install listeners
  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
      }
    };
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('keydown', onGlobalKeyDown);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    return () => {
      window.removeEventListener('keydown', onGlobalKeyDown);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    };
  }, []);

  useEffect(() => {
    let active = true;
    loadAuditReports().then((loaded) => {
      if (!active) return;
      setAuditReports(loaded);
      setActiveAuditReportId(loaded[0]?.id ?? null);
      setAuditReportsLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!auditReportsLoaded) return;
    void saveAuditReports(auditReports);
  }, [auditReports, auditReportsLoaded]);

  // Close mobile drawers on Escape
  useEffect(() => {
    if (!vaultDrawerOpen && !citationDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setVaultDrawerOpen(false);
        setCitationDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [vaultDrawerOpen, citationDrawerOpen]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3400);
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const hwpxExportOptions: HwpxExportOptions = {
    approvalMode: settings.hwpxApprovalMode,
    includePageNumbers: settings.hwpxIncludePageNumbers,
  };

  const handleUpdateHwpxOptions = useCallback(
    (patch: Partial<HwpxExportOptions>) => {
      updateSettings({
        ...(patch.approvalMode !== undefined ? { hwpxApprovalMode: patch.approvalMode } : {}),
        ...(patch.includePageNumbers !== undefined
          ? { hwpxIncludePageNumbers: patch.includePageNumbers }
          : {}),
      });
    },
    [updateSettings]
  );

  const handleRequestPiiReview = useCallback(
    (request: FilePiiReviewRequest): Promise<FilePiiDecision> => {
      return new Promise((resolve) => {
        piiReviewResolverRef.current = resolve;
        setPiiReviewRequest(request);
      });
    },
    []
  );

  const handleResolvePiiReview = useCallback((decision: FilePiiDecision) => {
    setPiiReviewRequest(null);
    const resolver = piiReviewResolverRef.current;
    piiReviewResolverRef.current = null;
    resolver?.(decision);
  }, []);

  const vault = useRegulationVault({
    settings,
    onStoreNameChange: (storeName) => updateSettings({ fileSearchStoreName: storeName }),
    onLegacyHwpDetected: (fileName) => setLegacyHwpFileName(fileName),
    onRequestPiiReview: handleRequestPiiReview,
  });

  useEffect(() => {
    if (!pendingCloudSync || !hasActiveAiCredential(settings)) return;
    setPendingCloudSync(false);
    void vault.syncFromCloudStore().then((res) => {
      if (res.syncedCount > 0) {
        showToast(`클라우드 Store에서 규정집 ${res.syncedCount}건을 동기화했습니다.`);
      }
    });
  }, [pendingCloudSync, settings, vault, showToast]);

  const handleApplyUrlResults = useCallback((results: UrlContextCheckResult[]) => {
    if (results.length === 0) return;
    const resultMap = new Map(results.map((r) => [r.url, r]));
    setNotices((prev) =>
      prev.map((notice) => {
        const matched = resultMap.get(notice.url);
        if (!matched) return notice;
        return {
          ...notice,
          status: matched.status,
          lastCheckedAt: new Date().toISOString(),
        };
      })
    );
  }, []);

  const handleRecordFaqEvent = useCallback((event: FaqAnalyticsEvent) => {
    setFaqEvents((prev) => [event, ...prev].slice(0, 500));
  }, []);

  const qa = useQaChat({
    settings,
    documents: vault.documents,
    notices,
    onApplyUrlResults: handleApplyUrlResults,
    onRecordFaqEvent: handleRecordFaqEvent,
  });

  const handleRecheckAllUrls = useCallback(async () => {
    const urls = notices.map((n) => n.url).filter((u) => /^https?:\/\//i.test(u));
    if (urls.length === 0) return;
    setIsRecheckingUrls(true);
    try {
      const res = await recheckNoticeUrlsBatch({
        apiKey: settings.apiKey,
        hasActiveCredential: hasActiveAiCredential(settings),
        noticeUrls: urls,
      });
      if (res.results.length > 0) {
        handleApplyUrlResults(res.results);
      }
      showToast(res.summaryNote);
    } catch (error) {
      showToast(`공지 재점검 오류: ${formatGeminiError(error)}`);
    } finally {
      setIsRecheckingUrls(false);
    }
  }, [notices, settings, handleApplyUrlResults, showToast]);

  const handleRunVersionDiff = useCallback(
    async (oldDocId: string | null, newDocId: string | null) => {
      setDiffRunning(true);
      setDiffError(null);
      try {
        const oldDoc = vault.documents.find((d) => d.id === oldDocId);
        const newDoc = vault.documents.find((d) => d.id === newDocId);

        const result =
          oldDoc && newDoc
            ? await executeRegulationVersionDiff({
                apiKey: settings.apiKey,
                hasActiveCredential: hasActiveAiCredential(settings),
                schoolName: settings.schoolName,
                fileSearchStoreName: settings.fileSearchStoreName,
                oldDoc,
                newDoc,
              })
            : await runDemoRegulationVersionDiff({
                schoolName: settings.schoolName,
              });
        setDiffReport(result);
        showToast(`학년도 규정 비교 완료 (변경 조항 ${result.items.length}건)`);
      } catch (error) {
        setDiffError(formatGeminiError(error));
      } finally {
        setDiffRunning(false);
      }
    },
    [vault.documents, settings, showToast]
  );

  const handleOpenDiffAsRevisionDraft = useCallback((report: RegulationVersionDiffReport) => {
    const converted = convertDiffReportToRevisionDraft(report);
    setDiffModalOpen(false);
    setRevisionError(null);
    setRevisionLoading(false);
    setRevisionDraft(converted);
    setRevisionModalOpen(true);
  }, []);

  const handleGenerateAdminDoc = useCallback(
    async (docType: AdminDocType) => {
      return generateAdminDocumentDraft({
        apiKey: settings.apiKey,
        hasActiveCredential: hasActiveAiCredential(settings),
        docType,
        context: {
          schoolName: settings.schoolName,
          activeMessage: adminDocTargetMessage ?? qa.activeMessage,
          latestAudit: auditReports[0] ?? null,
          revisionDraft,
        },
      });
    },
    [settings, adminDocTargetMessage, qa.activeMessage, auditReports, revisionDraft]
  );

  const handleInstallPwa = useCallback(async () => {
    if (!installPromptEvent) return;
    await installPromptEvent.prompt();
    setInstallPromptEvent(null);
  }, [installPromptEvent]);

  // Notice handlers
  const handleAddNotice = useCallback((url: string, label?: string) => {
    const newNotice: NoticeSource = {
      id: `notice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      url,
      label,
      status: 'idle',
      selected: true,
      addedAt: new Date().toISOString(),
    };
    setNotices((prev) => [newNotice, ...prev]);
  }, []);

  const handleToggleNotice = useCallback((noticeId: string) => {
    setNotices((prev) =>
      prev.map((n) => (n.id === noticeId ? { ...n, selected: !n.selected } : n))
    );
  }, []);

  const handleDeleteNotice = useCallback((noticeId: string) => {
    setNotices((prev) => prev.filter((n) => n.id !== noticeId));
  }, []);

  const handleAttachFallback = useCallback(
    (noticeId: string, attachment: NoticeFallbackAttachment) => {
      setNotices((prev) =>
        prev.map((n) =>
          n.id === noticeId
            ? {
                ...n,
                selected: true,
                fallbackAttachment: attachment,
              }
            : n
        )
      );
      showToast(`공지 폴백 자료("${attachment.title}")가 연결되었습니다.`);
    },
    [showToast]
  );

  const handleRemoveFallback = useCallback((noticeId: string) => {
    setNotices((prev) =>
      prev.map((n) => (n.id === noticeId ? { ...n, fallbackAttachment: undefined } : n))
    );
  }, []);

  const handleAddStandaloneFallback = useCallback(
    (attachment: NoticeFallbackAttachment) => {
      const newNotice: NoticeSource = {
        id: `notice-fb-${Date.now()}`,
        url: '',
        label: attachment.title,
        status: 'success',
        selected: true,
        addedAt: new Date().toISOString(),
        fallbackAttachment: attachment,
      };
      setNotices((prev) => [newNotice, ...prev]);
      showToast(`공지 첨부 자료("${attachment.title}")가 추가되었습니다.`);
    },
    [showToast]
  );

  const handleLoadSampleNotice = useCallback(() => {
    const sampleUrl = 'https://www.gbe.kr/main/na/ntt/selectNttList.do?mi=3626&bbsId=1887';
    setNotices((prev) => {
      if (prev.some((n) => n.url === sampleUrl)) return prev;
      return [
        {
          id: 'sample-notice-gbe-2026',
          url: sampleUrl,
          label: '경상북도교육청 2026학년도 학업성적관리 시행지침 공지 (샘플)',
          status: 'idle',
          selected: true,
          addedAt: new Date().toISOString(),
        },
        ...prev,
      ];
    });
  }, []);

  const handleSetupDemoWorkspace = useCallback(() => {
    vault.loadSampleDocuments();
    handleLoadSampleNotice();
    showToast('샘플 학교 규정집 2건과 경상북도교육청 공지 1건이 준비되었습니다.');
  }, [vault, handleLoadSampleNotice, showToast]);

  const handleApplyOnboardingPack = useCallback(
    (pack: SchoolOnboardingPack) => {
      const incomingNotices = convertPackNoticesToSources(pack);
      setNotices((prev) => {
        const existingUrls = new Set(prev.map((n) => n.url).filter(Boolean));
        const deduped = incomingNotices.filter((n) => !n.url || !existingUrls.has(n.url));
        return [...deduped, ...prev];
      });
      updateSettings({
        schoolName: pack.schoolName || settings.schoolName,
        customPresets:
          pack.presetQuestions.length > 0 ? pack.presetQuestions : settings.customPresets,
      });
      showToast(`"${pack.packName}"이 적용되었습니다.`);
    },
    [settings.schoolName, settings.customPresets, updateSettings, showToast]
  );

  // Footnote click: highlight in right panel & open drawer on narrow viewports
  const handleClickFootnote = useCallback(
    (selection: ActiveCitationSelection) => {
      qa.selectCitation(selection);
      if (window.innerWidth < 1280) {
        setVaultDrawerOpen(false);
        setCitationDrawerOpen(true);
      }
    },
    [qa]
  );

  const handleUpdatePresets = useCallback(
    (nextPresets: PresetQuestionItem[]) => {
      updateSettings({ customPresets: nextPresets });
    },
    [updateSettings]
  );

  const handleBuildWorkspaceBackup = useCallback((): WorkspaceBackupPayload => {
    return buildWorkspaceBackup({
      settings,
      notices,
      documents: vault.documents,
      sessions: qa.sessions,
      auditReports,
    });
  }, [settings, notices, vault.documents, qa.sessions, auditReports]);

  const handleRestoreWorkspaceBackup = useCallback(
    (payload: WorkspaceBackupPayload) => {
      // Preserve current local apiKey securely while restoring everything else
      updateSettings({
        ...payload.settings,
        customPresets:
          payload.settings.customPresets.length > 0
            ? payload.settings.customPresets
            : settings.customPresets,
      });
      setNotices(payload.notices);
      vault.replaceDocuments(payload.documentsMeta);
      qa.replaceSessions(payload.sessions);
      setAuditReports(payload.auditReports);
      setActiveAuditReportId(payload.auditReports[0]?.id ?? null);
      showToast('워크스페이스 백업을 성공적으로 복원했습니다.');
    },
    [updateSettings, settings.customPresets, vault, qa, showToast]
  );

  const activeAuditReport = useMemo(
    () =>
      auditReports.find((r) => r.id === activeAuditReportId) ?? auditReports[0] ?? null,
    [auditReports, activeAuditReportId]
  );

  const auditAlertCount = useMemo(() => {
    if (!activeAuditReport) return 0;
    return activeAuditReport.findings.filter(
      (f) => f.severity === 'CONFLICT_CRITICAL' || f.severity === 'NOTICE_SUPERSEDES'
    ).length;
  }, [activeAuditReport]);

  const handleRunRegulationAudit = useCallback(
    async (deepAuditMode: boolean) => {
      setAuditRunning(true);
      setAuditError(null);
      setAuditProgress({
        stage: 'extracting_notices',
        message: '일괄 규정 감사를 준비 중입니다...',
      });
      try {
        const report = await executeRegulationAudit({
          apiKey: settings.apiKey,
          schoolName: settings.schoolName,
          fileSearchStoreName: settings.fileSearchStoreName,
          allDocuments: vault.documents,
          selectedNotices: notices,
          deepAuditMode,
          enableWebSearchFallback: settings.enableWebSearchFallback,
          onProgress: setAuditProgress,
          onUrlResults: handleApplyUrlResults,
        });
        setAuditReports((prev) => [report, ...prev].slice(0, 20));
        setActiveAuditReportId(report.id);
        const criticalCount = report.findings.filter(
          (f) => f.severity === 'CONFLICT_CRITICAL' || f.severity === 'NOTICE_SUPERSEDES'
        ).length;
        showToast(
          `일괄 규정 감사 완료: 총 ${report.findings.length}건 검토 (개정·보완 권장 ${criticalCount}건)`
        );
      } catch (error) {
        const errMsg = formatGeminiError(error);
        setAuditError(errMsg);
        setAuditProgress({ stage: 'error', message: errMsg });
      } finally {
        setAuditRunning(false);
      }
    },
    [
      settings.apiKey,
      settings.schoolName,
      settings.fileSearchStoreName,
      settings.enableWebSearchFallback,
      vault.documents,
      notices,
      handleApplyUrlResults,
      showToast,
    ]
  );

  const handleCreateRevisionDraftFromAudit = useCallback(
    (report: RegulationAuditReport, selectedFindingIds: string[]) => {
      const mergedDraft = buildRevisionDraftFromAuditFindings(report, selectedFindingIds);
      setAuditModalOpen(false);
      setRevisionError(null);
      setRevisionLoading(false);
      setRevisionDraft(mergedDraft);
      setRevisionModalOpen(true);
    },
    []
  );

  // Revision draft handler
  const handleOpenRevisionDraft = useCallback(
    async (message: ChatMessage) => {
      setRevisionModalOpen(true);
      setRevisionLoading(true);
      setRevisionError(null);
      setRevisionDraft(null);
      try {
        const draft = await generateRevisionDraft({
          apiKey: settings.apiKey,
          schoolName: settings.schoolName,
          message,
        });
        setRevisionDraft(draft);
      } catch (error) {
        setRevisionError(formatGeminiError(error));
      } finally {
        setRevisionLoading(false);
      }
    },
    [settings.apiKey, settings.schoolName]
  );

  const handleDownloadRevisionHwpx = useCallback(
    async (draft: RevisionDraft) => {
      const exported = await buildRevisionComparisonHwpx(
        draft,
        settings.schoolName,
        hwpxExportOptions
      );
      triggerBlobDownload(exported.blob, exported.fileName);
      showToast(`신·구조문대비표(${exported.fileName})를 저장했습니다.`);
    },
    [settings.schoolName, hwpxExportOptions, showToast]
  );

  // Export handlers
  const handleExportSingleHwpx = useCallback(
    async (targetMessage?: ChatMessage) => {
      const msg = targetMessage ?? qa.activeMessage;
      if (!msg?.answer) {
        showToast('내보낼 Q&A 답변을 먼저 선택해 주세요.');
        return;
      }
      const exported = await buildSingleQaHwpx(msg, settings.schoolName, hwpxExportOptions);
      triggerBlobDownload(exported.blob, exported.fileName);
      showToast(`HWPX 근거 확인서(${exported.fileName})를 저장했습니다.`);
    },
    [qa.activeMessage, settings.schoolName, hwpxExportOptions, showToast]
  );

  const handleExportSessionHwpx = useCallback(async () => {
    const exported = await buildSessionFaqHwpx(
      qa.messages,
      settings.schoolName,
      hwpxExportOptions
    );
    triggerBlobDownload(exported.blob, exported.fileName);
    showToast(`세션 인수인계 FAQ집(${exported.fileName})을 저장했습니다.`);
  }, [qa.messages, settings.schoolName, hwpxExportOptions, showToast]);

  const handleCopyMarkdown = useCallback(async () => {
    const md = buildMarkdownReport(qa.messages, settings.schoolName);
    if (!md) return;
    await navigator.clipboard.writeText(md);
    showToast('마크다운 검토 보고서를 클립보드에 복사했습니다.');
  }, [qa.messages, settings.schoolName, showToast]);

  const handlePrintA4 = useCallback(() => {
    window.print();
  }, []);

  const citationCount =
    (qa.activeMessage?.answer?.schoolRuleRefs.length ?? 0) +
    (qa.activeMessage?.answer?.officeNoticeRefs.length ?? 0) +
    (qa.activeMessage?.answer?.nationalLawRefs?.length ?? 0);

  const vaultSourceCount =
    vault.documents.filter((d) => d.selected && d.status === 'ready').length +
    notices.filter((n) => n.selected).length;

  const printableAnswers = qa.messages.filter((m) => m.role === 'assistant' && m.answer);
  const activeCredential = hasActiveAiCredential(settings);
  const canManageVault = canManageVaultDocuments(settings);

  const renderLeftSidebarContent = (isDrawer: boolean) => (
    <>
      <RegulationVaultPanel
        documents={vault.documents}
        remoteStores={vault.remoteStores}
        activeStoreName={settings.fileSearchStoreName}
        hasApiKey={activeCredential}
        canManageVault={canManageVault}
        isSyncingCloud={vault.isSyncingCloud}
        cloudSyncMessage={vault.cloudSyncMessage}
        quotaStatus={vault.quotaStatus}
        uploadProgressText={vault.uploadProgressText}
        uploadError={vault.uploadError}
        quotaWarning={vault.quotaWarning}
        onClearFeedback={vault.clearUploadFeedback}
        onSyncCloudStore={async (override) => {
          await vault.syncFromCloudStore(override);
        }}
        onUploadFiles={vault.uploadFiles}
        onToggleSelect={vault.toggleDocumentSelection}
        onDeleteDocument={vault.deleteDocument}
        onLoadSamples={vault.loadSampleDocuments}
        onOpenAuditModal={() => {
          if (isDrawer) setVaultDrawerOpen(false);
          setAuditModalOpen(true);
        }}
        onOpenDiffModal={() => {
          if (isDrawer) setVaultDrawerOpen(false);
          setDiffModalOpen(true);
        }}
        onCloseDrawer={isDrawer ? () => setVaultDrawerOpen(false) : undefined}
      />
      <NoticeSourcePanel
        notices={notices}
        isRecheckingUrls={isRecheckingUrls}
        onAddNotice={handleAddNotice}
        onToggleNotice={handleToggleNotice}
        onDeleteNotice={handleDeleteNotice}
        onAttachFallback={handleAttachFallback}
        onRemoveFallback={handleRemoveFallback}
        onAddStandaloneFallback={handleAddStandaloneFallback}
        onLoadSampleNotice={handleLoadSampleNotice}
        onRecheckAllUrls={handleRecheckAllUrls}
        onLegacyHwpDetected={(fileName) => setLegacyHwpFileName(fileName)}
        onRequestPiiReview={handleRequestPiiReview}
      />
    </>
  );

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#F4F6FA]">
      <HeaderBar
        settings={settings}
        stats={qa.stats}
        messages={qa.messages}
        activeMessage={qa.activeMessage}
        isOffline={isOffline}
        canInstallPwa={Boolean(installPromptEvent)}
        onInstallPwa={() => void handleInstallPwa()}
        onOpenApiKeyModal={() => setApiModalOpen(true)}
        onOpenOnboardingModal={() => setOnboardingModalOpen(true)}
        onOpenAuditModal={() => setAuditModalOpen(true)}
        onOpenDiffModal={() => setDiffModalOpen(true)}
        onOpenAdminDocModal={() => {
          setAdminDocTargetMessage(qa.activeMessage);
          setAdminDocModalOpen(true);
        }}
        onOpenAnalyticsModal={() => setAnalyticsModalOpen(true)}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        auditAlertCount={auditAlertCount}
        onUpdateHwpxOptions={handleUpdateHwpxOptions}
        onExportSingleHwpx={() => handleExportSingleHwpx()}
        onExportSessionHwpx={handleExportSessionHwpx}
        onCopyMarkdown={handleCopyMarkdown}
        onPrintA4={handlePrintA4}
        onResetSession={qa.clearSession}
        onToggleVaultDrawer={() => {
          setCitationDrawerOpen(false);
          setVaultDrawerOpen((v) => !v);
        }}
        vaultSourceCount={vaultSourceCount}
        onToggleCitationDrawer={() => {
          setVaultDrawerOpen(false);
          setCitationDrawerOpen((v) => !v);
        }}
        citationCount={citationCount}
      />

      {/* Main 3-Pane Workspace (28% / 44% / 28% on desktop; drawers on mobile/tablet) */}
      <div className="no-print flex min-h-0 flex-1 overflow-hidden">
        {/* Left Pane: Vault + Notice Sources (Desktop lg+) */}
        <aside className="hidden w-[28%] max-w-[380px] shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
          {renderLeftSidebarContent(false)}
        </aside>

        {/* Center Pane: Q&A Chat Workspace (44%) */}
        <div className="flex min-w-0 flex-1 flex-col">
          <ChatWorkspace
            sessions={qa.filteredSessions}
            activeSessionId={qa.activeSessionId}
            sessionSearchQuery={qa.sessionSearchQuery}
            onSessionSearchChange={qa.setSessionSearchQuery}
            onSelectSession={qa.selectSession}
            onCreateSession={qa.createSession}
            onDeleteSession={qa.deleteSession}
            messages={qa.messages}
            presetQuestions={settings.customPresets}
            activeMessageId={qa.activeMessage?.id ?? null}
            currentMode={qa.currentMode}
            hasApiKey={activeCredential}
            deepVerifyMode={settings.deepVerifyMode}
            enableNationalLawCheck={settings.enableNationalLawCheck}
            isRunning={qa.isRunning}
            pipelineState={qa.pipelineState}
            briefingCheckedMap={briefingChecked}
            onToggleBriefingTask={(taskId) =>
              setBriefingChecked((prev) => ({ ...prev, [taskId]: !prev[taskId] }))
            }
            onToggleDeepVerify={() =>
              updateSettings({ deepVerifyMode: !settings.deepVerifyMode })
            }
            onToggleNationalLawCheck={() =>
              updateSettings({ enableNationalLawCheck: !settings.enableNationalLawCheck })
            }
            onAskQuestion={(q) => qa.askQuestion(q)}
            onCancelRequest={qa.cancelActiveRequest}
            onRegenerateAnswer={qa.regenerateAnswer}
            onEditAndResendQuestion={qa.editAndResendQuestion}
            onDeleteTurn={qa.deleteMessagePair}
            onSelectMessage={qa.setActiveMessageId}
            onClickFootnote={handleClickFootnote}
            onToggleStep={qa.toggleChecklistStep}
            onExportSingleHwpx={(msg) => handleExportSingleHwpx(msg)}
            onOpenRevisionDraft={handleOpenRevisionDraft}
            onOpenAdminDocStudio={(msg) => {
              setAdminDocTargetMessage(msg);
              setAdminDocModalOpen(true);
            }}
            onOpenApiKeyModal={() => setApiModalOpen(true)}
            onSetupDemoWorkspace={handleSetupDemoWorkspace}
          />
        </div>

        {/* Right Pane: Citation & Source Verification (28%, visible on xl+) */}
        <div className="hidden w-[28%] max-w-[400px] shrink-0 xl:block">
          <CitationPanel
            message={qa.activeMessage}
            activeCitation={qa.activeCitation}
            documents={vault.documents}
            apiKey={settings.apiKey}
          />
        </div>
      </div>

      {/* Mobile / Tablet Left Slide Drawer for Regulation Vault + Notice Panel */}
      {vaultDrawerOpen && (
        <div
          data-testid="vault-slide-drawer"
          onClick={() => setVaultDrawerOpen(false)}
          className="no-print fixed inset-0 z-40 flex justify-start bg-slate-900/40 backdrop-blur-[2px] lg:hidden"
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-[88vw] max-w-sm flex-col bg-white shadow-2xl"
          >
            {renderLeftSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Tablet / Narrow Screen Slide Drawer for Citation Panel */}
      {citationDrawerOpen && (
        <div
          data-testid="citation-slide-drawer"
          onClick={() => setCitationDrawerOpen(false)}
          className="no-print fixed inset-0 z-40 flex justify-end bg-slate-900/40 backdrop-blur-[2px] xl:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="h-full w-[90vw] max-w-md shadow-2xl"
          >
            <CitationPanel
              message={qa.activeMessage}
              activeCitation={qa.activeCitation}
              documents={vault.documents}
              apiKey={settings.apiKey}
              onCloseDrawer={() => setCitationDrawerOpen(false)}
            />
          </div>
        </div>
      )}

      {/* A4 Official Print Sheet */}
      <div className="print-only hidden p-4">
        <h1 className="text-center text-xl font-bold text-slate-900">
          {settings.schoolName} 학교 규정 · 교육청 공지 업무 근거 확인서
        </h1>
        <p className="mt-1 text-center text-xs text-slate-500">
          출력일시: {new Date().toLocaleString('ko-KR')} · 수록 질의 {printableAnswers.length}건
        </p>

        {printableAnswers.map((msg, idx) => {
          const ans = msg.answer!;
          return (
            <section
              key={msg.id}
              className={`mt-6 border-t-2 border-slate-800 pt-4 ${idx > 0 ? 'print-page-break' : ''}`}
            >
              <h2 className="text-base font-bold text-slate-900">
                {idx + 1}. {msg.question}
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                검증 모드: {getModeKoreanLabel(msg.mode)} | 판정:{' '}
                <strong>{getVerdictKoreanLabel(ans.verdict)}</strong>
              </p>
              <div className="mt-3 rounded border border-slate-300 p-3 text-xs leading-6">
                {ans.summaryAnswer}
              </div>

              {ans.conflictDetail && (
                <div className="mt-2 rounded border border-rose-400 bg-rose-50 p-2.5 text-xs text-rose-900">
                  <strong>상충 주의:</strong> {ans.conflictDetail}
                </div>
              )}

              {ans.schoolRuleRefs.length > 0 && (
                <div className="mt-3">
                  <h3 className="text-xs font-bold text-slate-800">■ 우리 학교 규정 근거</h3>
                  <table className="mt-1 w-full border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="border border-slate-300 px-2 py-1 text-left">문서명</th>
                        <th className="border border-slate-300 px-2 py-1 text-left">조항</th>
                        <th className="border border-slate-300 px-2 py-1 text-left">원문 발췌 및 해석</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ans.schoolRuleRefs.map((r, i) => (
                        <tr key={i}>
                          <td className="border border-slate-300 px-2 py-1">{r.docName}</td>
                          <td className="border border-slate-300 px-2 py-1 font-semibold">
                            {r.articleRef}
                          </td>
                          <td className="border border-slate-300 px-2 py-1">
                            “{r.exactQuote}” ({r.interpretation})
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {ans.officeNoticeRefs.length > 0 && (
                <div className="mt-3">
                  <h3 className="text-xs font-bold text-slate-800">■ 교육청 최신 공지 근거</h3>
                  <table className="mt-1 w-full border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="border border-slate-300 px-2 py-1 text-left">공지명</th>
                        <th className="border border-slate-300 px-2 py-1 text-left">시행일</th>
                        <th className="border border-slate-300 px-2 py-1 text-left">핵심 지침</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ans.officeNoticeRefs.map((n, i) => (
                        <tr key={i}>
                          <td className="border border-slate-300 px-2 py-1">{n.noticeTitle}</td>
                          <td className="border border-slate-300 px-2 py-1">
                            {n.effectiveDate || '-'}
                          </td>
                          <td className="border border-slate-300 px-2 py-1">
                            {n.keyChange} — “{n.exactQuote}”
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {ans.actionChecklist.length > 0 && (
                <div className="mt-3">
                  <h3 className="text-xs font-bold text-slate-800">■ 실무 처리 체크리스트</h3>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-[11px]">
                    {ans.actionChecklist.map((c) => (
                      <li key={c.stepOrder}>
                        <strong>{c.stepOrder}단계:</strong> {c.task}
                        {c.requiredForm ? ` [서식: ${c.requiredForm}]` : ''}
                        {c.warningNote ? ` (유의: ${c.warningNote})` : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Modals */}
      <ApiKeyModal
        open={apiModalOpen}
        settings={settings}
        onClose={() => setApiModalOpen(false)}
        onSave={(patch, shouldSync) => {
          updateSettings(patch);
          showToast('설정이 브라우저에 저장되었습니다.');
          if (shouldSync) {
            setPendingCloudSync(true);
          }
        }}
      />

      <OnboardingPackModal
        open={onboardingModalOpen}
        schoolName={settings.schoolName}
        notices={notices}
        presetQuestions={settings.customPresets}
        onClose={() => setOnboardingModalOpen(false)}
        onApplyPack={handleApplyOnboardingPack}
        onUpdatePresets={handleUpdatePresets}
        onBuildWorkspaceBackup={handleBuildWorkspaceBackup}
        onRestoreWorkspaceBackup={handleRestoreWorkspaceBackup}
      />

      <AuditDashboardModal
        open={auditModalOpen}
        schoolName={settings.schoolName}
        hasApiKey={Boolean(settings.apiKey.trim())}
        documents={vault.documents}
        notices={notices}
        reports={auditReports}
        activeReport={activeAuditReport}
        running={auditRunning}
        progress={auditProgress}
        error={auditError}
        onSelectReport={setActiveAuditReportId}
        onRunAudit={handleRunRegulationAudit}
        onCreateRevisionDraft={handleCreateRevisionDraftFromAudit}
        onClose={() => setAuditModalOpen(false)}
      />

      <RevisionDraftModal
        open={revisionModalOpen}
        loading={revisionLoading}
        error={revisionError}
        draft={revisionDraft}
        schoolName={settings.schoolName}
        exportOptions={hwpxExportOptions}
        onUpdateExportOptions={handleUpdateHwpxOptions}
        onDownloadHwpx={handleDownloadRevisionHwpx}
        onCopyEdufineDraft={() =>
          showToast('K-에듀파인 내부결재 기안문 요약을 클립보드에 복사했습니다.')
        }
        onClose={() => setRevisionModalOpen(false)}
      />

      <RegulationDiffModal
        open={diffModalOpen}
        schoolName={settings.schoolName}
        hasActiveCredential={activeCredential}
        documents={vault.documents}
        report={diffReport}
        running={diffRunning}
        error={diffError}
        onRunDiff={handleRunVersionDiff}
        onOpenAsRevisionDraft={handleOpenDiffAsRevisionDraft}
        onClose={() => setDiffModalOpen(false)}
      />

      <AdminDocStudioModal
        open={adminDocModalOpen}
        schoolName={settings.schoolName}
        exportOptions={hwpxExportOptions}
        onGenerateDraft={handleGenerateAdminDoc}
        onExportSuccess={(fileName) => showToast(`행정 공문(${fileName})을 저장했습니다.`)}
        onClose={() => setAdminDocModalOpen(false)}
      />

      <SchoolAnalyticsModal
        open={analyticsModalOpen}
        schoolName={settings.schoolName}
        localEvents={faqEvents}
        onClearLocalEvents={() => {
          setFaqEvents([]);
          showToast('로컬 익명 질문 통계를 초기화했습니다.');
        }}
        onAskTopQuestion={(q) => void qa.askQuestion(q)}
        onExportSessionFaqHwpx={handleExportSessionHwpx}
        hasExportableAnswers={printableAnswers.length > 0}
        onClose={() => setAnalyticsModalOpen(false)}
      />

      <CommandPaletteModal
        open={commandPaletteOpen}
        sessions={qa.sessions}
        documents={vault.documents}
        auditReports={auditReports}
        onClose={() => setCommandPaletteOpen(false)}
        onSelectSession={qa.selectSession}
        onAskFromArticle={(q) => void qa.askQuestion(q)}
        onOpenAudit={() => setAuditModalOpen(true)}
        onOpenDiff={() => setDiffModalOpen(true)}
        onOpenAdminDoc={() => {
          setAdminDocTargetMessage(qa.activeMessage);
          setAdminDocModalOpen(true);
        }}
        onOpenAnalytics={() => setAnalyticsModalOpen(true)}
        onOpenOnboarding={() => setOnboardingModalOpen(true)}
        onOpenApiKey={() => setApiModalOpen(true)}
      />

      <HwpConvertGuideModal
        open={Boolean(legacyHwpFileName)}
        fileName={legacyHwpFileName}
        onClose={() => setLegacyHwpFileName(null)}
      />

      <FilePiiReviewModal
        request={piiReviewRequest}
        onDecide={handleResolvePiiReview}
      />

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default App;
