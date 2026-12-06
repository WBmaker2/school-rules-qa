import {
  crossCheckAnswerJsonSchema,
  parseBranchASchoolRuleExtract,
  parseCrossCheckAnswer,
  schoolRuleExtractJsonSchema,
} from '../../schemas/qaSchemas';
import type {
  BranchASchoolRuleExtract,
  CrossCheckAnswer,
  FileCitationItem,
  NoticeSource,
  PipelineStepState,
  QaMode,
  RegulationDocument,
  TokenUsageMetrics,
  UrlCitationItem,
  UrlContextCheckResult,
} from '../../types/rulesQa';
import {
  extractInteractionOutputText,
  parseInteractionCitations,
} from './citationParser';
import {
  createGeminiClient,
  delayMs,
  extractUsageMetrics,
  GEMINI_MODEL,
  isRateLimitError,
  sumUsageMetrics,
  withRateLimitRetry,
} from './geminiClient';
import {
  buildDemoNationalLawRefs,
  fetchNationalLawContext,
} from '../law/nationalLawService';
import { analyzeOfficeNoticeUrls } from './urlContextService';

export interface QaExecutionParams {
  apiKey: string;
  schoolName: string;
  fileSearchStoreName: string | null;
  selectedDocuments: RegulationDocument[];
  selectedNotices: NoticeSource[];
  question: string;
  previousInteractionId: string | null;
  deepVerifyMode: boolean;
  enableWebSearchFallback: boolean;
  enableNationalLawCheck?: boolean;
  signal?: AbortSignal;
  onProgress?: (state: PipelineStepState) => void;
}

export interface QaExecutionResult {
  mode: QaMode;
  thinkingLevel: 'minimal' | 'medium' | 'high';
  interactionId?: string;
  answer: CrossCheckAnswer;
  fileCitations: FileCitationItem[];
  urlCitations: UrlCitationItem[];
  urlContextResults: UrlContextCheckResult[];
  usage: TokenUsageMetrics;
  rateLimitFallbackUsed: boolean;
  thoughtSummary?: string;
}

export function determineQaMode(
  selectedDocuments: RegulationDocument[],
  selectedNotices: NoticeSource[]
): QaMode {
  const hasDocs = selectedDocuments.some((d) => d.selected && d.status === 'ready');
  const hasNotices = selectedNotices.some(
    (n) => n.selected && (Boolean(n.url.trim()) || Boolean(n.fallbackAttachment))
  );

  if (hasDocs && hasNotices) return 'cross_check';
  if (hasNotices && !hasDocs) return 'notice_only';
  return 'school_only';
}

/**
 * Builds an AIP-160 metadata_filter expression for Gemini File Search Store
 * when the user narrowed selection to a subset of categories.
 */
export function buildFileSearchMetadataFilter(
  allDocuments: RegulationDocument[],
  activeDocs: RegulationDocument[]
): string | undefined {
  if (activeDocs.length === 0) return undefined;

  const readyDocs = allDocuments.filter((d) => d.status === 'ready');
  const allCategories = new Set(readyDocs.map((d) => d.category));
  const selectedCategories = Array.from(new Set(activeDocs.map((d) => d.category)));

  if (selectedCategories.length === 0) return undefined;

  // Apply filter when a single category is selected, or when selection is a strict subset of vault categories
  if (selectedCategories.length === 1) {
    return `category = "${selectedCategories[0]}"`;
  }
  if (selectedCategories.length < allCategories.size) {
    return `(${selectedCategories.map((cat) => `category = "${cat}"`).join(' OR ')})`;
  }
  return undefined;
}

const KOREAN_STOPWORDS = new Set([
  '우리',
  '학교',
  '규정',
  '교육청',
  '공지',
  '기준',
  '관련',
  '내용',
  '경우',
  '어떻게',
  '무엇',
  '인가요',
  '있나요',
  '되나요',
  '대해',
  '알려',
  '주세요',
  '확인',
]);

function extractQueryKeywords(query: string): string[] {
  const tokens = query
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !KOREAN_STOPWORDS.has(t));
  return Array.from(new Set(tokens));
}

/**
 * Smart keyword-guided excerpt selector for large fallback notices (>14,000 chars).
 * Preserves document header/effective-date intro, scores article/page/table blocks
 * against query keywords, and stitches top-relevant blocks in original reading order.
 */
