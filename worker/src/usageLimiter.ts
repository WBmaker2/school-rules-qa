/**
 * 학교 프록시의 횟수 제한 저장소(Durable Object).
 *
 * 학교당 인스턴스 하나만 쓰므로 여러 지역에서 동시에 들어온 요청도 한곳에서 정확히 셉니다.
 * 저장하는 값은 접속 주소별 짧은 횟수와 오늘 AI 질의 수뿐이며, 지난 기록은 자동으로 지웁니다.
 */
export interface LimiterEnv {
  /** 같은 접속 주소에서 10분 동안 허용하는 학교 코드 오류 횟수 */
  AUTH_FAILURE_LIMIT?: string;
  /** 같은 접속 주소에서 1분 동안 허용하는 전체 요청 수 */
  REQUESTS_PER_MINUTE_LIMIT?: string;
  /** 같은 접속 주소에서 1분 동안 허용하는 AI 질의 수 */
  AI_PER_MINUTE_LIMIT?: string;
  /** 학교 전체가 하루(한국 시간) 동안 쓸 수 있는 AI 질의 수 */
  AI_DAILY_LIMIT?: string;
}

export interface LimiterStorage {
  get<T>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
  delete(keys: string[]): Promise<number>;
  list<T>(): Promise<Map<string, T>>;
  getAlarm(): Promise<number | null>;
  setAlarm(scheduledTime: number): Promise<void>;
}

export interface LimiterNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): { fetch(url: string, init?: RequestInit): Promise<Response> };
}

export type LimitCheck =
  | { action: 'request'; client: string; authorized: boolean }
  | { action: 'ai'; client: string };

export type LimitDecision =
  | 'allowed'
  | 'unauthorized'
  | 'auth_blocked'
  | 'request_limit'
  | 'ai_minute_limit'
  | 'ai_daily_limit';

interface Counter {
  count: number;
  expiresAt: number;
}

const MINUTE_MS = 60_000;
const AUTH_WINDOW_MS = 10 * MINUTE_MS;
const DAY_MS = 24 * 60 * MINUTE_MS;
const KST_OFFSET_MS = 9 * 60 * MINUTE_MS;
const CLEANUP_INTERVAL_MS = 60 * MINUTE_MS;

function readLimit(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function nextKstMidnight(now: number): number {
  return (Math.floor((now + KST_OFFSET_MS) / DAY_MS) + 1) * DAY_MS - KST_OFFSET_MS;
}

export class UsageLimiter {
  private readonly storage: LimiterStorage;
  private readonly limits: { authFailure: number; request: number; aiMinute: number; aiDaily: number };

  constructor(state: { storage: LimiterStorage }, env: LimiterEnv) {
    this.storage = state.storage;
    this.limits = {
      authFailure: readLimit(env.AUTH_FAILURE_LIMIT, 30),
      request: readLimit(env.REQUESTS_PER_MINUTE_LIMIT, 240),
      aiMinute: readLimit(env.AI_PER_MINUTE_LIMIT, 60),
      aiDaily: readLimit(env.AI_DAILY_LIMIT, 1000),
    };
  }

  async fetch(request: Request): Promise<Response> {
    const check = (await request.json()) as LimitCheck;
    const decision =
      check.action === 'ai'
        ? await this.admitAi(check.client)
        : await this.admitRequest(check.client, check.authorized);
    return Response.json({ decision });
  }

  async alarm(): Promise<void> {
    const now = Date.now();
    const counters = await this.storage.list<Counter>();
    const expired = [...counters].filter(([, c]) => c.expiresAt <= now).map(([key]) => key);
    // Durable Object 저장소는 한 번에 128개까지만 지울 수 있습니다.
    for (let i = 0; i < expired.length; i += 128) {
      await this.storage.delete(expired.slice(i, i + 128));
    }
    if (counters.size > expired.length) {
      await this.storage.setAlarm(now + CLEANUP_INTERVAL_MS);
    }
  }

  private async admitRequest(client: string, authorized: boolean): Promise<LimitDecision> {
    const now = Date.now();
    const failureKey = `auth:${client}`;
    const failures = await this.read(failureKey, now, now + AUTH_WINDOW_MS);
    // 차단 중에는 맞는 코드인지도 알려 주지 않아야 코드 추측을 막을 수 있습니다.
    if (failures.count >= this.limits.authFailure) return 'auth_blocked';
    if (!authorized) {
      await this.increment(failureKey, failures);
      return 'unauthorized';
    }

    const requestKey = `req:${client}`;
    const requests = await this.read(requestKey, now, now + MINUTE_MS);
    if (requests.count >= this.limits.request) return 'request_limit';
    await this.increment(requestKey, requests);
    return 'allowed';
  }

  private async admitAi(client: string): Promise<LimitDecision> {
    const now = Date.now();
    const minuteKey = `ai:${client}`;
    const daily = await this.read('day', now, nextKstMidnight(now));
    if (daily.count >= this.limits.aiDaily) return 'ai_daily_limit';
    const minute = await this.read(minuteKey, now, now + MINUTE_MS);
    if (minute.count >= this.limits.aiMinute) return 'ai_minute_limit';
    await this.increment('day', daily);
    await this.increment(minuteKey, minute);
    return 'allowed';
  }

  private async read(key: string, now: number, expiresAt: number): Promise<Counter> {
    const saved = await this.storage.get<Counter>(key);
    return saved && saved.expiresAt > now ? saved : { count: 0, expiresAt };
  }

  private async increment(key: string, counter: Counter): Promise<void> {
    await this.storage.put(key, { ...counter, count: counter.count + 1 });
    if ((await this.storage.getAlarm()) === null) {
      await this.storage.setAlarm(Date.now() + CLEANUP_INTERVAL_MS);
    }
  }
}
