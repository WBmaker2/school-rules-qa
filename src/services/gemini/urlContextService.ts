import type {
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
  extractUsageMetrics,
  GEMINI_MODEL,
} from './geminiClient';

export const MAX_NOTICE_URLS = 20;

export function validateNoticeUrl(rawUrl: string): { valid: boolean; normalized: string; error?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, normalized: '', error: 'URL을 입력해 주세요.' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        valid: false,
        normalized: trimmed,
        error: 'http:// 또는 https://로 시작하는 공개 웹 URL만 지원합니다.',
      };
    }
    return { valid: true, normalized: parsed.toString() };
  } catch {
    return {
      valid: false,
      normalized: trimmed,
      error: '올바른 웹페이지 URL 형식이 아닙니다.',
    };
  }
}

export interface BranchBNoticeResult {
  summaryText: string;
  urlCitations: UrlCitationItem[];
  urlContextResults: UrlContextCheckResult[];
  failedUrls: UrlContextCheckResult[];
  usage: TokenUsageMetrics;
}

export async function analyzeOfficeNoticeUrls(params: {
  apiKey: string;
  userQuestion: string;
  noticeUrls: string[];
  enableWebSearchFallback: boolean;
}): Promise<BranchBNoticeResult> {
  const ai = createGeminiClient(params.apiKey);
  const targetUrls = params.noticeUrls.slice(0, MAX_NOTICE_URLS);

  const tools = params.enableWebSearchFallback
    ? [{ type: 'url_context' as const }, { type: 'google_search' as const }]
    : [{ type: 'url_context' as const }];

  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    input: `다음 교육청/학교 공지 URL의 내용을 읽고 질문 "${params.userQuestion}"과 관련된 최신 지침, 시행일, 예외 조건, 담당자 유의사항을 원문 근거 문구와 함께 정확히 정리해 줘.
URL을 읽지 못했거나 질문과 관련된 내용이 없으면 추측하지 말고 확인 불가라고 명시해 줘.

대상 URL 목록:
${targetUrls.map((url, idx) => `${idx + 1}. ${url}`).join('\n')}`,
    tools,
    generation_config: {
      thinking_level: 'minimal',
    },
  });

  const parsed = parseInteractionCitations(interaction);
  const summaryText = extractInteractionOutputText(interaction);
  const usage = extractUsageMetrics(interaction);

  return {
    summaryText,
    urlCitations: parsed.urlCitations,
    urlContextResults: parsed.urlContextResults,
    failedUrls: parsed.failedUrls,
    usage,
  };
}

export interface BatchRecheckNoticeResult {
  results: UrlContextCheckResult[];
  summaryNote: string;
  isDemo: boolean;
}

/**
 * Rechecks all registered public notice URLs in a single url_context call
 * (or simulated check when running in demo mode without API key / proxy).
 */
export async function recheckNoticeUrlsBatch(params: {
  apiKey: string;
  hasActiveCredential: boolean;
  noticeUrls: string[];
}): Promise<BatchRecheckNoticeResult> {
  const validUrls = params.noticeUrls
    .map((u) => u.trim())
    .filter((u) => /^https?:\/\//i.test(u))
    .slice(0, MAX_NOTICE_URLS);

  if (validUrls.length === 0) {
    return {
      results: [],
      summaryNote: '재점검할 공개 웹 URL이 없습니다.',
      isDemo: !params.hasActiveCredential,
    };
  }

  if (!params.hasActiveCredential) {
    await new Promise((r) => setTimeout(r, 260));
    const results: UrlContextCheckResult[] = validUrls.map((url) => {
      const blocked = /login|blocked|intranet|neis/i.test(url);
      return {
        url,
        status: blocked ? 'paywall' : 'success',
        isError: blocked,
      };
    });
    const okCount = results.filter((r) => !r.isError).length;
    return {
      results,
      summaryNote: `[체험 모드] 공지 URL ${validUrls.length}건 재점검 완료 (정상 ${okCount}건 · 제한 ${validUrls.length - okCount}건)`,
      isDemo: true,
    };
  }

  const ai = createGeminiClient(params.apiKey);
  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    store: false,
    input: `아래 교육청 공지 URL 목록의 접근 가능 여부와 최근 수정/신규 게시 핵심 요지를 각 URL당 1줄로 짧게 요약해 줘.
${validUrls.map((u, i) => `${i + 1}. ${u}`).join('\n')}`,
    tools: [{ type: 'url_context' as const }],
    generation_config: {
      thinking_level: 'minimal',
    },
  });

  const parsed = parseInteractionCitations(interaction);
  const resultMap = new Map(parsed.urlContextResults.map((r) => [r.url, r]));
  const normalizedResults: UrlContextCheckResult[] = validUrls.map((url) => {
    const matched = resultMap.get(url);
    return matched ?? { url, status: 'success', isError: false };
  });

  const okCount = normalizedResults.filter((r) => !r.isError).length;
  return {
    results: normalizedResults,
    summaryNote: `공지 URL ${validUrls.length}건 일괄 재점검 완료 (정상 ${okCount}건 · 접근 제한 ${validUrls.length - okCount}건)`,
    isDemo: false,
  };
}