export function selectRelevantNoticeExcerpt(
  fullText: string,
  query: string,
  maxChars = 14000
): { excerpt: string; wasTruncated: boolean } {
  const trimmed = fullText.trim();
  if (trimmed.length <= maxChars) {
    return { excerpt: trimmed, wasTruncated: false };
  }

  const headerBudget = Math.min(2000, Math.floor(maxChars * 0.16));
  const headerSlice = trimmed.slice(0, headerBudget);
  const restText = trimmed.slice(headerBudget);

  // Split into logical blocks by double newlines, page markers, or article boundaries
  const rawBlocks = restText
    .split(/\n{2,}|(?=\[\d+쪽\])|(?=제\s*\d+\s*조)/)
    .map((b) => b.trim())
    .filter(Boolean);

  const keywords = extractQueryKeywords(query);
  const priorityBonusRegex = /시행일|개정|변경|신설|예외|인정점|휴가|출결|별표|유의사항|\|\s*---/;

  const scored = rawBlocks.map((block, index) => {
    let score = 0;
    const lowerBlock = block.toLowerCase();
    for (const kw of keywords) {
      if (lowerBlock.includes(kw.toLowerCase())) {
        score += 12;
      }
    }
    if (priorityBonusRegex.test(block)) {
      score += 4;
    }
    // Mild boost for concise dense blocks (articles/tables)
    if (block.length >= 40 && block.length <= 1600) {
      score += 1;
    }
    return { index, block, score };
  });

  // Sort by relevance score descending, then pick blocks up to remaining budget
  const sortedByScore = [...scored].sort((a, b) => b.score - a.score || a.index - b.index);
  const selectedIndices = new Set<number>();
  let usedChars = headerSlice.length + 180; // Reserve space for notice meta line

  for (const item of sortedByScore) {
    const addition = item.block.length + 6;
    if (usedChars + addition <= maxChars) {
      selectedIndices.add(item.index);
      usedChars += addition;
    } else if (selectedIndices.size === 0) {
      // Ensure at least one block slice is always included
      selectedIndices.add(item.index);
      break;
    }
  }

  const orderedBlocks = scored
    .filter((item) => selectedIndices.has(item.index))
    .map((item) => item.block);

  const metaNote = `[※ 대용량 공지 전문(${trimmed.length.toLocaleString()}자) 중 질의 키워드 관련 핵심 구간을 자동 발췌함]`;
  const stitched = `${metaNote}\n\n${headerSlice}\n\n[... 중간 생략 / 핵심 발췌 구간 ...]\n\n${orderedBlocks.join('\n\n')}`;

  return {
    excerpt: stitched.slice(0, maxChars),
    wasTruncated: true,
  };
}

function buildFallbackAttachmentsContext(notices: NoticeSource[], query: string): string {
  const withFallback = notices.filter((n) => n.selected && n.fallbackAttachment);
  if (withFallback.length === 0) return '';

  return withFallback
    .map((n, idx) => {
      const att = n.fallbackAttachment!;
      const { excerpt } = selectRelevantNoticeExcerpt(att.extractedText, query, 14000);
      return `[첨부/붙여넣기 공지 ${idx + 1}]
제목: ${att.title}
원본 URL: ${n.url || '(직접 첨부)'}
형식: ${att.sourceType}${att.fileName ? ` (${att.fileName})` : ''}
내용:
${excerpt}`;
    })
    .join('\n\n---\n\n');
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    const err = new Error('사용자가 질의 실행을 중지했습니다.');
    err.name = 'AbortError';
    throw err;
  }
}

export function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function buildCrossCheckPrompt(params: {
  schoolName: string;
  userQuestion: string;
  schoolRuleData: BranchASchoolRuleExtract;
  schoolCitations: FileCitationItem[];
  officeNoticeText: string;
  officeCitations: UrlCitationItem[];
  fallbackAttachmentsText: string;
  failedUrls: UrlContextCheckResult[];
  nationalLawText?: string;
}): string {
  const ruleJson = JSON.stringify(params.schoolRuleData, null, 2);
  const schoolCiteList =
    params.schoolCitations.length > 0
      ? params.schoolCitations
          .map(
            (c, i) =>
              `[규정출처 ${i + 1}] 파일명: ${c.fileName}${c.pageNumber ? ` (p.${c.pageNumber})` : ''} / 발췌: ${c.source}`
          )
          .join('\n')
      : '(File Search 인용 없음)';

  const urlCiteList =
    params.officeCitations.length > 0
      ? params.officeCitations
          .map((c, i) => `[공지출처 ${i + 1}] ${c.title} (${c.url})`)
          .join('\n')
      : '(URL 인용 없음)';

  const failedNote =
    params.failedUrls.length > 0
      ? `\n[접근 실패 URL 목록]\n${params.failedUrls.map((u) => `- ${u.url} (상태: ${u.status})`).join('\n')}`
      : '';

  return `당신은 "${params.schoolName}"의 신규·담당 교사를 돕는 학교 행정·규정 교차 검증 전문가입니다.
아래 수집된 [우리 학교 규정집 근거]와 [교육청 최신 공지 근거]를 엄격히 대조하여 JSON 스키마에 맞춰 답변해 주세요.

[절대 원칙 — 환각 금지]
1. 제공된 근거에 없는 조항 번호(제○조 제○항)나 수치(일수, 인정점 비율 등)를 절대 추측하거나 창작하지 마세요.
2. 근거가 부족하거나 찾을 수 없으면 verdict를 "INSUFFICIENT_DATA", confidenceLevel을 "UNVERIFIED"로 설정하고 솔직하게 안내하세요.
3. 학교 규정과 교육청 최신 공지가 일치하면 "MATCH", 교육청 최신 공지가 기존 학교 규정을 보완·우선 적용해야 하면 "NOTICE_SUPERSEDES", 두 기준이 직접 상충해 학교 규정 개정이 필요하면 "CONFLICT_REVIEW_NEEDED"로 판정하세요.
4. summaryAnswer는 신규 교사가 바로 이해할 수 있게 3~5줄로 핵심 결론을 쓰고, 근거를 인용할 때 반드시 인라인 각주 표기 [규정1], [규정2], [공지1], [공지2]${params.nationalLawText ? ', [법령1]' : ''}를 포함하세요.
5. actionChecklist에는 담당 교사가 바로 실행할 나이스(NEIS) 결재·증빙·협의 절차를 순서대로 구체적으로 제시하세요.${
    params.nationalLawText
      ? '\n6. [상위 국가법령 근거]가 제공되었으므로 "상위 법령 > 시도교육청 공지 > 우리 학교 규정" 3단 법령 계층 우선순위에 따라 nationalLawRefs를 채워 주세요.'
      : ''
  }

[교사 질문]
${params.userQuestion}

[1. 우리 학교 규정집 검색 결과 (Branch A)]
${ruleJson}

[1-1. File Search 원문 인용 메타데이터]
${schoolCiteList}

[2. 교육청 공지 URL 분석 결과 (Branch B)]
${params.officeNoticeText || '(URL 분석 결과 없음)'}

[2-1. URL 출처 메타데이터]
${urlCiteList}${failedNote}

[3. 사용자가 직접 붙여넣기/첨부한 공지 본문 (폴백 자료)]
${params.fallbackAttachmentsText || '(없음)'}${
    params.nationalLawText
      ? `\n\n[4. 최상위 국가법령 근거 (Branch C — law.go.kr 3단 계층)]\n${params.nationalLawText}`
      : ''
  }`;
}

