// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker, { UsageLimiter, type WorkerEnv } from '../../worker/src/index';

const ORIGIN = 'https://wbmaker2.github.io';
const MODEL = 'gemini-3.5-flash-lite';
const STORE = 'fileSearchStores/abc-123';

class MemoryStorage {
  private map = new Map<string, unknown>();
  private alarmAt: number | null = null;
  async get<T>(key: string): Promise<T | undefined> {
    return structuredClone(this.map.get(key)) as T | undefined;
  }
  async put(key: string, value: unknown): Promise<void> {
    this.map.set(key, structuredClone(value));
  }
  async delete(keys: string[]): Promise<number> {
    return keys.filter((k) => this.map.delete(k)).length;
  }
  async list<T>(): Promise<Map<string, T>> {
    return new Map(this.map) as Map<string, T>;
  }
  async getAlarm(): Promise<number | null> {
    return this.alarmAt;
  }
  async setAlarm(at: number): Promise<void> {
    this.alarmAt = at;
  }
}

let storage: MemoryStorage;
let upstream: Array<{ url: string; method: string; headers: Headers; body: string }>;

function makeEnv(overrides: Partial<WorkerEnv> = {}): WorkerEnv {
  const env: WorkerEnv = {
    GEMINI_API_KEY: 'server-key',
    ADMIN_ACCESS_CODE: 'admin-code',
    TEACHER_ACCESS_CODE: 'teacher-code',
    ALLOWED_ORIGINS: ORIGIN,
    ...overrides,
  };
  if (!('USAGE_LIMITER' in overrides)) {
    const limiter = new UsageLimiter({ storage }, env);
    env.USAGE_LIMITER = {
      idFromName: (name) => name,
      get: () => ({ fetch: (url, init) => limiter.fetch(new Request(url, init)) }),
    };
  }
  return env;
}

