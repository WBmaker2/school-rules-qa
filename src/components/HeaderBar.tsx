import { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpenCheck,
  Building2,
  Check,
  ChevronDown,
  ClipboardCheck,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  GitCompare,
  KeyRound,
  Package,
  PanelLeft,
  PanelRight,
  Printer,
  RotateCcw,
  Search,
  Sparkles,
  WifiOff,
  Wrench,
} from 'lucide-react';
import type {
  AppSettings,
  ChatMessage,
  HwpxApprovalMode,
  HwpxExportOptions,
  SessionTokenStats,
} from '../types/rulesQa';
import { GEMINI_MODEL } from '../services/gemini/geminiClient';
import { hasActiveAiCredential, isSchoolProxyActive } from '../services/gemini/proxyTransport';

interface HeaderBarProps {
  settings: AppSettings;
  stats: SessionTokenStats;
  messages: ChatMessage[];
  activeMessage: ChatMessage | null;
  isOffline?: boolean;
  canInstallPwa?: boolean;
  onInstallPwa?: () => void;
  onOpenApiKeyModal: () => void;
  onOpenOnboardingModal: () => void;
  onOpenAuditModal: () => void;
  onOpenDiffModal: () => void;
  onOpenAdminDocModal: () => void;
  onOpenAnalyticsModal: () => void;
  onOpenCommandPalette: () => void;
  auditAlertCount: number;
  onUpdateHwpxOptions: (patch: Partial<HwpxExportOptions>) => void;
  onExportSingleHwpx: () => Promise<void>;
  onExportSessionHwpx: () => Promise<void>;
  onCopyMarkdown: () => Promise<void>;
  onPrintA4: () => void;
  onResetSession: () => void;
  onToggleVaultDrawer: () => void;
  vaultSourceCount: number;
  onToggleCitationDrawer: () => void;
  citationCount: number;
}

