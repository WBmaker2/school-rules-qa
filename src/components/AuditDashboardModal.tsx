import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Brain,
  CheckCircle2,
  ClipboardCheck,
  FileDiff,
  History,
  Loader2,
  Play,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import type {
  AuditFindingItem,
  AuditSeverity,
  NoticeSource,
  RegulationAuditReport,
  RegulationDocument,
} from '../types/rulesQa';
import type { AuditProgressState } from '../services/gemini/regulationAuditService';

interface AuditDashboardModalProps {
  open: boolean;
  schoolName: string;
  hasApiKey: boolean;
  documents: RegulationDocument[];
  notices: NoticeSource[];
  reports: RegulationAuditReport[];
  activeReport: RegulationAuditReport | null;
  running: boolean;
  progress: AuditProgressState;
  error: string | null;
  onSelectReport: (reportId: string) => void;
  onRunAudit: (deepAuditMode: boolean) => Promise<void>;
  onCreateRevisionDraft: (report: RegulationAuditReport, selectedIds: string[]) => void;
  onClose: () => void;
}

function getSeverityMeta(severity: AuditSeverity) {
  switch (severity) {
    case 'CONFLICT_CRITICAL':
      return {
        label: '상충 · 개정 필수',
        pill: 'bg-rose-600 text-white',
        border: 'border-rose-200 bg-rose-50/40',
        icon: AlertOctagon,
      };
    case 'NOTICE_SUPERSEDES':
      return {
        label: '공지 우선 · 보완 권장',
        pill: 'bg-amber-600 text-white',
        border: 'border-amber-200 bg-amber-50/40',
        icon: AlertTriangle,
      };
    default:
      return {
        label: '일치 · 현행 유지',
        pill: 'bg-emerald-600 text-white',
        border: 'border-emerald-200 bg-emerald-50/30',
        icon: CheckCircle2,
      };
  }
}