function call(
  env: WorkerEnv,
  path: string,
  init: { method?: string; code?: string; ip?: string; body?: unknown } = {}
): Promise<Response> {
  return worker.fetch(
    new Request(`https://proxy.example${path}`, {
      method: init.method ?? 'GET',
      headers: {
        Origin: ORIGIN,
        'Content-Type': 'application/json',
        'X-School-Code': init.code ?? 'teacher-code',
        'CF-Connecting-IP': init.ip ?? '203.0.113.7',
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    }),
    env
  );
}

const ask = (env: WorkerEnv, extra: Record<string, unknown> = {}, ip?: string, code?: string) =>
  call(env, '/api/gemini/v1/interactions', {
    method: 'POST',
    ip,
    code,
    body: { model: MODEL, input: '질문', ...extra },
  });

async function errorMessage(res: Response): Promise<string> {
  return ((await res.json()) as { error: { message: string } }).error.message;
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-25T03:00:00Z'), toFake: ['Date'] });
  storage = new MemoryStorage();
  upstream = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    upstream.push({
      url,
      method: init.method ?? 'GET',
      headers: new Headers(init.headers),
      body: init.body ? await new Response(init.body).text() : '',
    });
    return new Response('{"ok":true}', { headers: { 'Content-Type': 'application/json' } });
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('학교 프록시: 허용 기능 목록', () => {
  it('앱이 보내는 질의를 서버 키로 전달한다', async () => {
    const body = {
      model: MODEL,
      input: '질문',
      stream: true,
      store: false,
      previous_interaction_id: 'v1_abc',
      tools: [
        { type: 'file_search', file_search_store_names: [STORE], metadata_filter: 'category = "복무"' },
        { type: 'url_context' },
        { type: 'google_search' },
      ],
      response_format: { type: 'text', mime_type: 'application/json', schema: { type: 'object' } },
      generation_config: { thinking_level: 'medium', thinking_summaries: 'auto' },
    };
    const res = await ask(makeEnv(), body);
    expect(res.status).toBe(200);
    expect(upstream).toHaveLength(1);
    expect(upstream[0].url).toBe('https://generativelanguage.googleapis.com/v1/interactions');
    expect(upstream[0].headers.get('x-goog-api-key')).toBe('server-key');
    expect(JSON.parse(upstream[0].body)).toEqual(body);
  });

  it.each([
    ['GET', '/v1/fileSearchStores?pageSize=20&key=stolen', '/v1/fileSearchStores?pageSize=20'],
    ['GET', `/v1/${STORE}`, `/v1/${STORE}`],
    ['GET', `/v1/${STORE}/documents?pageToken=t`, `/v1/${STORE}/documents?pageToken=t`],
    ['GET', `/v1/${STORE}/media/m-1?alt=media`, `/v1/${STORE}/media/m-1?alt=media`],
  ])('교사의 읽기 요청은 전달한다: %s %s', async (method, path, expected) => {
    const res = await call(makeEnv(), `/api/gemini${path}`, { method });
    expect(res.status).toBe(200);
    expect(upstream[0].url).toBe(`https://generativelanguage.googleapis.com${expected}`);
  });

  it.each([
    ['POST', `/v1beta/models/${MODEL}:generateContent`],
    ['POST', '/v1beta/models/gemini-3-pro:streamGenerateContent'],
    ['POST', '/v1beta/models/veo-3:predictLongRunning'],
    ['POST', '/v1beta/cachedContents'],
    ['POST', '/upload/v1beta/files'],
    ['GET', '/v1beta/files'],
    ['GET', '/v1/interactions/v1_someone-else'],
    ['DELETE', `/v1/${STORE}`],
    ['PATCH', `/v1/${STORE}`],
    ['GET', `/v1/${STORE}/%2e%2e/%2e%2e/files`],
    ['GET', `/v1/${STORE}%2Fdocuments`],
  ])('목록에 없는 기능은 관리자도 쓸 수 없다: %s %s', async (method, path) => {
    const res = await call(makeEnv(), `/api/gemini${path}`, {
      method,
      code: 'admin-code',
      body: method === 'POST' ? { contents: [] } : undefined,
    });
    expect(res.status).toBe(403);
    expect(upstream).toHaveLength(0);
  });

  it.each([
    ['POST', '/v1/fileSearchStores'],
    ['POST', `/upload/v1/${STORE}:uploadToFileSearchStore`],
    ['DELETE', `/v1/${STORE}/documents/d1?force=true`],
  ])('서고 변경은 관리자만 할 수 있다: %s %s', async (method, path) => {
    const env = makeEnv();
    const body = method === 'POST' ? {} : undefined;
    expect((await call(env, `/api/gemini${path}`, { method, body })).status).toBe(403);
    expect(upstream).toHaveLength(0);
    expect((await call(env, `/api/gemini${path}`, { method, body, code: 'admin-code' })).status).toBe(200);
    expect(upstream).toHaveLength(1);
  });

  it.each([
    ['다른 모델', { model: 'gemini-3-pro' }],
    ['에이전트', { agent: 'deep-research' }],
    ['백그라운드 실행', { background: true }],
    ['코드 실행 도구', { tools: [{ type: 'code_execution' }] }],
    ['외부 서버 도구', { tools: [{ type: 'mcp_server', url: 'https://evil.example' }] }],
    ['잘못된 서고 이름', { tools: [{ type: 'file_search', file_search_store_names: ['files/x'] }] }],
    ['이미지 출력', { response_format: { type: 'image' } }],
    ['글자가 아닌 입력', { input: [{ type: 'video', uri: 'https://x' }] }],
    ['알 수 없는 생성 설정', { generation_config: { video_config: {} } }],
  ])('질의 본문에서 앱이 쓰지 않는 기능을 거부한다: %s', async (_name, extra) => {
    const res = await ask(makeEnv(), extra);
    expect(res.status).toBe(400);
    expect(upstream).toHaveLength(0);
  });

  it('너무 큰 질의를 거부한다', async () => {
    const res = await ask(makeEnv(), { input: 'a'.repeat(2 * 1024 * 1024) });
    expect(res.status).toBe(413);
    expect(upstream).toHaveLength(0);
  });
});

describe('학교 프록시: 횟수 제한', () => {
  it('코드를 반복해서 틀린 접속 주소는 맞는 코드도 잠시 거부한다', async () => {
    const env = makeEnv({ AUTH_FAILURE_LIMIT: '3' });
    for (let i = 0; i < 3; i += 1) {
      expect((await call(env, '/api/session/verify', { code: `wrong-${i}` })).status).toBe(401);
    }
    const blocked = await call(env, '/api/session/verify');
    expect(blocked.status).toBe(429);
    expect(((await blocked.json()) as { error: string }).error).toContain('학교 코드');
    expect((await call(env, '/api/session/verify', { ip: '198.51.100.9' })).status).toBe(200);

    vi.setSystemTime(Date.now() + 10 * 60_000);
    expect((await call(env, '/api/session/verify')).status).toBe(200);
  });

  it('같은 IPv6 /64 대역은 한 접속 주소로 센다', async () => {
    const env = makeEnv({ AUTH_FAILURE_LIMIT: '1' });
    await call(env, '/api/session/verify', { code: 'x', ip: '2001:db8:1:2::1' });
    expect((await call(env, '/api/session/verify', { ip: '2001:db8:1:2:ffff::9' })).status).toBe(429);
    expect((await call(env, '/api/session/verify', { ip: '2001:db8:1:3::1' })).status).toBe(200);
  });

  it('접속 주소별 1분 AI 질의 수를 제한하고 1분 뒤 풀어 준다', async () => {
    const env = makeEnv({ AI_PER_MINUTE_LIMIT: '2' });
    expect((await ask(env)).status).toBe(200);
    expect((await ask(env)).status).toBe(200);
    const limited = await ask(env);
    expect(limited.status).toBe(429);
    expect(await errorMessage(limited)).toMatch(/^\[학교 프록시\]/);
    expect(upstream).toHaveLength(2);
    expect((await ask(env, {}, '198.51.100.9')).status).toBe(200);

    vi.setSystemTime(Date.now() + 60_000);
    expect((await ask(env)).status).toBe(200);
  });

  it('학교 전체 하루 AI 질의 수를 제한하고 한국 시간 자정에 풀어 준다', async () => {
    const env = makeEnv({ AI_DAILY_LIMIT: '2' });
    expect((await ask(env, {}, '198.51.100.1')).status).toBe(200);
    expect((await ask(env, {}, '198.51.100.2', 'admin-code')).status).toBe(200);
    const limited = await ask(env, {}, '198.51.100.3');
    expect(limited.status).toBe(429);
    expect(await errorMessage(limited)).toContain('하루');
    expect(upstream).toHaveLength(2);

    vi.setSystemTime(new Date('2026-12-25T14:59:59Z'));
    expect((await ask(env)).status).toBe(429);
    vi.setSystemTime(new Date('2026-12-25T15:00:00Z'));
    expect((await ask(env)).status).toBe(200);
  });

  it('형식이 잘못되어 거부된 질의는 하루 횟수를 쓰지 않는다', async () => {
    const env = makeEnv({ AI_DAILY_LIMIT: '1' });
    expect((await ask(env, { model: 'gemini-3-pro' })).status).toBe(400);
    expect((await ask(env)).status).toBe(200);
  });

  it('AI가 아닌 요청도 접속 주소별 1분 횟수를 제한한다', async () => {
    const env = makeEnv({ REQUESTS_PER_MINUTE_LIMIT: '1' });
    expect((await call(env, '/api/gemini/v1/fileSearchStores')).status).toBe(200);
    expect((await call(env, '/api/gemini/v1/fileSearchStores')).status).toBe(429);
  });

  it('제한 설정이 숫자가 아니면 기본값을 쓴다', async () => {
    const env = makeEnv({ AI_DAILY_LIMIT: 'abc', AI_PER_MINUTE_LIMIT: '' });
    expect((await ask(env)).status).toBe(200);
  });

  it('횟수 저장소가 없거나 고장 나면 요청을 전달하지 않는다', async () => {
    expect((await ask(makeEnv({ USAGE_LIMITER: undefined }))).status).toBe(503);
    const broken = {
      idFromName: (n: string) => n,
      get: () => ({ fetch: async () => { throw new Error('down'); } }),
    };
    expect((await ask(makeEnv({ USAGE_LIMITER: broken }))).status).toBe(503);
    expect(upstream).toHaveLength(0);
  });

  it('지난 접속 주소 기록을 정리하고 오늘 횟수는 남긴다', async () => {
    const env = makeEnv({ AI_DAILY_LIMIT: '1' });
    await ask(env);
    await call(env, '/api/session/verify', { code: 'wrong' });
    expect(await storage.getAlarm()).not.toBeNull();
    vi.setSystemTime(Date.now() + 60 * 60_000);
    await new UsageLimiter({ storage }, env).alarm();
    expect([...(await storage.list()).keys()]).toEqual(['day']);
    expect((await ask(env)).status).toBe(429);
  });
});

describe('학교 프록시: 익명 질문 통계', () => {
  it('정해진 항목만 길이를 줄여 저장한다', async () => {
    let saved = '';
    const env = makeEnv({
      FAQ_ANALYTICS_KV: { get: async () => null, put: async (_k, v) => { saved = v; } },
    });
    const res = await call(env, '/api/analytics/event', {
      method: 'POST',
      body: { id: 'e1', createdAt: '2026-12-25T00:00:00Z', category: '복무', sanitizedQuestion: '가'.repeat(5000), verdict: 'MATCH', mode: 'school_only', extra: 'x' },
    });
    expect(res.status).toBe(200);
    const [event] = JSON.parse(saved) as Array<Record<string, string>>;
    expect(Object.keys(event).sort()).toEqual(['category', 'createdAt', 'id', 'mode', 'sanitizedQuestion', 'verdict']);
    expect(event.sanitizedQuestion).toHaveLength(1000);
  });
});