export interface StreamedInteractionResult {
  interaction: unknown;
  outputText: string;
  thoughtSummary: string;
}

/**
 * Calls interactions.create with stream: true & thinking_summaries: 'auto'
 * to provide real-time thought_summary updates in PipelineStepper.
 * Automatically falls back to unary request if streaming fails for non-rate-limit reasons.
 */
export async function runStreamedInteraction(params: {
  ai: ReturnType<typeof createGeminiClient>;
  request: Record<string, unknown>;
  signal?: AbortSignal;
  onThoughtDelta?: (accumulatedThought: string) => void;
}): Promise<StreamedInteractionResult> {
  throwIfAborted(params.signal);
  const createInteraction = params.ai.interactions.create.bind(
    params.ai.interactions
  ) as unknown as (req: Record<string, unknown>) => Promise<unknown>;

  try {
    const stream = (await createInteraction({
      ...params.request,
      stream: true,
    })) as AsyncIterable<unknown>;

    let accumulatedText = '';
    let accumulatedThought = '';
    let completedInteraction: unknown = null;

    for await (const rawEvent of stream) {
      throwIfAborted(params.signal);
      const event = rawEvent as {
        event_type?: string;
        delta?: {
          type?: string;
          text?: string;
          content?: { text?: string; type?: string };
        };
        interaction?: unknown;
      };

      if (event.event_type === 'step.delta' && event.delta) {
        if (event.delta.type === 'thought_summary') {
          const chunkText = event.delta.content?.text ?? event.delta.text ?? '';
          if (chunkText) {
            accumulatedThought += chunkText;
            params.onThoughtDelta?.(accumulatedThought.trim());
          }
        } else if (event.delta.type === 'text' && event.delta.text) {
          accumulatedText += event.delta.text;
        }
      } else if (event.event_type === 'interaction.completed' && event.interaction) {
        completedInteraction = event.interaction;
      }
    }

    const finalText =
      accumulatedText.trim() || extractInteractionOutputText(completedInteraction);

    if (completedInteraction || finalText) {
      return {
        interaction: completedInteraction ?? { output_text: finalText },
        outputText: finalText,
        thoughtSummary: accumulatedThought.trim(),
      };
    }
  } catch (error) {
    if (isAbortError(error) || isRateLimitError(error)) {
      throw error;
    }
    // Fall back to unary call below
  }

  throwIfAborted(params.signal);
  const unary = await createInteraction(params.request);
  throwIfAborted(params.signal);

  return {
    interaction: unary,
    outputText: extractInteractionOutputText(unary),
    thoughtSummary: '',
  };
}

