import { isAllowedInteraction, MAX_AI_BODY_BYTES, routeGeminiRequest, type Role } from './geminiPolicy';
import type { LimitCheck, LimitDecision, LimiterEnv, LimiterNamespace } from './usageLimiter';

export { UsageLimiter } from './usageLimiter';

export interface WorkerEnv extends LimiterEnv {
  GEMINI_API_KEY: string;
  ADMIN_ACCESS_CODE: string;
  TEACHER_ACCESS_CODE: string;
  SCHOOL_NAME?: string;
  DEFAULT_STORE_NAME?: string;
  ALLOWED_ORIGINS?: string;
  LAW_OC_ID?: string;
  FAQ_ANALYTICS_KV?: KVNamespace;
  /** 쉼표로 구분한 허용 모델. 비우면 웹앱 기본 모델만 허용합니다. */
  ALLOWED_MODELS?: string;
  USAGE_LIMITER?: LimiterNamespace;
}

interface KVNamespace {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

const GEMINI_UPSTREAM = 'https://generativelanguage.googleapis.com';
const ANALYTICS_KEY = 'school_faq_events_v1';

function buildCorsHeaders(request: Request, env: WorkerEnv): Record<string, string> {
  const origin = request.headers.get('Origin') || '';
  const allowedList = (env.ALLOWED_ORIGINS || '*')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const allowOrigin =
    allowedList.includes('*') || (origin && allowedList.includes(origin))
      ? origin || '*'
      : allowedList[0] || '*';

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-School-Code, x-goog-api-key, x-goog-api-client',
    'Access-Control-Max-Age': '86400',
  };
}

function jsonResponse(
  body: unknown,
  status: number,
  corsHeaders: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders,
    },
  });
}

async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

/** 응답 시간으로 코드를 추측하지 못하도록 해시의 모든 바이트를 비교합니다. */
async function matchesCode(code: string, expected: string | undefined): Promise<boolean> {
  if (!code || !expected) return false;
  const [a, b] = await Promise.all([sha256(code), sha256(expected)]);
  return a.reduce((diff, byte, i) => diff | (byte ^ b[i]), 0) === 0;
}

async function resolveRole(code: string, env: WorkerEnv): Promise<Role | null> {
  const trimmed = code.trim();
  if (await matchesCode(trimmed, env.ADMIN_ACCESS_CODE)) return 'admin';
  if (await matchesCode(trimmed, env.TEACHER_ACCESS_CODE)) return 'teacher';
  return null;
}

/** IPv6는 한 사용자가 /64 대역 전체를 쓰므로 앞 네 묶음만 구분합니다. */
function clientKey(request: Request): string {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.split('::');
  const groups = head ? head.split(':') : [];
  if (tail !== undefined) {
    const tailGroups = tail ? tail.split(':') : [];
    while (groups.length + tailGroups.length < 8) groups.push('0');
    groups.push(...tailGroups);
  }
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '').toLowerCase()).join(':');
}

const UNAVAILABLE = { status: 503, message: '횟수 제한 저장소에 연결하지 못했습니다. 학교 담당자에게 알려 주세요.' };

const DENIALS: Record<Exclude<LimitDecision, 'allowed'>, { status: number; message: string }> = {
  unauthorized: {
    status: 401,
    message: '유효하지 않은 학교 초대 코드입니다. 학교 담당자에게 코드를 확인해 주세요.',
  },
  auth_blocked: {
    status: 429,
    message: '학교 코드가 여러 번 틀려 이 네트워크의 접속을 잠시 막았습니다. 10분 뒤 다시 시도해 주세요.',
  },
  request_limit: { status: 429, message: '요청이 한꺼번에 몰렸습니다. 1분 뒤 다시 시도해 주세요.' },
  ai_minute_limit: { status: 429, message: 'AI 질의가 한꺼번에 몰렸습니다. 1분 뒤 다시 시도해 주세요.' },
  ai_daily_limit: {
    status: 429,
    message: '오늘 학교 전체 하루 AI 질의 횟수를 모두 사용했습니다. 내일 다시 이용해 주세요.',
  },
};

