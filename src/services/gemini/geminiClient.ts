import { GoogleGenAI } from '@google/genai';
import type { TokenUsageMetrics } from '../../types/rulesQa';
import { getActiveProxyConfig, isSchoolProxyActive } from './proxyTransport';

export const GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const EMBEDDING_MODEL = 'models/gemini-embedding-2';

export function createGeminiClient(apiKey: string): GoogleGenAI {
  if (isSchoolProxyActive()) {
    const proxy = getActiveProxyConfig();
    return new GoogleGenAI({
      apiKey: 'school-proxy-managed',
      httpOptions: {
        baseUrl: `${proxy.proxyUrl}/api/gemini`,
        headers: {
          'X-School-Code': proxy.accessCode,
        },
      },
    });
  }

  const trimmed = apiKey.trim();
  if (!trimmed) {
    throw new Error('Google AI Studio API 키가 설정되지 않았습니다.');
  }
  return new GoogleGenAI({ apiKey: trimmed });
}

export function isRateLimitError(error: unknown): boolean {
  if (!error) return false;
  const status = (error as { status?: number; code?: number })?.status ??
    (error as { status?: number; code?: number })?.code;
  if (status === 429) return true;
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : JSON.stringify(error);
  return /429|RESOURCE_EXHAUSTED|rate\s*limit|quota/i.test(message);
}

/** 학교 프록시가 직접 거부했을 때 보낸 안내 문구. 프록시 오류가 아니면 null입니다. */
function readProxyNotice(error: unknown): string | null {
  const raw = error instanceof Error ? error.message : String(error);
  return raw.match(/\[학교 프록시\][^"\\]*/)?.[0].trim() ?? null;
}

export function formatGeminiError(error: unknown): string {
  if (!error) return '알 수 없는 오류가 발생했습니다.';
  const raw = error instanceof Error ? error.message : String(error);
  const proxyNotice = readProxyNotice(error);
  if (proxyNotice) return proxyNotice;
  if (/API_KEY_INVALID|API key not valid|401|403/i.test(raw)) {
    return 'API 키가 유효하지 않거나 권한이 부족합니다. Google AI Studio에서 키를 다시 확인해 주세요.';
  }
  if (isRateLimitError(error)) {
    return '무료 티어 요청 한도(RPM/RPD)에 일시적으로 도달했습니다. 잠시 후 다시 시도해 주세요.';
  }
  if (/Failed to fetch|NetworkError|ERR_NETWORK/i.test(raw)) {
    return '네트워크 연결 오류로 Gemini API 서버에 접근하지 못했습니다. 인터넷 연결을 확인해 주세요.';
  }
  return raw;
}

export async function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function withRateLimitRetry<T>(
  operation: () => Promise<T>,
  backoffDelaysMs: number[] = [2000, 5000]
): Promise<{ result: T; retried: boolean }> {
  let attempt = 0;
  let retried = false;

  while (true) {
    try {
      const result = await operation();
      return { result, retried };
    } catch (error) {
      if (isRateLimitError(error) && !readProxyNotice(error) && attempt < backoffDelaysMs.length) {
        retried = true;
        await delayMs(backoffDelaysMs[attempt]);
        attempt += 1;
        continue;
      }
      throw error;
    }
  }
}

export function extractUsageMetrics(interaction: unknown): TokenUsageMetrics {
  const usage = (interaction as {
    usage?: {
      total_input_tokens?: number;
      total_output_tokens?: number;
      total_cached_tokens?: number;
      total_thought_tokens?: number;
      total_tokens?: number;
    };
  })?.usage;

  const inputTokens = usage?.total_input_tokens ?? 0;
  const outputTokens = usage?.total_output_tokens ?? 0;
  const cachedTokens = usage?.total_cached_tokens ?? 0;
  const thoughtTokens = usage?.total_thought_tokens ?? 0;
  const totalTokens = usage?.total_tokens ?? inputTokens + outputTokens + thoughtTokens;

  return {
    inputTokens,
    outputTokens,
    cachedTokens,
    thoughtTokens,
    totalTokens,
  };
}

export function sumUsageMetrics(list: TokenUsageMetrics[]): TokenUsageMetrics {
  return list.reduce<TokenUsageMetrics>(
    (acc, item) => ({
      inputTokens: acc.inputTokens + item.inputTokens,
      outputTokens: acc.outputTokens + item.outputTokens,
      cachedTokens: acc.cachedTokens + item.cachedTokens,
      thoughtTokens: acc.thoughtTokens + item.thoughtTokens,
      totalTokens: acc.totalTokens + item.totalTokens,
    }),
    {
      inputTokens: 0,
      outputTokens: 0,
      cachedTokens: 0,
      thoughtTokens: 0,
      totalTokens: 0,
    }
  );
}

export async function testApiKeyConnection(apiKey: string): Promise<{
  ok: boolean;
  message: string;
}> {
  try {
    const ai = createGeminiClient(apiKey);
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      input: '연결 확인용 요청입니다. "OK"라고만 짧게 답해 주세요.',
      store: false,
      generation_config: {
        thinking_level: 'minimal',
      },
    });
    const reply = (interaction.output_text ?? '').trim();
    return {
      ok: true,
      message: `연결 성공 (${GEMINI_MODEL}${reply ? ` · 응답: ${reply.slice(0, 24)}` : ''})`,
    };
  } catch (error) {
    return {
      ok: false,
      message: formatGeminiError(error),
    };
  }
}
