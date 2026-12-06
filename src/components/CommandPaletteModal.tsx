import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  Command,
  FileDiff,
  FileText,
  GitCompare,
  KeyRound,
  MessageSquare,
  Package,
  Search,
  X,
} from 'lucide-react';
import type {
  QaSession,
  RegulationAuditReport,
  RegulationDocument,
} from '../types/rulesQa';
import { listAllLocalTextDocuments } from '../services/storageManager';

export interface CommandPaletteAction {
  id: string;
  group: '빠른 실행' | '상담 세션' | '규정 원문 조항' | '감사 리포트';
  title: string;
  subtitle: string;
  onSelect: () => void;
}

interface CommandPaletteModalProps {
  open: boolean;
  sessions: QaSession[];
  documents: RegulationDocument[];
  auditReports: RegulationAuditReport[];
  onClose: () => void;
  onSelectSession: (sessionId: string) => void;
  onAskFromArticle: (question: string) => void;
  onOpenAudit: () => void;
  onOpenDiff: () => void;
  onOpenAdminDoc: () => void;
  onOpenAnalytics: () => void;
  onOpenOnboarding: () => void;
  onOpenApiKey: () => void;
}

export function CommandPaletteModal({
  open,
  sessions,
  documents,
  auditReports,
  onClose,
  onSelectSession,
  onAskFromArticle,
  onOpenAudit,
  onOpenDiff,
  onOpenAdminDoc,
  onOpenAnalytics,
  onOpenOnboarding,
  onOpenApiKey,
}: CommandPaletteModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [cachedDocs, setCachedDocs] = useState<Array<{ docId: string; text: string }>>([]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setQuery('');
      setActiveIndex(0);
      if (!dialog.open) dialog.showModal();
      void listAllLocalTextDocuments().then(setCachedDocs);
      setTimeout(() => inputRef.current?.focus(), 20);
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const docNameMap = useMemo(
    () => new Map(documents.map((d) => [d.id, d.displayName])),
    [documents]
  );

  const items = useMemo<CommandPaletteAction[]>(() => {
    const q = query.trim().toLowerCase();
    const results: CommandPaletteAction[] = [];

    const quickActions: CommandPaletteAction[] = [
      {
        id: 'act-audit',
        group: '빠른 실행',
        title: '우리 학교 규정집 일괄 감사 대시보드 열기',
        subtitle: '선택된 규정집과 교육청 공지의 상충 조항 자동 스캔',
        onSelect: () => {
          onClose();
          onOpenAudit();
        },
      },
      {
        id: 'act-diff',
        group: '빠른 실행',
        title: '학년도별 규정집 비교 (2025 vs 2026 Diff)',
        subtitle: '구버전과 신버전 규정집 간 신설·개정·삭제 조항 요약',
        onSelect: () => {
          onClose();
          onOpenDiff();
        },
      },
      {
        id: 'act-admindoc',
        group: '빠른 실행',
        title: '행정 문서 스튜디오 (.hwpx 안건지·회의록·가정통신문)',
        subtitle: '위원회 심의 안건지, 학부모 가정통신문, 교직원 안내문 생성',
        onSelect: () => {
          onClose();
          onOpenAdminDoc();
        },
      },
      {
        id: 'act-analytics',
        group: '빠른 실행',
        title: '우리 학교 빈출 질문 TOP FAQ 대시보드',
        subtitle: '익명 질의 통계 확인 및 TOP FAQ 인수인계집 .hwpx 발행',
        onSelect: () => {
          onClose();
          onOpenAnalytics();
        },
      },
      {
        id: 'act-onboarding',
        group: '빠른 실행',
        title: '전국 17개 시도교육청 온보딩 팩 · 백업/복원',
        subtitle: '교육청 표준 공지 세팅, 질문 프리셋 편집, 전체 JSON 백업',
        onSelect: () => {
          onClose();
          onOpenOnboarding();
        },
      },
      {
        id: 'act-apikey',
        group: '빠른 실행',
        title: 'API 키 및 학교 공동 운영 모드 설정',
        subtitle: '개인 BYOK 키 또는 학교 프록시 초대 코드 연결',
        onSelect: () => {
          onClose();
          onOpenApiKey();
        },
      },
    ];

    for (const act of quickActions) {
      if (!q || act.title.toLowerCase().includes(q) || act.subtitle.toLowerCase().includes(q)) {
        results.push(act);
      }
    }

    // Sessions
    for (const session of sessions) {
      const matched =
        !q ||
        session.title.toLowerCase().includes(q) ||
        session.messages.some((m) => m.question.toLowerCase().includes(q));
      if (matched) {
        results.push({
          id: `sess-${session.id}`,
          group: '상담 세션',
          title: session.title,
          subtitle: `${session.category} · 대화 ${session.messages.length}건`,
          onSelect: () => {
            onSelectSession(session.id);
            onClose();
          },
        });
      }
    }

    // Local cached regulation articles (제○조)
    let articleHits = 0;
    for (const cached of cachedDocs) {
      if (articleHits >= 8) break;
      const docName = docNameMap.get(cached.docId) ?? '규정집';
      const lines = cached.text.split('\n');
      for (const line of lines) {
        if (articleHits >= 8) break;
        const trimmed = line.trim();
        if (!trimmed) continue;
        const isArticleHeader = /^제\s*\d+\s*조/.test(trimmed);
        if (q ? trimmed.toLowerCase().includes(q) : isArticleHeader) {
          articleHits += 1;
          results.push({
            id: `art-${cached.docId}-${articleHits}`,
            group: '규정 원문 조항',
            title: trimmed.slice(0, 72),
            subtitle: `${docName} — 클릭하면 이 조항을 바로 질의`,
            onSelect: () => {
              onClose();
              onAskFromArticle(`${docName}의 "${trimmed.slice(0, 40)}" 기준과 최신 교육청 공지 변경사항을 알려주세요.`);
            },
          });
        }
      }
    }

    // Audit findings
    const latestAudit = auditReports[0];
    if (latestAudit) {
      for (const finding of latestAudit.findings) {
        if (
          !q ||
          finding.articleRef.toLowerCase().includes(q) ||
          finding.gapSummary.toLowerCase().includes(q) ||
          finding.regulationDocName.toLowerCase().includes(q)
        ) {
          results.push({
            id: `aud-${finding.id}`,
            group: '감사 리포트',
            title: `[${finding.severity === 'CONFLICT_CRITICAL' ? '상충' : finding.severity === 'NOTICE_SUPERSEDES' ? '보완' : '일치'}] ${finding.regulationDocName} ${finding.articleRef}`,
            subtitle: finding.gapSummary.slice(0, 80),
            onSelect: () => {
              onClose();
              onOpenAudit();
            },
          });
        }
      }
    }

    return results.slice(0, 20);
  }, [
    query,
    sessions,
    cachedDocs,
    docNameMap,
    auditReports,
    onClose,
    onSelectSession,
    onAskFromArticle,
    onOpenAudit,
    onOpenDiff,
    onOpenAdminDoc,
    onOpenAnalytics,
    onOpenOnboarding,
    onOpenApiKey,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (items.length > 0 ? (prev + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (items.length > 0 ? (prev - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter' && items[activeIndex]) {
      e.preventDefault();
      items[activeIndex].onSelect();
    }
  };

  const renderIcon = (item: CommandPaletteAction) => {
    if (item.id === 'act-audit') return <ClipboardCheck className="h-4 w-4 text-indigo-600" />;
    if (item.id === 'act-diff') return <GitCompare className="h-4 w-4 text-blue-600" />;
    if (item.id === 'act-admindoc') return <FileText className="h-4 w-4 text-amber-600" />;
    if (item.id === 'act-analytics') return <BarChart3 className="h-4 w-4 text-emerald-600" />;
    if (item.id === 'act-onboarding') return <Package className="h-4 w-4 text-teal-600" />;
    if (item.id === 'act-apikey') return <KeyRound className="h-4 w-4 text-slate-600" />;
    if (item.group === '상담 세션') return <MessageSquare className="h-4 w-4 text-blue-600" />;
    if (item.group === '규정 원문 조항') return <BookOpen className="h-4 w-4 text-indigo-600" />;
    return <FileDiff className="h-4 w-4 text-rose-600" />;
  };

  return (
    <dialog
      ref={dialogRef}
      aria-label="통합 검색 커맨드 팔레트"
      data-testid="command-palette-modal"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
      className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl"
    >
      <div className="flex items-center gap-2.5 border-b border-slate-100 px-4 py-3">
        <Search className="h-4.5 w-4.5 shrink-0 text-slate-400" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          data-testid="command-palette-input"
          placeholder="조항(예: 제14조), 세션 제목, 기능(일괄 감사, 안건지, Diff) 검색..."
          className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
        />
        <span className="hidden items-center gap-0.5 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 sm:inline-flex">
          <Command className="h-2.5 w-2.5" />K
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="커맨드 팔레트 닫기"
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="workspace-scroll max-h-[60dvh] overflow-y-auto p-2">
        {items.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            일치하는 조항·세션·기능이 없습니다.
          </div>
        ) : (
          <ul className="space-y-1">
            {items.map((item, idx) => (
              <li key={item.id}>
                <button
                  type="button"
                  data-testid={`command-item-${item.id}`}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={item.onSelect}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                    idx === activeIndex
                      ? 'bg-blue-50 text-blue-950 ring-1 ring-blue-200'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white shadow-2xs ring-1 ring-slate-200/80">
                    {renderIcon(item)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-xs font-bold">{item.title}</span>
                      <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-500">
                        {item.group}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-500">
                      {item.subtitle}
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </dialog>
  );
}