/** 허용되면 null, 아니면 거부 사유를 돌려줍니다. 횟수를 셀 수 없으면 비용을 막기 위해 거부합니다. */
async function checkLimit(
  env: WorkerEnv,
  check: LimitCheck
): Promise<{ status: number; message: string } | null> {
  if (!env.USAGE_LIMITER) return UNAVAILABLE;
  try {
    const stub = env.USAGE_LIMITER.get(env.USAGE_LIMITER.idFromName('school'));
    const res = await stub.fetch('https://limiter/check', { method: 'POST', body: JSON.stringify(check) });
    if (!res.ok) return UNAVAILABLE;
    const { decision } = (await res.json()) as { decision: LimitDecision };
    return decision === 'allowed' ? null : DENIALS[decision] ?? UNAVAILABLE;
  } catch {
    return UNAVAILABLE;
  }
}

/** Gemini SDK가 읽을 수 있는 오류 모양. 웹앱은 머리말을 보고 안내 문구를 그대로 보여 줍니다. */
function geminiError(status: number, message: string, cors: Record<string, string>): Response {
  return jsonResponse({ error: { code: status, message: `[학교 프록시] ${message}` } }, status, cors);
}

const FAQ_FIELDS: Record<string, number> = {
  id: 64,
  createdAt: 40,
  category: 40,
  sanitizedQuestion: 1000,
  verdict: 40,
  mode: 40,
};