export async function executeQaPipeline(params: QaExecutionParams): Promise<QaExecutionResult> {
  const ai = createGeminiClient(params.apiKey);
  const mode = determineQaMode(params.selectedDocuments, params.selectedNotices);
  const finalThinkingLevel: 'medium' | 'high' = params.deepVerifyMode ? 'high' : 'medium';

  const activeDocs = params.selectedDocuments.filter((d) => d.selected && d.status === 'ready');
  const activeNotices = params.selectedNotices.filter((n) => n.selected);
  const activeNoticeUrls = activeNotices
    .map((n) => n.url.trim())
    .filter((url) => /^https?:\/\//i.test(url));
  const fallbackAttachmentsText = buildFallbackAttachmentsContext(activeNotices, params.question);

  const metadataFilter = buildFileSearchMetadataFilter(params.selectedDocuments, activeDocs);
  const categoryHint =
    activeDocs.length > 0
      ? `검토 대상 규정집(선택된 문서만 우선 인용): ${activeDocs.map((d) => `${d.displayName} [${d.category}, ${d.schoolYear}년]`).join(', ')}`
      : '';

  // ---------------------------------------------------------------------------
  // MODE 1: 학교 규정집 단독 질문 (Branch A 직행 + 스트리밍 추론 요약)
  // ---------------------------------------------------------------------------
  if (mode === 'school_only') {
    if (!params.fileSearchStoreName) {
      throw new Error('색인된 학교 규정집 서고가 없습니다. 좌측에서 규정집 PDF 또는 HWPX를 먼저 업로드해 주세요.');
    }

    params.onProgress?.({
      stage: 'branch_school_only',
      mode,
      message: '우리 학교 규정집 서고에서 근거 조항을 검색하고 있습니다...',
      streamingActive: true,
    });

    const { result: streamed, retried } = await withRateLimitRetry(() =>
      runStreamedInteraction({
        ai,
        signal: params.signal,
        request: {
          model: GEMINI_MODEL,
          previous_interaction_id: params.previousInteractionId ?? undefined,
          input: `당신은 "${params.schoolName}"의 업무 규정 안내 전문가입니다.
${categoryHint}

[질문]
${params.question}

[작성 지침]
1. 반드시 업로드된 우리 학교 규정집(File Search)에서 확인된 조항(제○조 제○항)과 원문 발췌(exactQuote)만 근거로 답변하세요.
2. 규정집에 없는 내용은 절대 추측하지 말고 verdict를 "INSUFFICIENT_DATA", confidenceLevel을 "UNVERIFIED"로 표시하세요.
3. 규정집에서 명확한 근거를 찾았다면 verdict는 "MATCH", confidenceLevel은 "HIGH_GROUNDED"로 설정하세요.
4. summaryAnswer에 인라인 각주 [규정1], [규정2]를 포함해 3~5줄로 명쾌하게 정리하고, actionChecklist에 실무 처리 절차를 담아 주세요.`,
          tools: [
            {
              type: 'file_search',
              file_search_store_names: [params.fileSearchStoreName!],
              metadata_filter: metadataFilter,
            },
          ],
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: crossCheckAnswerJsonSchema as unknown as Record<string, unknown>,
          },
          generation_config: {
            thinking_level: finalThinkingLevel,
            thinking_summaries: 'auto',
          },
        },
        onThoughtDelta: (thought) => {
          params.onProgress?.({
            stage: 'branch_school_only',
            mode,
            message: '규정집 조항 검토 및 답변을 구성하고 있습니다...',
            thoughtSummary: thought,
            streamingActive: true,
          });
        },
      })
    );

    const parsedCitations = parseInteractionCitations(streamed.interaction);
    const answer = parseCrossCheckAnswer(streamed.outputText);
    const usage = extractUsageMetrics(streamed.interaction);
    const interactionId = (streamed.interaction as { id?: string } | null)?.id;

    params.onProgress?.({
      stage: 'done',
      mode,
      message: '규정집 근거 분석이 완료되었습니다.',
      rateLimitFallbackUsed: retried,
      thoughtSummary: streamed.thoughtSummary || undefined,
    });

    return {
      mode,
      thinkingLevel: finalThinkingLevel,
      interactionId,
      answer,
      fileCitations: parsedCitations.fileCitations,
      urlCitations: [],
      urlContextResults: [],
      usage,
      rateLimitFallbackUsed: retried,
      thoughtSummary: streamed.thoughtSummary || undefined,
    };
  }

  // ---------------------------------------------------------------------------
  // MODE 2: 교육청 공지 단독 질문
  // ---------------------------------------------------------------------------
  if (mode === 'notice_only') {
    params.onProgress?.({
      stage: 'branch_notice_only',
      mode,
      message: '교육청 공지 URL 및 첨부 자료에서 최신 지침을 분석하고 있습니다...',
      streamingActive: true,
    });

    const tools =
      activeNoticeUrls.length > 0
        ? params.enableWebSearchFallback
          ? [{ type: 'url_context' as const }, { type: 'google_search' as const }]
          : [{ type: 'url_context' as const }]
        : undefined;

    const { result: streamed, retried } = await withRateLimitRetry(() =>
      runStreamedInteraction({
        ai,
        signal: params.signal,
        request: {
          model: GEMINI_MODEL,
          previous_interaction_id: params.previousInteractionId ?? undefined,
          input: `당신은 학교 교사를 돕는 교육청 공지 분석 전문가입니다.
아래 교육청 공지 URL 및 첨부 본문을 바탕으로 질문에 답변하고 JSON 스키마로 정리해 주세요.
확인할 수 없는 내용은 추측하지 말고 verdict를 "INSUFFICIENT_DATA"로 표시하세요.
summaryAnswer에는 인라인 각주 [공지1], [공지2]를 포함해 주세요.

[질문]
${params.question}

[대상 교육청 공지 URL]
${activeNoticeUrls.length > 0 ? activeNoticeUrls.map((u, i) => `${i + 1}. ${u}`).join('\n') : '(없음)'}

[사용자 첨부/붙여넣기 공지 본문]
${fallbackAttachmentsText || '(없음)'}`,
          tools,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: crossCheckAnswerJsonSchema as unknown as Record<string, unknown>,
          },
          generation_config: {
            thinking_level: finalThinkingLevel,
            thinking_summaries: 'auto',
          },
        },
        onThoughtDelta: (thought) => {
          params.onProgress?.({
            stage: 'branch_notice_only',
            mode,
            message: '교육청 공지 핵심 지침 및 예외 조건을 정리 중입니다...',
            thoughtSummary: thought,
            streamingActive: true,
          });
        },
      })
    );

    const parsedCitations = parseInteractionCitations(streamed.interaction);
    const answer = parseCrossCheckAnswer(streamed.outputText);
    const usage = extractUsageMetrics(streamed.interaction);
    const interactionId = (streamed.interaction as { id?: string } | null)?.id;

    params.onProgress?.({
      stage: 'done',
      mode,
      message: '교육청 공지 분석이 완료되었습니다.',
      rateLimitFallbackUsed: retried,
      thoughtSummary: streamed.thoughtSummary || undefined,
    });

    return {
      mode,
      thinkingLevel: finalThinkingLevel,
      interactionId,
      answer,
      fileCitations: [],
      urlCitations: parsedCitations.urlCitations,
      urlContextResults: parsedCitations.urlContextResults,
      usage,
      rateLimitFallbackUsed: retried,
      thoughtSummary: streamed.thoughtSummary || undefined,
    };
  }

  // ---------------------------------------------------------------------------
  // MODE 3: 규정집 + 교육청 공지 교차 검증 (2-Branch 병렬 수집 -> Merge 스트리밍)
  // ---------------------------------------------------------------------------
  if (!params.fileSearchStoreName) {
    throw new Error('학교 규정집 서고가 준비되지 않았습니다. 규정집을 업로드해 주세요.');
  }

  const runBranchA = async () => {
    const res = await ai.interactions.create({
      model: GEMINI_MODEL,
      input: `질문: "${params.question}"
${categoryHint}
업로드된 우리 학교 규정집에서 이 질문과 직접 관련된 조항(제○조 제○항)과 원문 문구를 빠짐없이 추출해 줘.
규정집에 없는 내용은 절대 추측하거나 창작하지 말고 found: false로 표시해 줘.`,
      tools: [
        {
          type: 'file_search',
          file_search_store_names: [params.fileSearchStoreName!],
          metadata_filter: metadataFilter,
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: schoolRuleExtractJsonSchema as unknown as Record<string, unknown>,
      },
      generation_config: {
        thinking_level: 'minimal',
      },
    });
    return {
      data: parseBranchASchoolRuleExtract(extractInteractionOutputText(res)),
      citations: parseInteractionCitations(res).fileCitations,
      usage: extractUsageMetrics(res),
    };
  };

  const runBranchB = async () => {
    if (activeNoticeUrls.length === 0) {
      return {
        summaryText: '(URL 대신 사용자가 직접 붙여넣기/첨부한 공지 본문을 사용합니다.)',
        urlCitations: [] as UrlCitationItem[],
        urlContextResults: [] as UrlContextCheckResult[],
        failedUrls: [] as UrlContextCheckResult[],
        usage: { inputTokens: 0, outputTokens: 0, cachedTokens: 0, thoughtTokens: 0, totalTokens: 0 },
      };
    }
    return analyzeOfficeNoticeUrls({
      apiKey: params.apiKey,
      userQuestion: params.question,
      noticeUrls: activeNoticeUrls,
      enableWebSearchFallback: params.enableWebSearchFallback,
    });
  };

  const runBranchC = async () => {
    if (!params.enableNationalLawCheck) {
      return {
        summaryText: '',
        sourceKind: 'catalog_fallback' as const,
        usage: { inputTokens: 0, outputTokens: 0, cachedTokens: 0, thoughtTokens: 0, totalTokens: 0 },
      };
    }
    return fetchNationalLawContext({
      apiKey: params.apiKey,
      question: params.question,
    });
  };

  throwIfAborted(params.signal);
  params.onProgress?.({
    stage: 'branch_parallel',
    mode,
    message: params.enableNationalLawCheck
      ? 'Branch A(학교 규정) · Branch B(교육청 공지) · Branch C(상위 국가법령) 3단 병렬 수집 중...'
      : 'Branch A(학교 규정)와 Branch B(교육청 공지)를 병렬 수집 중입니다...',
  });

  let branchAResult: Awaited<ReturnType<typeof runBranchA>>;
  let branchBResult: Awaited<ReturnType<typeof runBranchB>>;
  let branchCResult: Awaited<ReturnType<typeof runBranchC>>;
  let rateLimitFallbackUsed = false;

  try {
    [branchAResult, branchBResult, branchCResult] = await Promise.all([
      runBranchA(),
      runBranchB(),
      runBranchC(),
    ]);
  } catch (error) {
    if (isAbortError(error)) throw error;
    if (isRateLimitError(error)) {
      rateLimitFallbackUsed = true;
      params.onProgress?.({
        stage: 'branch_sequential_fallback',
        mode,
        message: '무료 티어 요청 제한(429) 감지 → 잠시 대기 후 순차 수집으로 자동 전환합니다...',
        rateLimitFallbackUsed: true,
      });
      await delayMs(2000);
      throwIfAborted(params.signal);
      const aRetry = await withRateLimitRetry(runBranchA, [2000, 5000]);
      branchAResult = aRetry.result;
      await delayMs(2000);
      throwIfAborted(params.signal);
      const bRetry = await withRateLimitRetry(runBranchB, [2000, 5000]);
      branchBResult = bRetry.result;
      branchCResult = await runBranchC();
    } else {
      throw error;
    }
  }

  throwIfAborted(params.signal);
  params.onProgress?.({
    stage: 'merging',
    mode,
    message: params.enableNationalLawCheck
      ? `상위 법령 → 교육청 공지 → 학교 규정 3단 계층 교차 대조 중 (${finalThinkingLevel})...`
      : `수집된 규정 조항과 교육청 공지를 실시간 교차 대조 중입니다 (${finalThinkingLevel})...`,
    rateLimitFallbackUsed,
    streamingActive: true,
  });

  const mergePrompt = buildCrossCheckPrompt({
    schoolName: params.schoolName,
    userQuestion: params.question,
    schoolRuleData: branchAResult.data,
    schoolCitations: branchAResult.citations,
    officeNoticeText: branchBResult.summaryText,
    officeCitations: branchBResult.urlCitations,
    fallbackAttachmentsText,
    failedUrls: branchBResult.failedUrls,
    nationalLawText: branchCResult.summaryText || undefined,
  });

  const { result: streamedMerge, retried: mergeRetried } = await withRateLimitRetry(() =>
    runStreamedInteraction({
      ai,
      signal: params.signal,
      request: {
        model: GEMINI_MODEL,
        previous_interaction_id: params.previousInteractionId ?? undefined,
        input: mergePrompt,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: crossCheckAnswerJsonSchema as unknown as Record<string, unknown>,
        },
        generation_config: {
          thinking_level: finalThinkingLevel,
          thinking_summaries: 'auto',
        },
      },
      onThoughtDelta: (thought) => {
        params.onProgress?.({
          stage: 'merging',
          mode,
          message: `조항·공지 상충 여부 판정 및 체크리스트 생성 중 (${finalThinkingLevel})...`,
          rateLimitFallbackUsed,
          thoughtSummary: thought,
          streamingActive: true,
        });
      },
    })
  );

  const answer = parseCrossCheckAnswer(streamedMerge.outputText);
  const mergeUsage = extractUsageMetrics(streamedMerge.interaction);
  const totalUsage = sumUsageMetrics([
    branchAResult.usage,
    branchBResult.usage,
    branchCResult.usage,
    mergeUsage,
  ]);
  const interactionId = (streamedMerge.interaction as { id?: string } | null)?.id;

  params.onProgress?.({
    stage: 'done',
    mode,
    message: '규정·공지 교차 검증이 완료되었습니다.',
    rateLimitFallbackUsed: rateLimitFallbackUsed || mergeRetried,
    thoughtSummary: streamedMerge.thoughtSummary || undefined,
  });

  return {
    mode,
    thinkingLevel: finalThinkingLevel,
    interactionId,
    answer,
    fileCitations: branchAResult.citations,
    urlCitations: branchBResult.urlCitations,
    urlContextResults: branchBResult.urlContextResults,
    usage: totalUsage,
    rateLimitFallbackUsed: rateLimitFallbackUsed || mergeRetried,
    thoughtSummary: streamedMerge.thoughtSummary || undefined,
  };
}

