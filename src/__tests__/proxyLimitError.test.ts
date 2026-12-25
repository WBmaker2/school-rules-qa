import { describe, expect, it, vi } from 'vitest';
import { formatGeminiError, withRateLimitRetry } from '../services/gemini/geminiClient';

const message = '[학교 프록시] 오늘 학교 전체 하루 AI 질의 횟수를 모두 사용했습니다. 내일 다시 이용해 주세요.';

describe('학교 프록시 안내 오류', () => {
  it.each([
    ['질의', Object.assign(new Error(`429 ${message}`), { status: 429 })],
    ['서고 조회', Object.assign(new Error(JSON.stringify({ error: { code: 403, message } })), { status: 403 })],
  ])('프록시가 보낸 안내를 그대로 보여 준다: %s', (_name, error) => {
    expect(formatGeminiError(error)).toBe(message);
  });

  it('프록시 횟수 제한은 자동으로 다시 시도하지 않는다', async () => {
    const operation = vi.fn(async () => {
      throw Object.assign(new Error(`429 ${message}`), { status: 429 });
    });
    await expect(withRateLimitRetry(operation, [0, 0])).rejects.toThrow('학교 프록시');
    expect(operation).toHaveBeenCalledTimes(1);
  });
});
