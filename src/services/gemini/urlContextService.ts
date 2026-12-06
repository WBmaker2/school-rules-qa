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
