export interface WorkerEnv {
  GEMINI_API_KEY: string;
  ADMIN_ACCESS_CODE: string;
  TEACHER_ACCESS_CODE: string;
  SCHOOL_NAME?: string;
  DEFAULT_STORE_NAME?: string;
  ALLOWED_ORIGINS?: string;
  LAW_OC_ID?: string;
  FAQ_ANALYTICS_KV?: KVNamespace;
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

function resolveRole(code: string, env: WorkerEnv): 'admin' | 'teacher' | null {
  const trimmed = code.trim();
  if (!trimmed) return null;
  if (env.ADMIN_ACCESS_CODE && trimmed === env.ADMIN_ACCESS_CODE) return 'admin';
  if (env.TEACHER_ACCESS_CODE && trimmed === env.TEACHER_ACCESS_CODE) return 'teacher';
  return null;
}

function isMutationBlockedForTeacher(method: string, geminiSubPath: string): boolean {
  const upper = method.toUpperCase();
  if (upper === 'DELETE') return true;
  if (upper === 'POST' && /fileSearchStores/i.test(geminiSubPath) && !/interactions/i.test(geminiSubPath)) {
    return true;
  }
  return false;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const cors = buildCorsHeaders(request, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);
    const schoolCode = request.headers.get('X-School-Code') || '';
    const role = resolveRole(schoolCode, env);

    if (!role) {
      return jsonResponse(
        { ok: false, error: '유효하지 않은 학교 초대 코드입니다. 학교 담당자에게 코드를 확인해 주세요.' },
        401,
        cors
      );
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
      const next = [incoming, ...existing].slice(0, 500);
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

    // 4) Transparent Gemini API Proxy (/api/gemini/*) with RBAC enforcement
    if (url.pathname.startsWith('/api/gemini/')) {
      const subPath = url.pathname.replace(/^\/api\/gemini/, '');
      if (role === 'teacher' && isMutationBlockedForTeacher(request.method, subPath)) {
        return jsonResponse(
          { error: '일반 교사 권한에서는 규정집 서고 삭제·업로드가 제한됩니다.' },
          403,
          cors
        );
      }

      const upstreamUrl = `${GEMINI_UPSTREAM}${subPath}${url.search}`;
      const forwardHeaders = new Headers();
      const contentType = request.headers.get('Content-Type');
      if (contentType) forwardHeaders.set('Content-Type', contentType);
      forwardHeaders.set('x-goog-api-key', env.GEMINI_API_KEY);

      const upstreamRes = await fetch(upstreamUrl, {
        method: request.method,
        headers: forwardHeaders,
        body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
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
