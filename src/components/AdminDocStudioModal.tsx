import { useEffect, useRef, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Mail,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminDocType,
  CommitteePacketDraft,
  HwpxExportOptions,
  NoticeLetterDraft,
} from '../types/rulesQa';
import {
  buildCommitteePacketHwpx,
  buildNoticeLetterHwpx,
  triggerBlobDownload,
} from '../services/hwpx/hwpxExportBuilder';

interface AdminDocStudioModalProps {
  open: boolean;
  schoolName: string;
  exportOptions: HwpxExportOptions;
  onGenerateDraft: (docType: AdminDocType) => Promise<CommitteePacketDraft | NoticeLetterDraft>;
  onExportSuccess: (fileName: string) => void;
  onClose: () => void;
}

export function AdminDocStudioModal({
  open,
  schoolName,
  exportOptions,
  onGenerateDraft,
  onExportSuccess,
  onClose,
}: AdminDocStudioModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [selectedType, setSelectedType] = useState<AdminDocType>('committee_agenda');
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [committeeDraft, setCommitteeDraft] = useState<CommitteePacketDraft | null>(null);
  const [letterDraft, setLetterDraft] = useState<NoticeLetterDraft | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleGenerate = async (targetType: AdminDocType = selectedType) => {
    setSelectedType(targetType);
    setLoading(true);
    setError(null);
    try {
      const generated = await onGenerateDraft(targetType);
      if (generated.docType === 'committee_agenda') {
        setCommitteeDraft(generated);
      } else {
        setLetterDraft(generated);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '문서 초안 생성에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadHwpx = async () => {
    setDownloading(true);
    try {
      if (selectedType === 'committee_agenda' && committeeDraft) {
        const res = await buildCommitteePacketHwpx(committeeDraft, schoolName, exportOptions);
        triggerBlobDownload(res.blob, res.fileName);
        onExportSuccess(res.fileName);
      } else if (letterDraft) {
        const res = await buildNoticeLetterHwpx(letterDraft, schoolName, exportOptions);
        triggerBlobDownload(res.blob, res.fileName);
        onExportSuccess(res.fileName);
      }
    } finally {
      setDownloading(false);
    }
  };

  const activeReady =
    selectedType === 'committee_agenda'
      ? Boolean(committeeDraft)
      : Boolean(letterDraft && letterDraft.docType === selectedType);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="admin-doc-studio-title"
      data-testid="admin-doc-studio-modal"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
      className="w-full max-w-4xl rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div>
            <h1 id="admin-doc-studio-title" className="text-base font-bold text-slate-900">
              학교 행정 문서 스튜디오 (.hwpx 원스톱 생성)
            </h1>
            <p className="text-[11px] text-slate-500">
              검증된 규정·공지 근거를 위원회 심의 안건지·회의록, 학부모 가정통신문, 교직원 전달연수 안내문으로 즉시 변환합니다.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="행정 문서 스튜디오 닫기"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Doc Type Tabs + Generate CTA */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-5 py-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'committee_agenda' as const, label: '위원회 안건지·회의록', icon: FileText },
            { id: 'parent_letter' as const, label: '학부모 가정통신문', icon: Mail },
            { id: 'staff_notice' as const, label: '교직원 전달연수 안내', icon: Users },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = selectedType === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`admin-doc-type-${tab.id}`}
                onClick={() => setSelectedType(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={loading}
          data-testid="generate-admin-doc-btn"
          onClick={() => void handleGenerate(selectedType)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-blue-900 disabled:bg-slate-300"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
          <span>{loading ? '초안 작성 중...' : 'AI 공문 초안 생성'}</span>
        </button>
      </div>

      {/* Body */}
      <div className="workspace-scroll max-h-[60dvh] space-y-4 overflow-y-auto px-5 py-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800">
            {error}
          </div>
        )}

        {!loading && !activeReady && (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-12 text-center">
            <p className="text-sm font-bold text-slate-800">
              상단에서 문서 유형을 고르고 [AI 공문 초안 생성]을 눌러주세요
            </p>
            <p className="mt-1 text-xs text-slate-500">
              최근 Q&A 교차 검증 결과 및 일괄 감사 내용을 바탕으로 바로 결재·발송할 수 있는 `.hwpx` 초안을 작성합니다.
            </p>
          </div>
        )}

        {/* Committee Agenda + Minutes Inline Editor */}
        {!loading && selectedType === 'committee_agenda' && committeeDraft && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[10px] font-bold text-slate-500">의안 번호</label>
                <input
                  type="text"
                  value={committeeDraft.agendaNumber}
                  onChange={(e) =>
                    setCommitteeDraft({ ...committeeDraft, agendaNumber: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold text-slate-500">위원회명</label>
                <input
                  type="text"
                  value={committeeDraft.committeeName}
                  onChange={(e) =>
                    setCommitteeDraft({ ...committeeDraft, committeeName: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold text-slate-500">회의 일시</label>
                <input
                  type="text"
                  value={committeeDraft.meetingDate}
                  onChange={(e) =>
                    setCommitteeDraft({ ...committeeDraft, meetingDate: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-bold text-slate-500">안건 제목</label>
              <input
                type="text"
                data-testid="admin-doc-title-input"
                value={committeeDraft.title}
                onChange={(e) => setCommitteeDraft({ ...committeeDraft, title: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-bold text-slate-500">제안 이유</label>
              <textarea
                rows={2}
                value={committeeDraft.proposalReason}
                onChange={(e) =>
                  setCommitteeDraft({ ...committeeDraft, proposalReason: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 p-2 text-xs outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-bold text-slate-500">
                주요 심의 내용 (줄바꿈으로 항목 구분)
              </label>
              <textarea
                rows={3}
                value={committeeDraft.keyPoints.join('\n')}
                onChange={(e) =>
                  setCommitteeDraft({
                    ...committeeDraft,
                    keyPoints: e.target.value.split('\n').filter((l) => l.trim()),
                  })
                }
                className="w-full rounded-lg border border-slate-300 p-2 text-xs outline-none focus:border-blue-600"
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[10px] font-bold text-slate-500">심의·의결 주문</label>
                <textarea
                  rows={3}
                  value={committeeDraft.resolutionText}
                  onChange={(e) =>
                    setCommitteeDraft({ ...committeeDraft, resolutionText: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 p-2 text-xs outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold text-slate-500">회의록 요지</label>
                <textarea
                  rows={3}
                  value={committeeDraft.minutesSummary}
                  onChange={(e) =>
                    setCommitteeDraft({ ...committeeDraft, minutesSummary: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 p-2 text-xs outline-none focus:border-blue-600"
                />
              </div>
            </div>
          </div>
        )}

        {/* Parent Letter / Staff Notice Inline Editor */}
        {!loading &&
          selectedType !== 'committee_agenda' &&
          letterDraft &&
          letterDraft.docType === selectedType && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-slate-500">발행 호수</label>
                  <input
                    type="text"
                    value={letterDraft.issueNumber}
                    onChange={(e) =>
                      setLetterDraft({ ...letterDraft, issueNumber: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-slate-500">적용 시기</label>
                  <input
                    type="text"
                    value={letterDraft.effectiveDate}
                    onChange={(e) =>
                      setLetterDraft({ ...letterDraft, effectiveDate: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-blue-800 outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-slate-500">담당 부서</label>
                  <input
                    type="text"
                    value={letterDraft.contactDepartment}
                    onChange={(e) =>
                      setLetterDraft({ ...letterDraft, contactDepartment: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-bold text-slate-500">안내문 제목</label>
                <input
                  type="text"
                  data-testid="admin-doc-title-input"
                  value={letterDraft.title}
                  onChange={(e) => setLetterDraft({ ...letterDraft, title: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-bold text-slate-500">인사말</label>
                <textarea
                  rows={2}
                  value={letterDraft.greeting}
                  onChange={(e) => setLetterDraft({ ...letterDraft, greeting: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 p-2 text-xs outline-none focus:border-blue-600"
                />
              </div>

              <div className="space-y-2">
                <div className="text-[10px] font-bold text-slate-500">핵심 안내 항목</div>
                {letterDraft.highlights.map((h, idx) => (
                  <div
                    key={idx}
                    className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5"
                  >
                    <input
                      type="text"
                      value={h.heading}
                      onChange={(e) => {
                        const next = letterDraft.highlights.map((it, i) =>
                          i === idx ? { ...it, heading: e.target.value } : it
                        );
                        setLetterDraft({ ...letterDraft, highlights: next });
                      }}
                      className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs font-bold outline-none focus:border-blue-500"
                    />
                    <textarea
                      rows={2}
                      value={h.detail}
                      onChange={(e) => {
                        const next = letterDraft.highlights.map((it, i) =>
                          i === idx ? { ...it, detail: e.target.value } : it
                        );
                        setLetterDraft({ ...letterDraft, highlights: next });
                      }}
                      className="w-full rounded border border-slate-200 bg-white p-2 text-xs outline-none focus:border-blue-500"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          닫기
        </button>
        <button
          type="button"
          disabled={!activeReady || loading || downloading}
          data-testid="download-admin-doc-hwpx-btn"
          onClick={() => void handleDownloadHwpx()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-blue-900 disabled:bg-slate-300"
        >
          <Download className="h-3.5 w-3.5" />
          <span>{downloading ? '생성 중...' : '편집본 공문 .hwpx 저장'}</span>
        </button>
      </div>
    </dialog>
  );
}