/**
 * Sample demo runner (Gyeongbuk Office of Education scenario) with simulated streaming thought summaries.
 */
export async function runDemoQaPipeline(params: {
  question: string;
  mode: QaMode;
  deepVerifyMode: boolean;
  enableNationalLawCheck?: boolean;
  hasFallbackAttachment: boolean;
  noticeUrls: string[];
  signal?: AbortSignal;
  onProgress?: (state: PipelineStepState) => void;
}): Promise<QaExecutionResult> {
  throwIfAborted(params.signal);
  const thinkingLevel: 'medium' | 'high' = params.deepVerifyMode ? 'high' : 'medium';
  let finalThoughtSummary = '';

  if (params.mode === 'cross_check') {
    params.onProgress?.({
      stage: 'branch_parallel',
      mode: params.mode,
      message: params.enableNationalLawCheck
        ? '[체험 모드] 학교 규정 · 교육청 공지 · 상위 국가법령(law.go.kr) 3단 병렬 분석 중...'
        : '[체험 모드] Branch A(학교 규정집) · Branch B(경북교육청 공지) 병렬 분석 중...',
      streamingActive: true,
    });
    await delayMs(260);
    throwIfAborted(params.signal);
    finalThoughtSummary =
      '우리 학교 규정집 제14조(일반 병결 80%)와 경상북도교육청 최신 학업성적관리 시행지침(법정감염병 등교중지 100%)의 예외 조건 차이를 대조하고 있습니다.';
    params.onProgress?.({
      stage: 'merging',
      mode: params.mode,
      message: '[체험 모드] 학교 규정 조항과 교육청 공지 변경사항 실시간 교차 검증 중...',
      thoughtSummary: finalThoughtSummary,
      streamingActive: true,
    });
    await delayMs(280);
  } else {
    finalThoughtSummary = '선택된 규정집·공지 문서에서 관련 조항과 증빙 요건을 추출하고 있습니다.';
    params.onProgress?.({
      stage: params.mode === 'school_only' ? 'branch_school_only' : 'branch_notice_only',
      mode: params.mode,
      message: '[체험 모드] 선택된 자료에서 근거 조항을 확인 중입니다...',
      thoughtSummary: finalThoughtSummary,
      streamingActive: true,
    });
    await delayMs(300);
  }

  const q = params.question;
  const isBlockedUrlDemo = params.noticeUrls.some((u) => /login|blocked|intranet|neis/i.test(u));

  const sampleUrl =
    params.noticeUrls[0] ||
    'https://www.gbe.kr/main/na/ntt/selectNttList.do?mi=3626&bbsId=1887';

  const urlContextResults: UrlContextCheckResult[] =
    params.mode === 'school_only'
      ? []
      : isBlockedUrlDemo
        ? [{ url: sampleUrl, status: 'paywall', isError: true }]
        : [{ url: sampleUrl, status: 'success', isError: false }];

  let answer: CrossCheckAnswer;

  if (/인정점|병결|지필평가/.test(q)) {
    answer = {
      verdict: params.mode === 'cross_check' ? 'NOTICE_SUPERSEDES' : 'MATCH',
      confidenceLevel: 'HIGH_GROUNDED',
      summaryAnswer:
        params.mode === 'cross_check'
          ? '우리 학교 학업성적관리규정은 지필평가 당일 병결 시 직전·직후 고사 성적의 80%를 인정점으로 부여하도록 규정하고 있습니다 [규정1]. 다만 경상북도교육청 최신 학업성적관리 시행지침 공지에서는 법정감염병(독감·코로나 등)으로 인한 등교중지(출석인정 결석)의 경우 100% 인정점을 적용하도록 명시하고 있으므로 [공지1], 단순 병결과 법정감염병 여부를 먼저 구분해 처리해야 합니다.'
          : '우리 학교 학업성적관리규정 제14조 제2항에 따라 지필평가 당일 질병으로 결시한 학생은 의사의 진단서 또는 진료확인서를 결시일로부터 5일 이내 제출할 경우 해당 과목 기준 성적의 80%를 인정점으로 산출합니다 [규정1].',
      schoolRuleRefs: [
        {
          docName: '2026_우리학교_학업성적관리규정.pdf',
          articleRef: '제14조 제2항 제1호',
          exactQuote:
            '질병으로 인하여 지필평가에 결시한 학생이 의사의 진단서 또는 소견서를 결시일로부터 5일 이내에 제출한 경우, 해당 학기 내 동일 과목 지필평가 성적의 80%를 인정점으로 부여한다.',
          interpretation: '일반 질병 결시(병결)는 증빙서류 기한 내 제출 시 80% 인정점 부여 대상입니다.',
          pageNumber: 12,
        },
      ],
      officeNoticeRefs:
        params.mode === 'school_only'
          ? []
          : [
              {
                noticeTitle: '경상북도교육청 2026학년도 학업성적관리 시행지침 개정 안내',
                url: sampleUrl,
                effectiveDate: '2026-03-01',
                exactQuote:
                  '감염병예방법상 법정감염병(인플루엔자 등)으로 학교장이 등교중지를 명한 경우 출석인정 결석으로 처리하며, 지필평가 인정점은 100%를 부여한다.',
                keyChange: '법정감염병 등교중지는 일반 병결(80%)이 아닌 출석인정 결석(100%) 적용 필수',
              },
            ],
      conflictDetail:
        params.mode === 'cross_check'
          ? '학교 규정 제14조는 "질병 결시"를 일괄 80%로만 기술하고 있어, 2026년 경상북도교육청 공지의 법정감염병(100% 인정점) 예외 기준이 누락되어 있습니다. 학업성적관리위원회 심의를 통한 규정 보완(신·구조문대비표 작성) 및 현 사안 교육청 지침 우선 적용이 필요합니다.'
          : null,
      actionChecklist: [
        {
          stepOrder: 1,
          task: '학부모 제출 서류(진단서·진료확인서)에서 법정감염병 등교중지 해당 여부 확인',
          requiredForm: '의사 진단서 또는 진료확인서(질병명·격리기간 명시)',
          warningNote: '결시일로부터 5일 이내 제출 필수',
        },
        {
          stepOrder: 2,
          task: '담임교사 출결 마감 및 교무기획부 성적계에 인정점 사유서 전달',
          requiredForm: '결시생 인정점 산출 신청서(내부결재)',
          warningNote: '법정감염병은 "질병결석"이 아닌 "출석인정결석"으로 나이스 입력',
        },
        {
          stepOrder: 3,
          task: '학업성적관리위원회 협의록 작성 및 학교장 결재 완료 후 나이스 성적 반영',
          requiredForm: '학업성적관리위원회 심의록',
          warningNote: null,
        },
      ],
      followUpQuestions: [
        '진단서 대신 약봉투나 처방전만으로 80% 인정점 부여가 가능한가요?',
        '1차·2차 지필평가 모두 병결한 학생의 인정점 산출 기준은 어떻게 되나요?',
      ],
    };
  } else if (/경조사|휴가|복무/.test(q)) {
    answer = {
      verdict: params.mode === 'cross_check' ? 'CONFLICT_REVIEW_NEEDED' : 'MATCH',
      confidenceLevel: 'HIGH_GROUNDED',
      summaryAnswer:
        params.mode === 'cross_check'
          ? '학교 교직원 복무 매뉴얼(구버전)에는 조부모·외조부모 사망 경조사 휴가가 2일로 기재되어 있으나 [규정1], 경상북도교육청 최신 국가공무원 복무규정 개정 공지에서는 조부모·외조부모 사망 휴가가 3일로 확대 시행되었습니다 [공지1]. 상위 법령 및 교육청 최신 공지에 따라 3일로 상신하고 학교 복무 매뉴얼 개정을 건의하세요.'
          : '교직원 복무 매뉴얼 제8조에 따라 경조사 휴가는 사유 발생일을 포함해 연속 사용하며, 나이스 복무 상신 시 가족관계증명서 또는 사망진단서 등 증빙서류를 첨부해야 합니다 [규정1].',
      schoolRuleRefs: [
        {
          docName: '2025_교직원_복무_매뉴얼.hwpx',
          articleRef: '제8조 제1항 별표 1',
          exactQuote:
            '경조사별 휴가일수: 본인 결혼 5일, 배우자·본인 및 배우자의 부모 사망 5일, 조부모·외조부모 사망 2일. 사유 발생일 전후로 연속하여 실시한다.',
          interpretation: '기존 학교 매뉴얼은 개정 전 기준(조부모 사망 2일)이 남아 있습니다.',
          pageNumber: 5,
        },
      ],
      officeNoticeRefs:
        params.mode === 'school_only'
          ? []
          : [
              {
                noticeTitle: '경상북도교육청 교원 복무규정 개정(경조사 휴가 일수 확대) 안내',
                url: sampleUrl,
                effectiveDate: '2026-01-01',
                exactQuote:
                  '국가공무원 복무규정 별표 2 개정에 따라 조부모·외조부모 사망 경조사 휴가를 기존 2일에서 3일로 확대한다.',
                keyChange: '조부모·외조부모 사망 경조사 휴가 2일 → 3일 상향',
              },
            ],
      conflictDetail:
        params.mode === 'cross_check'
          ? '학교 복무 매뉴얼(2일)과 경상북도교육청 최신 복무지침(3일) 간 휴가 일수가 직접 상충합니다. 상위 법령(국가공무원 복무규정)이 우선하므로 3일 적용이 정당하며, 신·구조문대비표를 작성해 학교 매뉴얼을 개정해야 합니다.'
          : null,
      actionChecklist: [
        {
          stepOrder: 1,
          task: '나이스 [복무]-[개인근무상황신청]에서 근무상황 "특별휴가(경조사)" 선택',
          requiredForm: '나이스 복무 상신',
          warningNote: '공휴일·토요일은 경조사 휴가 일수에서 제외됨',
        },
        {
          stepOrder: 2,
          task: '증빙서류 스캔본 첨부 후 결재선(교감→교장) 상신',
          requiredForm: '가족관계증명서, 청첩장 또는 사망진단서/부고장',
          warningNote: '사후 제출 시 복귀 후 3일 이내 보완 등록',
        },
      ],
      followUpQuestions: [
        '경조사 휴가 기간 중 토요일이나 공휴일이 포함되면 일수에 산입되나요?',
        '경조사 휴가 사용 시 보결 수당 및 시간표 교체 절차는 어떻게 되나요?',
      ],
    };
  } else {
    answer = {
      verdict: 'MATCH',
      confidenceLevel: params.hasFallbackAttachment ? 'HIGH_GROUNDED' : 'PARTIAL',
      summaryAnswer: `질의하신 "${q}"에 대해 등록된 규정집과 경상북도교육청 공지 자료를 대조한 결과, 기본 행정 절차와 결재 요건이 상호 일치합니다 [규정1]${params.mode !== 'school_only' ? ' [공지1]' : ''}. 구체적인 학교별 맞춤 검증을 위해서는 상단 [API 키 설정]에서 무료 Google AI Studio 키를 입력하고 실제 학교 규정집을 업로드해 보세요.`,
      schoolRuleRefs: [
        {
          docName: '2026_학교_업무_표준규정집.pdf',
          articleRef: '제5조 제1항',
          exactQuote:
            '모든 대외 행정·예산·출장·방과후 운영 업무는 사전 내부결재 및 관련 위원회 심의를 거친 후 집행하는 것을 원칙으로 한다.',
          interpretation: '사전 내부결재 및 증빙 확보가 필수입니다.',
          pageNumber: 3,
        },
      ],
      officeNoticeRefs:
        params.mode === 'school_only'
          ? []
          : [
              {
                noticeTitle: '경상북도교육청 학교 행정업무 처리 표준 지침',
                url: sampleUrl,
                effectiveDate: '2026-03-01',
                exactQuote:
                  '단위학교 규정과 교육청 지침을 함께 검토하여 K-에듀파인 및 나이스 증빙 자료를 5년간 보존한다.',
                keyChange: '전자결재 증빙 첨부 및 보존 연한 준수 강조',
              },
            ],
      conflictDetail: null,
      actionChecklist: [
        {
          stepOrder: 1,
          task: '관련 학교 규정 원문 조항 확인 및 부서 담당자(교무/행정실) 사전 협의',
          requiredForm: '내부결재 기안문',
          warningNote: null,
        },
        {
          stepOrder: 2,
          task: '필요 증빙서류 첨부 및 K-에듀파인/나이스 전자결재 상신',
          requiredForm: '지출품의서 또는 심의안건서',
          warningNote: '집행 전 결재 완료 원칙 준수',
        },
      ],
      followUpQuestions: [
        '관련 결재선(담당→교감→교장) 전결 규정은 어떻게 되나요?',
        '학교운영위원회 심의가 필요한 금액/변경 기준은 무엇인가요?',
      ],
    };
  }

  if (params.enableNationalLawCheck) {
    const lawRefs = buildDemoNationalLawRefs(q);
    answer.nationalLawRefs = lawRefs;
    if (!answer.summaryAnswer.includes('[법령1]') && lawRefs.length > 0) {
      answer.summaryAnswer = `${answer.summaryAnswer} 최상위 법령(${lawRefs[0].lawName}) 기준으로도 상위 법령 우선 원칙을 확인했습니다 [법령1].`;
    }
  }

  throwIfAborted(params.signal);
  params.onProgress?.({
    stage: 'done',
    mode: params.mode,
    message: '[체험 모드] 분석이 완료되었습니다.',
    thoughtSummary: finalThoughtSummary,
  });

  return {
    mode: params.mode,
    thinkingLevel,
    interactionId: `demo-interaction-${Date.now()}`,
    answer,
    fileCitations:
      params.mode === 'notice_only'
        ? []
        : answer.schoolRuleRefs.map((ref, idx) => ({
            id: `demo-fc-${idx + 1}`,
            fileName: ref.docName,
            source: `${ref.articleRef} — ${ref.exactQuote}`,
            pageNumber: ref.pageNumber,
          })),
    urlCitations:
      params.mode === 'school_only'
        ? []
        : answer.officeNoticeRefs.map((ref, idx) => ({
            id: `demo-uc-${idx + 1}`,
            title: ref.noticeTitle,
            url: ref.url,
          })),
    urlContextResults,
    usage: {
      inputTokens: 1820,
      outputTokens: 640,
      cachedTokens: params.mode === 'cross_check' ? 1120 : 0,
      thoughtTokens: params.deepVerifyMode ? 480 : 210,
      totalTokens: 2670,
    },
    rateLimitFallbackUsed: false,
    thoughtSummary: finalThoughtSummary,
  };
}
