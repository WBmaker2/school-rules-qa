import { useEffect, useRef } from 'react';
import {
  AlertCircle,
  BookMarked,
  CheckCircle2,
  ExternalLink,
  FileSearch,
  Globe,
  Quote,
  Scale,
  X,
} from 'lucide-react';
import type {
  ActiveCitationSelection,
  ChatMessage,
  RegulationDocument,
} from '../../types/rulesQa';
import {
  findMatchingLocalDocument,
  matchFileCitationForRuleRef,
} from '../../services/gemini/citationMatcher';
import { MediaChunkPreview } from './MediaChunkPreview';

interface CitationPanelProps {
  message: ChatMessage | null;
  activeCitation: ActiveCitationSelection | null;
  documents: RegulationDocument[];
  apiKey: string;
  onCloseDrawer?: () => void;
}

export function CitationPanel({
  message,
  activeCitation,
  documents,
  apiKey,
  onCloseDrawer,
}: CitationPanelProps) {
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    if (!activeCitation) return;
    const key = `${activeCitation.kind}-${activeCitation.index}`;
    const el = cardRefs.current[key];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeCitation]);

  const answer = message?.answer;
  const schoolRefs = answer?.schoolRuleRefs ?? [];
  const noticeRefs = answer?.officeNoticeRefs ?? [];
  const lawRefs = answer?.nationalLawRefs ?? [];
  const fileCitations = message?.fileCitations ?? [];
  const urlContextResults = message?.urlContextResults ?? [];

  return (
    <aside
      data-testid="citation-panel"
      className="flex h-full flex-col border-l border-slate-200 bg-white"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <div className="flex items-center gap-2">
          <FileSearch className="h-4 w-4 text-blue-700" />
          <h2 className="text-xs font-bold tracking-tight text-slate-900">
            원문 출처 · 근거 검증
          </h2>
        </div>
        {onCloseDrawer && (
          <button
            type="button"
            onClick={onCloseDrawer}
            aria-label="출처 패널 닫기"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Body */}
      <div className="workspace-scroll min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
        {!message || !answer ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center">
            <Quote className="mx-auto mb-2 h-6 w-6 text-slate-300" />
            <p className="text-xs font-semibold text-slate-600">
              답변을 선택하거나 각주를 클릭하세요
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              중앙 답변의 <span className="font-semibold text-blue-700">[규정1]</span>,{' '}
              <span className="font-semibold text-teal-700">[공지1]</span> 각주를 누르면 해당 원문
              조항과 공지 발췌문이 이곳에서 하이라이트됩니다.
            </p>
          </div>
        ) : (
          <>
            {/* Selected Question Context */}
            <div className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
              <div className="font-semibold text-slate-400">검토 중인 질의</div>
              <div className="mt-0.5 line-clamp-2 font-semibold text-slate-800">
                {message.question}
              </div>
            </div>

            {/* Section 1: School Regulation Refs */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-bold text-blue-900">
                  <BookMarked className="h-3.5 w-3.5 text-blue-700" />
                  우리 학교 규정 근거 ({schoolRefs.length})
                </h3>
              </div>

              {schoolRefs.length === 0 ? (
                <p className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-[11px] text-slate-500">
                  연결된 학교 규정 조항 근거가 없습니다.
                </p>
              ) : (
                schoolRefs.map((ref, idx) => {
                  const isHighlighted =
                    activeCitation?.messageId === message.id &&
                    activeCitation.kind === 'rule' &&
                    activeCitation.index === idx;
                  const matchingFileCitation = matchFileCitationForRuleRef(ref, fileCitations);
                  const matchedLocalDoc = findMatchingLocalDocument(ref.docName, documents);
                  const localPdfId = matchedLocalDoc?.hasLocalPdf ? matchedLocalDoc.id : undefined;
                  const localTextId = matchedLocalDoc?.hasLocalText
                    ? matchedLocalDoc.id
                    : undefined;

                  return (
                    <div
                      key={`rule-${idx}`}
                      ref={(el) => {
                        cardRefs.current[`rule-${idx}`] = el;
                      }}
                      data-testid={`citation-rule-card-${idx + 1}`}
                      data-highlighted={isHighlighted ? 'true' : 'false'}
                      className={`rounded-xl border p-3 transition ${
                        isHighlighted
                          ? 'citation-highlight-pulse border-blue-500 bg-blue-50/70 ring-2 ring-blue-200'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-800">
                          [규정{idx + 1}] {ref.articleRef}
                        </span>
                        {ref.pageNumber && (
                          <span className="text-[10px] font-medium text-slate-400 tabular-nums">
                            p.{ref.pageNumber}
                          </span>
                        )}
                      </div>

                      <div className="mt-1.5 text-[11px] font-semibold text-slate-700">
                        {ref.docName}
                      </div>

                      <blockquote className="mt-2 rounded-lg border-l-2 border-blue-400 bg-slate-50 px-2.5 py-2 text-[11px] leading-relaxed text-slate-700">
                        “{ref.exactQuote}”
                      </blockquote>

                      <p className="mt-2 text-[11px] leading-relaxed text-slate-600">
                        <strong className="font-semibold text-slate-800">실무 해석:</strong>{' '}
                        {ref.interpretation}
                      </p>

                      <MediaChunkPreview
                        apiKey={apiKey}
                        mediaId={matchingFileCitation?.mediaId}
                        localDocId={localPdfId}
                        localTextDocId={localTextId}
                        articleRef={ref.articleRef}
                        exactQuote={ref.exactQuote}
                        initialPage={ref.pageNumber ?? matchingFileCitation?.pageNumber ?? 1}
                        fileName={ref.docName}
                      />
                    </div>
                  );
                })
              )}
            </section>

            {/* Section 2: Education Office Notice Refs */}
            <section className="space-y-2.5">
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-teal-900">
                <Globe className="h-3.5 w-3.5 text-teal-700" />
                교육청 최신 공지 근거 ({noticeRefs.length})
              </h3>

              {noticeRefs.length === 0 ? (
                <p className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-[11px] text-slate-500">
                  연결된 교육청 공지 근거가 없습니다.
                </p>
              ) : (
                noticeRefs.map((ref, idx) => {
                  const isHighlighted =
                    activeCitation?.messageId === message.id &&
                    activeCitation.kind === 'notice' &&
                    activeCitation.index === idx;

                  return (
                    <div
                      key={`notice-${idx}`}
                      ref={(el) => {
                        cardRefs.current[`notice-${idx}`] = el;
                      }}
                      data-testid={`citation-notice-card-${idx + 1}`}
                      data-highlighted={isHighlighted ? 'true' : 'false'}
                      className={`rounded-xl border p-3 transition ${
                        isHighlighted
                          ? 'citation-highlight-pulse border-teal-500 bg-teal-50/70 ring-2 ring-teal-200'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-bold text-teal-800">
                          [공지{idx + 1}]
                        </span>
                        {ref.effectiveDate && (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                            시행일: {ref.effectiveDate}
                          </span>
                        )}
                      </div>

                      <div className="mt-1.5 text-xs font-bold text-slate-800">
                        {ref.noticeTitle}
                      </div>

                      {ref.url && /^https?:\/\//i.test(ref.url) && (
                        <a
                          href={ref.url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:underline"
                        >
                          <span className="max-w-[210px] truncate">{ref.url}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      )}

                      <div className="mt-2 rounded-lg bg-teal-50/60 px-2.5 py-1.5 text-[11px] font-semibold text-teal-950">
                        핵심 지침: {ref.keyChange}
                      </div>

                      <blockquote className="mt-2 rounded-lg border-l-2 border-teal-400 bg-slate-50 px-2.5 py-2 text-[11px] leading-relaxed text-slate-700">
                        “{ref.exactQuote}”
                      </blockquote>
                    </div>
                  );
                })
              )}
            </section>

            {/* Section 3: National Law Refs (3-Tier Hierarchy) */}
            {lawRefs.length > 0 && (
              <section className="space-y-2.5">
                <h3 className="flex items-center gap-1.5 text-xs font-bold text-purple-900">
                  <Scale className="h-3.5 w-3.5 text-purple-700" />
                  최상위 국가법령 근거 ({lawRefs.length})
                </h3>
                {lawRefs.map((ref, idx) => {
                  const isHighlighted =
                    activeCitation?.messageId === message.id &&
                    activeCitation.kind === 'law' &&
                    activeCitation.index === idx;
                  return (
                    <div
                      key={`law-${idx}`}
                      ref={(el) => {
                        cardRefs.current[`law-${idx}`] = el;
                      }}
                      data-testid={`citation-law-card-${idx + 1}`}
                      data-highlighted={isHighlighted ? 'true' : 'false'}
                      className={`rounded-xl border p-3 transition ${
                        isHighlighted
                          ? 'citation-highlight-pulse border-purple-500 bg-purple-50/70 ring-2 ring-purple-200'
                          : 'border-purple-200/80 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded bg-purple-100 px-1.5 py-0.5 text-[10px] font-bold text-purple-900">
                          [법령{idx + 1}] {ref.articleRef}
                        </span>
                        {ref.effectiveDate && (
                          <span className="text-[10px] font-semibold text-slate-400">
                            시행: {ref.effectiveDate}
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 text-xs font-bold text-slate-900">{ref.lawName}</div>
                      {ref.url && /^https?:\/\//i.test(ref.url) && (
                        <a
                          href={ref.url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-purple-700 hover:underline"
                        >
                          <span>국가법령정보센터 원문 보기</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      )}
                      <blockquote className="mt-2 rounded-lg border-l-2 border-purple-400 bg-slate-50 px-2.5 py-2 text-[11px] leading-relaxed text-slate-700">
                        “{ref.exactQuote}”
                      </blockquote>
                      <p className="mt-2 rounded-lg bg-purple-50/70 px-2.5 py-1.5 text-[11px] font-medium text-purple-950">
                        <strong>계층 우선순위:</strong> {ref.hierarchyNote}
                      </p>
                    </div>
                  );
                })}
              </section>
            )}

            {/* Section 4: URL Context Retrieval Diagnostics */}
            {urlContextResults.length > 0 && (
              <section className="space-y-1.5 border-t border-slate-100 pt-3">
                <h4 className="text-[11px] font-bold text-slate-600">URL 수집 상태 진단</h4>
                <ul className="space-y-1">
                  {urlContextResults.map((res, idx) => (
                    <li
                      key={`${res.url}-${idx}`}
                      className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[10px] ${
                        res.isError
                          ? 'bg-amber-50 text-amber-900'
                          : 'bg-emerald-50 text-emerald-800'
                      }`}
                    >
                      <span className="truncate" title={res.url}>
                        {res.url}
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 font-bold">
                        {res.isError ? (
                          <>
                            <AlertCircle className="h-3 w-3 text-amber-600" />
                            {res.status}
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                            성공
                          </>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