export function AuditDashboardModal({
  open,
  schoolName,
  hasApiKey,
  documents,
  notices,
  reports,
  activeReport,
  running,
  progress,
  error,
  onSelectReport,
  onRunAudit,
  onCreateRevisionDraft,
  onClose,
}: AuditDashboardModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [deepAuditMode, setDeepAuditMode] = useState(false);
  const [severityFilter, setSeverityFilter] = useState<AuditSeverity | 'ALL'>('ALL');
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Auto-select critical & notice_supersedes findings whenever activeReport changes
  useEffect(() => {
    if (!activeReport) {
      setSelectedIds({});
      return;
    }
    const defaults: Record<string, boolean> = {};
    for (const item of activeReport.findings) {
      defaults[item.id] =
        item.severity === 'CONFLICT_CRITICAL' || item.severity === 'NOTICE_SUPERSEDES';
    }
    setSelectedIds(defaults);
    setSeverityFilter('ALL');
  }, [activeReport?.id]);

  const activeDocsCount = documents.filter((d) => d.selected && d.status === 'ready').length;
  const activeNoticesCount = notices.filter(
    (n) => n.selected && (Boolean(n.url.trim()) || Boolean(n.fallbackAttachment))
  ).length;

  const counts = useMemo(() => {
    const findings = activeReport?.findings ?? [];
    return {
      critical: findings.filter((f) => f.severity === 'CONFLICT_CRITICAL').length,
      supersedes: findings.filter((f) => f.severity === 'NOTICE_SUPERSEDES').length,
      aligned: findings.filter((f) => f.severity === 'ALIGNED').length,
    };
  }, [activeReport]);

  const filteredFindings: AuditFindingItem[] = useMemo(() => {
    const findings = activeReport?.findings ?? [];
    if (severityFilter === 'ALL') return findings;
    return findings.filter((f) => f.severity === severityFilter);
  }, [activeReport, severityFilter]);

  const checkedFindingIds = useMemo(
    () =>
      (activeReport?.findings ?? [])
        .filter((f) => selectedIds[f.id])
        .map((f) => f.id),
    [activeReport, selectedIds]
  );

  const toggleFinding = (id: string) => {
    setSelectedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="audit-dashboard-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
      className="w-full max-w-5xl rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
            <ClipboardCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 id="audit-dashboard-title" className="text-base font-bold text-slate-900">
              우리 학교 규정집 일괄 감사 대시보드 (Audit)
            </h1>
            <p className="text-[11px] text-slate-500">
              {schoolName} 규정집과 교육청 최신 공지를 한 번에 대조해 개정이 필요한 조항을 자동 스캔합니다.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="일괄 감사 대시보드 닫기"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 font-semibold text-blue-800">
            대상 규정집 {activeDocsCount}건
          </span>
          <span className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 font-semibold text-teal-800">
            대조 공지 {activeNoticesCount}건
          </span>
          {!hasApiKey && (
            <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
              <Sparkles className="h-3 w-3" />
              체험 모드 지원
            </span>
          )}
          {reports.length > 1 && (
            <div className="inline-flex items-center gap-1.5">
              <History className="h-3.5 w-3.5 text-slate-400" />
              <select
                aria-label="이전 감사 이력 선택"
                value={activeReport?.id ?? ''}
                onChange={(e) => onSelectReport(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 outline-none"
              >
                {reports.map((r) => (
                  <option key={r.id} value={r.id}>
                    {new Date(r.createdAt).toLocaleString('ko-KR', {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    ({r.findings.length}건)
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={running}
            onClick={() => setDeepAuditMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
              deepAuditMode
                ? 'border-indigo-300 bg-indigo-50 text-indigo-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
            }`}
            title="기본값은 빠른 감사(medium)이며, 정밀 감사 시 thinking: high로 심층 대조합니다."
          >
            {deepAuditMode ? (
              <>
                <Brain className="h-3.5 w-3.5 text-indigo-600" />
                <span>정밀 감사 (high)</span>
              </>
            ) : (
              <>
                <Zap className="h-3.5 w-3.5 text-amber-500" />
                <span>표준 감사 (medium)</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={running}
            data-testid="run-regulation-audit-btn"
            onClick={() => void onRunAudit(deepAuditMode)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-blue-900 disabled:bg-slate-300"
          >
            {running ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            <span>{running ? '일괄 감사 진행 중...' : '일괄 규정 감사 시작'}</span>
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="workspace-scroll max-h-[64dvh] space-y-4 overflow-y-auto px-5 py-4">
        {/* Progress Indicator */}
        {running && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-xs text-indigo-950">
            <div className="flex items-center gap-2 font-bold">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
              <span>{progress.message || '일괄 감사를 실행 중입니다...'}</span>
            </div>
            {progress.thoughtSummary && (
              <p className="mt-2 rounded-lg border border-indigo-100 bg-white/80 p-2.5 text-[11px] leading-relaxed text-slate-700">
                {progress.thoughtSummary}
              </p>
            )}
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800">
            {error}
          </div>
        )}

        {!running && !activeReport && !error && (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-12 text-center">
            <ClipboardCheck className="mx-auto mb-2.5 h-8 w-8 text-indigo-300" />
            <p className="text-sm font-bold text-slate-800">
              질문을 일일이 입력하지 않아도 개정 필요 조항을 한 번에 찾습니다
            </p>
            <p className="mx-auto mt-1.5 max-w-lg text-xs leading-relaxed text-slate-500">
              우측 상단의 <strong>[일괄 규정 감사 시작]</strong>을 누르면 선택된 교육청 공지 지침을
              추출한 뒤 우리 학교 규정집과 대조하여 상충·누락 조항을 자동으로 정리합니다.
            </p>
          </div>
        )}

        {!running && activeReport && (
          <>
            {/* Summary Banner */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-900">감사 총평</div>
                <div className="text-[11px] text-slate-500">
                  실행일시: {new Date(activeReport.createdAt).toLocaleString('ko-KR')}
                  {activeReport.isDemo && ' · 체험 샘플'}
                </div>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                {activeReport.overallSummary}
              </p>
            </div>

            {/* KPI Filter Cards */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <button
                type="button"
                onClick={() => setSeverityFilter('ALL')}
                className={`rounded-xl border p-3 text-left transition ${
                  severityFilter === 'ALL'
                    ? 'border-blue-500 bg-blue-50/60 ring-2 ring-blue-100'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="text-[11px] font-semibold text-slate-500">전체 검토 조항</div>
                <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                  {activeReport.findings.length}건
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSeverityFilter('CONFLICT_CRITICAL')}
                className={`rounded-xl border p-3 text-left transition ${
                  severityFilter === 'CONFLICT_CRITICAL'
                    ? 'border-rose-500 bg-rose-50/70 ring-2 ring-rose-100'
                    : 'border-rose-200 bg-rose-50/30 hover:border-rose-300'
                }`}
              >
                <div className="text-[11px] font-semibold text-rose-700">상충 · 개정 필수</div>
                <div className="mt-1 text-xl font-bold text-rose-800 tabular-nums">
                  {counts.critical}건
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSeverityFilter('NOTICE_SUPERSEDES')}
                className={`rounded-xl border p-3 text-left transition ${
                  severityFilter === 'NOTICE_SUPERSEDES'
                    ? 'border-amber-500 bg-amber-50/70 ring-2 ring-amber-100'
                    : 'border-amber-200 bg-amber-50/30 hover:border-amber-300'
                }`}
              >
                <div className="text-[11px] font-semibold text-amber-800">공지 우선 · 보완 권장</div>
                <div className="mt-1 text-xl font-bold text-amber-900 tabular-nums">
                  {counts.supersedes}건
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSeverityFilter('ALIGNED')}
                className={`rounded-xl border p-3 text-left transition ${
                  severityFilter === 'ALIGNED'
                    ? 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-100'
                    : 'border-emerald-200 bg-emerald-50/30 hover:border-emerald-300'
                }`}
              >
                <div className="text-[11px] font-semibold text-emerald-700">일치 · 현행 유지</div>
                <div className="mt-1 text-xl font-bold text-emerald-800 tabular-nums">
                  {counts.aligned}건
                </div>
              </button>
            </div>

            {/* Findings List */}
            <div className="space-y-3">
              {filteredFindings.length === 0 ? (
                <p className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                  선택한 필터 조건에 해당하는 항목이 없습니다.
                </p>
              ) : (
                filteredFindings.map((item) => {
                  const meta = getSeverityMeta(item.severity);
                  const SeverityIcon = meta.icon;
                  const isChecked = Boolean(selectedIds[item.id]);

                  return (
                    <article
                      key={item.id}
                      data-testid={`audit-finding-card-${item.severity}`}
                      className={`rounded-xl border p-3.5 transition ${meta.border}`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <label className="flex cursor-pointer items-center gap-2">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleFinding(item.id)}
                            aria-label={`${item.articleRef} 개정안 포함 선택`}
                            className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-500"
                          />
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${meta.pill}`}
                          >
                            <SeverityIcon className="h-3 w-3" />
                            {meta.label}
                          </span>
                          <span className="text-xs font-bold text-slate-900">
                            {item.regulationDocName} · {item.articleRef}
                          </span>
                        </label>

                        {item.effectiveDate && (
                          <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200">
                            시행일: {item.effectiveDate}
                          </span>
                        )}
                      </div>

                      <p className="mt-2 text-xs font-medium leading-relaxed text-slate-800">
                        {item.gapSummary}
                      </p>

                      <div className="mt-2.5 grid grid-cols-1 gap-2.5 md:grid-cols-2">
                        <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-[11px]">
                          <div className="font-bold text-slate-500">현행 학교 규정</div>
                          <p className="mt-1 whitespace-pre-wrap leading-relaxed text-slate-700">
                            {item.currentClause || '<신 설>'}
                          </p>
                        </div>
                        <div className="rounded-lg border border-teal-200 bg-teal-50/40 p-2.5 text-[11px]">
                          <div className="font-bold text-teal-800">
                            교육청 최신 공지 ({item.noticeTitle})
                          </div>
                          <p className="mt-1 whitespace-pre-wrap leading-relaxed text-teal-950">
                            {item.noticeRequirement}
                          </p>
                        </div>
                      </div>

                      {item.severity !== 'ALIGNED' && item.suggestedClause && (
                        <div className="mt-2 rounded-lg border border-blue-200 bg-blue-50/40 p-2.5 text-[11px]">
                          <div className="font-bold text-blue-800">AI 제안 개정(안) 문구</div>
                          <p className="mt-1 whitespace-pre-wrap leading-relaxed text-slate-800">
                            {item.suggestedClause}
                          </p>
                        </div>
                      )}
                    </article>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/80 px-5 py-3.5">
        <div className="text-xs text-slate-600">
          {activeReport ? (
            <span>
              개정안 반영 선택: <strong className="text-blue-800">{checkedFindingIds.length}건</strong> /{' '}
              {activeReport.findings.length}건
            </span>
          ) : (
            <span>체크된 규정집과 공지를 한 번에 대조합니다.</span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            닫기
          </button>
          <button
            type="button"
            disabled={!activeReport || checkedFindingIds.length === 0 || running}
            data-testid="audit-open-revision-btn"
            onClick={() => {
              if (!activeReport) return;
              onCreateRevisionDraft(activeReport, checkedFindingIds);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-amber-700 disabled:bg-slate-300"
          >
            <FileDiff className="h-3.5 w-3.5" />
            <span>선택한 {checkedFindingIds.length}건으로 통합 신·구조문대비표 편집 →</span>
          </button>
        </div>
      </div>
    </dialog>
  );
}