function pickFaqEvent(incoming: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(FAQ_FIELDS).map(([name, max]) => {
      const value = incoming[name];
      return [name, typeof value === 'string' ? value.slice(0, max) : ''];
    })
  );
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const cors = buildCorsHeaders(request, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);
    const schoolCode = request.headers.get('X-School-Code') || '';
    const role = await resolveRole(schoolCode, env);
    const client = clientKey(request);
    const isGemini = url.pathname.startsWith('/api/gemini/');

    const denial = await checkLimit(env, { action: 'request', client, authorized: role !== null });

    if (denial || !role) {
      const { status, message } = denial ?? DENIALS.unauthorized;
      return isGemini
        ? geminiError(status, message, cors)
        : jsonResponse({ ok: false, error: message }, status, cors);
    }

    // 1) Session verification & role discovery
    if (url.pathname === '/api/session/verify' && request.method === 'GET') {
      return jsonResponse(
        {
          ok: true,
          schoolName: env.SCHOOL_NAME || '우리 학교',
          role,
          defaultStoreName: env.DEFAULT_STORE_NAME || null,
          lawApiEnabled: Boolean(env.LAW_OC_ID),
        },
        200,
        cors
      );
    }

    // 2) National Law Center (law.go.kr) DRF Open API relay
    if (url.pathname === '/api/law/search' && request.method === 'GET') {
      if (!env.LAW_OC_ID) {
        return jsonResponse({ enabled: false, laws: [] }, 200, cors);
      }
      const query = (url.searchParams.get('query') || '').trim();
      if (!query) {
        return jsonResponse({ enabled: true, laws: [] }, 200, cors);
      }

      const drfUrl = `https://www.law.go.kr/DRF/lawSearch.do?OC=${encodeURIComponent(env.LAW_OC_ID)}&target=law&type=JSON&query=${encodeURIComponent(query)}&display=5`;
      const upstream = await fetch(drfUrl);
      if (!upstream.ok) {
        return jsonResponse({ enabled: true, laws: [] }, 200, cors);
      }
      const raw = (await upstream.json().catch(() => ({}))) as {
        LawSearch?: { law?: Array<Record<string, string>> | Record<string, string> };
      };
      const rawList = raw?.LawSearch?.law;
      const arr = Array.isArray(rawList) ? rawList : rawList ? [rawList] : [];
      const laws = arr.slice(0, 5).map((item) => ({
        lawName: item['법령명한글'] || item['법령약칭명'] || query,
        effectiveDate: item['시행일자'] || '',
        promulgationNo: item['공포번호'] || '',
        detailUrl: item['법령상세링크']
          ? `https://www.law.go.kr${item['법령상세링크']}`
          : `https://www.law.go.kr/법령/${encodeURIComponent(item['법령명한글'] || query)}`,
        summary: `${item['소관부처명'] || ''} · ${item['법령구분명'] || ''} (공포일 ${item['공포일자'] || ''})`,
      }));
      return jsonResponse({ enabled: true, laws }, 200, cors);
    }

    // 3) Anonymous School FAQ Analytics (Cloudflare KV)
    if (url.pathname === '/api/analytics/event' && request.method === 'POST') {
      if (!env.FAQ_ANALYTICS_KV) {
        return jsonResponse({ ok: true, stored: false }, 200, cors);
      }
      const incoming = (await request.json().catch(() => null)) as Record<string, unknown> | null;
      if (!incoming || typeof incoming.sanitizedQuestion !== 'string') {
        return jsonResponse({ ok: false, error: 'Invalid event payload' }, 400, cors);
      }
      const existingRaw = await env.FAQ_ANALYTICS_KV.get(ANALYTICS_KEY);
      const existing = existingRaw ? (JSON.parse(existingRaw) as unknown[]) : [];
      const next = [pickFaqEvent(incoming), ...existing].slice(0, 500);
      await env.FAQ_ANALYTICS_KV.put(ANALYTICS_KEY, JSON.stringify(next));
      return jsonResponse({ ok: true, stored: true }, 200, cors);
    }

    if (url.pathname === '/api/analytics/top-faq' && request.method === 'GET') {
      if (!env.FAQ_ANALYTICS_KV) {
        return jsonResponse({ ok: true, events: [] }, 200, cors);
      }
      const raw = await env.FAQ_ANALYTICS_KV.get(ANALYTICS_KEY);
      const events = raw ? JSON.parse(raw) : [];
      return jsonResponse({ ok: true, events }, 200, cors);
    }

    // 4) Gemini API relay (/api/gemini/*): allow-listed features only
    if (isGemini) {
      const route = routeGeminiRequest(
        request.method,
        url.pathname.replace(/^\/api\/gemini/, ''),
        url.searchParams,
        role
      );
      if (route.kind === 'denied') return geminiError(403, route.message, cors);

      let body: BodyInit | null | undefined =
        request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body;

      if (route.kind === 'ai') {
        if (Number(request.headers.get('Content-Length')) > MAX_AI_BODY_BYTES) {
          return geminiError(413, '질의 내용이 너무 큽니다. 첨부한 공지를 줄여 주세요.', cors);
        }
        const raw = await request.text();
        if (new TextEncoder().encode(raw).length > MAX_AI_BODY_BYTES) {
          return geminiError(413, '질의 내용이 너무 큽니다. 첨부한 공지를 줄여 주세요.', cors);
        }
        let parsed: unknown;
        try {
          parsed = JSON.parse(raw);
        } catch {
          parsed = null;
        }
        if (!isAllowedInteraction(parsed, env.ALLOWED_MODELS)) {
          return geminiError(400, '학교 공용 서버에서 허용하지 않는 질의 형식입니다.', cors);
        }
        const limited = await checkLimit(env, { action: 'ai', client });
        if (limited) return geminiError(limited.status, limited.message, cors);
        // 검사한 내용과 보내는 내용이 같도록 다시 직렬화합니다.
        body = JSON.stringify(parsed);
      }

      const upstreamUrl = `${GEMINI_UPSTREAM}${route.pathAndQuery}`;
      const forwardHeaders = new Headers();
      const contentType = request.headers.get('Content-Type');
      if (contentType) forwardHeaders.set('Content-Type', contentType);
      forwardHeaders.set('x-goog-api-key', env.GEMINI_API_KEY);

      const upstreamRes = await fetch(upstreamUrl, {
        method: request.method,
        headers: forwardHeaders,
        body,
      });

      const responseHeaders = new Headers(upstreamRes.headers);
      for (const [k, v] of Object.entries(cors)) {
        responseHeaders.set(k, v);
      }

      return new Response(upstreamRes.body, {
        status: upstreamRes.status,
        headers: responseHeaders,
      });
    }

    return jsonResponse({ error: 'Not Found' }, 404, cors);
  },
};
