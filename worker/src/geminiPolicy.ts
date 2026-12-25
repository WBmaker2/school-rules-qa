/**
 * 학교 공용 키로 대신 보낼 수 있는 Gemini 요청 목록.
 * 웹앱이 실제로 쓰는 기능만 적습니다. 새 기능을 앱에 추가하면 이 목록도 함께 고쳐야 합니다.
 */
export type Role = 'admin' | 'teacher';

export type RouteDecision =
  | { kind: 'ai' | 'plain'; pathAndQuery: string }
  | { kind: 'denied'; message: string };

export const MAX_AI_BODY_BYTES = 2 * 1024 * 1024;

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const VERSION = '/v1(?:beta)?';
const STORE = 'fileSearchStores/[\\w-]+';

const INTERACTIONS_PATH = new RegExp(`^${VERSION}/interactions$`);

const READ_PATHS = [
  `${VERSION}/fileSearchStores`,
  `${VERSION}/${STORE}`,
  `${VERSION}/${STORE}/documents`,
  `${VERSION}/${STORE}/media/[\\w.-]+`,
  `${VERSION}/${STORE}/(?:upload/)?operations/[\\w-]+`,
].map((p) => new RegExp(`^${p}$`));

const ADMIN_PATHS: Array<[string, RegExp]> = [
  ['POST', new RegExp(`^${VERSION}/fileSearchStores$`)],
  ['POST', new RegExp(`^/upload${VERSION}/${STORE}:uploadToFileSearchStore$`)],
  ['DELETE', new RegExp(`^${VERSION}/${STORE}/documents/[\\w-]+$`)],
];

const ALLOWED_QUERY = ['alt', 'force', 'pageSize', 'pageToken'];

export function routeGeminiRequest(
  method: string,
  path: string,
  query: URLSearchParams,
  role: Role
): RouteDecision {
  const kept = new URLSearchParams();
  for (const name of ALLOWED_QUERY) {
    const value = query.get(name);
    if (value !== null) kept.set(name, value);
  }
  const pathAndQuery = kept.size > 0 ? `${path}?${kept}` : path;

  if (method === 'POST' && INTERACTIONS_PATH.test(path)) return { kind: 'ai', pathAndQuery };
  if (method === 'GET' && READ_PATHS.some((p) => p.test(path))) return { kind: 'plain', pathAndQuery };
  if (ADMIN_PATHS.some(([m, p]) => m === method && p.test(path))) {
    return role === 'admin'
      ? { kind: 'plain', pathAndQuery }
      : { kind: 'denied', message: '일반 교사 권한에서는 규정집 서고 삭제·업로드가 제한됩니다.' };
  }
  return { kind: 'denied', message: '학교 공용 서버에서 허용하지 않는 기능입니다.' };
}

type Fields = Record<string, (value: unknown) => boolean>;

const isString = (v: unknown): boolean => typeof v === 'string';
const isBoolean = (v: unknown): boolean => typeof v === 'boolean';
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function matches(value: unknown, fields: Fields, required: string[] = []): boolean {
  return (
    isObject(value) &&
    required.every((name) => name in value) &&
    Object.entries(value).every(([name, v]) => Object.hasOwn(fields, name) && fields[name](v))
  );
}

const STORE_NAME = new RegExp(`^${STORE}$`);

function isAllowedTool(tool: unknown): boolean {
  if (!isObject(tool)) return false;
  if (tool.type === 'url_context' || tool.type === 'google_search') {
    return matches(tool, { type: isString });
  }
  return (
    tool.type === 'file_search' &&
    matches(
      tool,
      {
        type: isString,
        file_search_store_names: (v) =>
          Array.isArray(v) && v.length > 0 && v.every((s) => typeof s === 'string' && STORE_NAME.test(s)),
        metadata_filter: isString,
      },
      ['file_search_store_names']
    )
  );
}

/** 질의 본문이 웹앱이 보내는 모양인지 확인합니다. 모르는 항목이 하나라도 있으면 거부합니다. */
export function isAllowedInteraction(body: unknown, allowedModels: string | undefined): boolean {
  const models = (allowedModels || DEFAULT_MODEL).split(',').map((m) => m.trim());
  return matches(
    body,
    {
      model: (v) => typeof v === 'string' && models.includes(v),
      input: isString,
      stream: isBoolean,
      store: isBoolean,
      previous_interaction_id: isString,
      tools: (v) => Array.isArray(v) && v.length <= 3 && v.every(isAllowedTool),
      response_format: (v) =>
        matches(v, { type: (t) => t === 'text', mime_type: isString, schema: isObject }, ['type']),
      generation_config: (v) => matches(v, { thinking_level: isString, thinking_summaries: isString }),
    },
    ['model', 'input']
  );
}