export function HeaderBar({
  settings,
  stats,
  messages,
  activeMessage,
  isOffline = false,
  canInstallPwa = false,
  onInstallPwa,
  onOpenApiKeyModal,
  onOpenOnboardingModal,
  onOpenAuditModal,
  onOpenDiffModal,
  onOpenAdminDocModal,
  onOpenAnalyticsModal,
  onOpenCommandPalette,
  auditAlertCount,
  onUpdateHwpxOptions,
  onExportSingleHwpx,
  onExportSessionHwpx,
  onCopyMarkdown,
  onPrintA4,
  onResetSession,
  onToggleVaultDrawer,
  vaultSourceCount,
  onToggleCitationDrawer,
  citationCount,
}: HeaderBarProps) {
  const [exportOpen, setExportOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const toolsRef = useRef<HTMLDivElement>(null);

  const hasCredential = hasActiveAiCredential(settings);
  const proxyActive = isSchoolProxyActive(settings);
  const qaAnswerCount = messages.filter((m) => m.role === 'assistant' && m.answer).length;
  const cacheHitRate =
    stats.totalInputTokens > 0
      ? Math.round((stats.totalCachedTokens / stats.totalInputTokens) * 100)
      : 0;

  useEffect(() => {
    if (!exportOpen && !toolsOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setExportOpen(false);
      }
      if (toolsRef.current && !toolsRef.current.contains(event.target as Node)) {
        setToolsOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setExportOpen(false);
        setToolsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [exportOpen, toolsOpen]);

  const handleAction = async (fn: () => Promise<void> | void, isCopy = false) => {
    setExportBusy(true);
    try {
      await fn();
      if (isCopy) {
        setCopiedMd(true);
        setTimeout(() => setCopiedMd(false), 2000);
      }
      setExportOpen(false);
    } finally {
      setExportBusy(false);
    }
  };

  return (
    <header className="no-print sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-2.5 backdrop-blur sm:gap-3 sm:px-4">
      {/* Left: Mobile Vault Trigger + Brand & Model/Cache Badges */}
      <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
        <button
          type="button"
          onClick={onToggleVaultDrawer}
          data-testid="toggle-vault-drawer-btn"
          aria-label="자료 서고 및 공지 패널 열기"
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 lg:hidden"
        >
          <PanelLeft className="h-4 w-4 text-blue-700" />
          <span className="rounded-full bg-blue-50 px-1.5 py-0.2 text-[10px] font-bold text-blue-800 tabular-nums">
            {vaultSourceCount}
          </span>
        </button>

        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1E3A8A] text-white shadow-xs">
            <BookOpenCheck className="h-4.5 w-4.5" />
          </div>
          <div className="hidden min-w-0 sm:block">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-bold tracking-tight text-slate-900">
                학교 규정·공지 Q&A 도우미
              </span>
              <span className="hidden rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 md:inline-block">
                {settings.schoolName || '우리 학교'}
              </span>
            </div>
          </div>
        </div>

        <div className="hidden items-center gap-1.5 xl:flex">
          <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-800">
            <Sparkles className="h-3 w-3" />
            {GEMINI_MODEL}
          </span>
          {isOffline ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
              <WifiOff className="h-3 w-3" />
              오프라인 열람 모드
            </span>
          ) : (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                stats.implicitCacheActive
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-slate-50 text-slate-600'
              }`}
              title="previous_interaction_id 기반 서버 측 Implicit Caching 상태"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  stats.implicitCacheActive ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
              {stats.implicitCacheActive ? 'Implicit Caching 활성' : 'Implicit Caching 대기'}
              {stats.totalInputTokens > 0 && (
                <span className="ml-0.5 border-l border-current/20 pl-1.5 tabular-nums">
                  토큰 {(stats.totalInputTokens + stats.totalOutputTokens).toLocaleString()}
                  {stats.totalCachedTokens > 0 && ` (캐시 ${cacheHitRate}%)`}
                </span>
              )}
            </span>
          )}
        </div>
      </div>

      {/* Right: Actions */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        {/* Command Palette Trigger (sm+) */}
        <button
          type="button"
          onClick={onOpenCommandPalette}
          data-testid="open-command-palette-btn"
          aria-label="통합 검색 팔레트 열기 (Cmd+K)"
          className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-white hover:text-slate-900 sm:inline-flex"
          title="조항·세션·기능 통합 검색 (Cmd+K / Ctrl+K)"
        >
          <Search className="h-3.5 w-3.5 text-slate-400" />
          <span className="hidden lg:inline">검색</span>
          <kbd className="rounded bg-white px-1 py-0.2 font-mono text-[10px] text-slate-400 ring-1 ring-slate-200">
            ⌘K
          </kbd>
        </button>

        {/* Admin Tools Dropdown (Diff / Admin Docs Studio / TOP FAQ / PWA Install) */}
        <div className="relative hidden sm:block" ref={toolsRef}>
          <button
            type="button"
            onClick={() => setToolsOpen((v) => !v)}
            data-testid="tools-menu-btn"
            aria-expanded={toolsOpen}
            aria-haspopup="menu"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <Wrench className="h-3.5 w-3.5 text-slate-600" />
            <span className="hidden lg:inline">업무 도구</span>
            <ChevronDown className="h-3 w-3 opacity-60" />
          </button>

          {toolsOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-1.5 w-64 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg ring-1 ring-black/5"
            >
              <button
                type="button"
                role="menuitem"
                data-testid="tools-diff-btn"
                onClick={() => {
                  setToolsOpen(false);
                  onOpenDiffModal();
                }}
                className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-blue-50"
              >
                <GitCompare className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                <div>
                  <div className="font-semibold text-slate-900">학년도 규정 비교 (Diff)</div>
                  <div className="text-[10px] text-slate-500">구버전 vs 신버전 조항 변화 요약</div>
                </div>
              </button>

              <button
                type="button"
                role="menuitem"
                data-testid="tools-admin-doc-btn"
                onClick={() => {
                  setToolsOpen(false);
                  onOpenAdminDocModal();
                }}
                className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-amber-50"
              >
                <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div>
                  <div className="font-semibold text-slate-900">행정 문서 스튜디오 (.hwpx)</div>
                  <div className="text-[10px] text-slate-500">위원회 안건지·회의록 / 가정통신문</div>
                </div>
              </button>

              <button
                type="button"
                role="menuitem"
                data-testid="tools-analytics-btn"
                onClick={() => {
                  setToolsOpen(false);
                  onOpenAnalyticsModal();
                }}
                className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-emerald-50"
              >
                <BarChart3 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <div>
                  <div className="font-semibold text-slate-900">신규 교사 TOP FAQ 통계</div>
                  <div className="text-[10px] text-slate-500">익명 빈출 질문 집계 · FAQ집 발행</div>
                </div>
              </button>

              {canInstallPwa && onInstallPwa && (
                <>
                  <div className="my-1 border-t border-slate-100" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setToolsOpen(false);
                      onInstallPwa();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-blue-800 hover:bg-blue-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>오프라인 데스크톱 앱 설치 (PWA)</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {qaAnswerCount > 0 && (
          <button
            type="button"
            onClick={onResetSession}
            className="hidden items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 xl:inline-flex"
            title="현재 세션 대화 초기화"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            초기화
          </button>
        )}

        {/* Audit Dashboard Button */}
        <button
          type="button"
          onClick={onOpenAuditModal}
          data-testid="open-audit-modal-btn"
          aria-label="규정 일괄 감사 열기"
          className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2 py-1.5 text-xs font-semibold text-indigo-900 transition hover:bg-indigo-100 sm:gap-1.5 sm:px-2.5"
          title="학교 규정집과 교육청 공지 전체 상충 조항 일괄 스캔"
        >
          <ClipboardCheck className="h-3.5 w-3.5 text-indigo-700" />
          <span className="hidden md:inline">일괄 감사</span>
          {auditAlertCount > 0 && (
            <span className="rounded-full bg-rose-600 px-1.5 py-0.2 text-[10px] font-bold text-white tabular-nums">
              {auditAlertCount}
            </span>
          )}
        </button>

        {/* Onboarding Pack Button */}
        <button
          type="button"
          onClick={onOpenOnboardingModal}
          data-testid="onboarding-pack-btn"
          aria-label="전국 시도교육청 온보딩 팩 및 백업 열기"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-900 sm:gap-1.5 sm:px-2.5"
          title="전국 17개 시도교육청 팩 적용, 프리셋 편집 및 전체 백업"
        >
          <Package className="h-3.5 w-3.5 text-teal-700" />
          <span className="hidden md:inline">온보딩 팩</span>
        </button>

        {/* API Key / School Proxy Button */}
        <button
          type="button"
          onClick={onOpenApiKeyModal}
          data-testid="api-key-btn"
          aria-label={proxyActive ? '학교 공동 모드 연결됨' : hasCredential ? 'API 키 연결됨' : 'API 키 설정'}
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold transition sm:gap-1.5 sm:px-3 ${
            proxyActive
              ? 'border-indigo-200 bg-indigo-50 text-indigo-900 hover:bg-indigo-100'
              : hasCredential
                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100/70'
                : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              proxyActive ? 'bg-indigo-500' : hasCredential ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
          />
          {proxyActive ? (
            <Building2 className="h-3.5 w-3.5" />
          ) : (
            <KeyRound className="h-3.5 w-3.5" />
          )}
          <span className="hidden sm:inline">
            {proxyActive
              ? `학교 공동 (${settings.userRole === 'admin' ? '관리자' : '교사'})`
              : hasCredential
                ? 'API 키 연결됨'
                : 'API 키 설정'}
          </span>
        </button>

        {/* Export Dropdown */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            disabled={qaAnswerCount === 0 || exportBusy}
            onClick={() => setExportOpen((v) => !v)}
            data-testid="export-menu-btn"
            aria-label="문서 내보내기 메뉴"
            aria-expanded={exportOpen}
            aria-haspopup="menu"
            className="inline-flex items-center gap-1 rounded-lg bg-[#1E3A8A] px-2 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-900 disabled:cursor-not-allowed disabled:bg-slate-300 sm:gap-1.5 sm:px-3"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">내보내기</span>
            <ChevronDown className="h-3.5 w-3.5 opacity-80" />
          </button>

          {exportOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-1.5 w-72 rounded-xl border border-slate-200 bg-white p-2 shadow-lg ring-1 ring-black/5"
            >
              {/* HWPX Formatting Options */}
              <div className="mb-2 rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-[11px]">
                <div className="font-bold text-slate-700">HWPX 공문 서식 옵션</div>
                <div className="mt-1.5 flex items-center gap-1">
                  {(['3col', '4col', 'none'] as HwpxApprovalMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onUpdateHwpxOptions({ approvalMode: mode })}
                      className={`flex-1 rounded-md border px-1.5 py-1 text-[10px] font-semibold transition ${
                        settings.hwpxApprovalMode === mode
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {mode === '3col'
                        ? '결재 3칸'
                        : mode === '4col'
                          ? '결재 4칸'
                          : '결재 없음'}
                    </button>
                  ))}
                </div>
                <label className="mt-2 flex cursor-pointer items-center gap-1.5 text-[10px] font-medium text-slate-600">
                  <input
                    type="checkbox"
                    checked={settings.hwpxIncludePageNumbers}
                    onChange={(e) =>
                      onUpdateHwpxOptions({ includePageNumbers: e.target.checked })
                    }
                    className="h-3 w-3 rounded border-slate-300 text-blue-700"
                  />
                  <span>하단 바닥글 쪽 번호 자동 표시</span>
                </label>
              </div>

              <button
                type="button"
                role="menuitem"
                data-testid="export-single-hwpx-btn"
                disabled={!activeMessage?.answer}
                onClick={() => handleAction(onExportSingleHwpx)}
                className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition hover:bg-blue-50 disabled:opacity-40"
              >
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                <div>
                  <div className="font-semibold text-slate-900">단일 Q&A 근거 확인서 (.hwpx)</div>
                  <div className="text-[11px] text-slate-500">
                    선택 답변의 규정·공지 대조표 공문 서식
                  </div>
                </div>
              </button>

              <button
                type="button"
                role="menuitem"
                data-testid="export-session-hwpx-btn"
                onClick={() => handleAction(onExportSessionHwpx)}
                className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition hover:bg-blue-50"
              >
                <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-indigo-700" />
                <div>
                  <div className="font-semibold text-slate-900">
                    세션 FAQ 인수인계집 (.hwpx)
                  </div>
                  <div className="text-[11px] text-slate-500">
                    현재 세션 {qaAnswerCount}건 목차 + 페이지 나누기 수록
                  </div>
                </div>
              </button>

              <div className="my-1 border-t border-slate-100" />

              <button
                type="button"
                role="menuitem"
                onClick={() => handleAction(onPrintA4)}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <Printer className="h-4 w-4 shrink-0 text-slate-500" />
                <span>A4 인쇄 / PDF 저장</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => handleAction(onCopyMarkdown, true)}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-50"
              >
                {copiedMd ? (
                  <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <Copy className="h-4 w-4 shrink-0 text-slate-500" />
                )}
                <span>{copiedMd ? '마크다운 복사 완료!' : '마크다운 보고서 복사'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Tablet/Mobile Citation Panel Drawer Trigger */}
        <button
          type="button"
          onClick={onToggleCitationDrawer}
          data-testid="toggle-citation-drawer-btn"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 xl:hidden"
          aria-label="출처 검증 패널 열기"
        >
          <PanelRight className="h-4 w-4" />
          <span className="tabular-nums">{citationCount}</span>
        </button>
      </div>
    </header>
  );
}
