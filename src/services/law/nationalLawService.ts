import type { NationalLawRef, TokenUsageMetrics } from '../../types/rulesQa';
import { extractInteractionOutputText } from '../gemini/citationParser';
import { createGeminiClient, extractUsageMetrics, GEMINI_MODEL } from '../gemini/geminiClient';
import { getActiveProxyConfig, isSchoolProxyActive } from '../gemini/proxyTransport';

export interface NationalLawCatalogItem {
  id: string;
  lawName: string;
  keywords: string[];
  publicUrl: string;
  summaryHint: string;
}

export const NATIONAL_LAW_CATALOG: NationalLawCatalogItem[] = [
  {
    id: 'elementary-secondary-education-act',
    lawName: '초·중등교육법 및 시행령',
    keywords: ['학업성적', '지필평가', '수행평가', '출결', '결석', '인정점', '학교운영위원회', '생활규정', '징계', '체험학습'],
    publicUrl: 'https://www.law.go.kr/법령/초·중등교육법',
    summaryHint: '학교운영위원회 심의, 학생 평가·출결 관리, 학교생활기록 작성 근거',
  },
  {
    id: 'state-public-officials-service-reg',
    lawName: '국가공무원 복무규정',
    keywords: ['경조사', '휴가', '병가', '연가', '복무', '조부모', '출산', '특별휴가', '근무시간', '공가'],
    publicUrl: 'https://www.law.go.kr/법령/국가공무원복무규정',
    summaryHint: '별표 2 경조사별 휴가일수(조부모·외조부모 사망 3일 등), 연가·병가·특별휴가 기준',
  },
  {
    id: 'official-travel-expense-reg',
    lawName: '공무원 여비 규정',
    keywords: ['출장', '여비', '관내', '관외', '일비', '식비', '숙박비', '운임', '공용차량'],
    publicUrl: 'https://www.law.go.kr/법령/공무원여비규정',
    summaryHint: '관내 출장(4시간 미만 1만원/이상 2만원, 공용차량 감액) 및 관외 출장 여비 지급 기준',
  },
  {
    id: 'educational-officials-act',
    lawName: '교육공무원법',
    keywords: ['41조', '연수', '방학', '겸직', '임용', '승진', '기간제', '교원'],
    publicUrl: 'https://www.law.go.kr/법령/교육공무원법',
    summaryHint: '제41조 연수기관 및 근무장소 외에서의 연수, 교원 복무·임용 근거',
  },
  {
    id: 'infectious-disease-control-act',
    lawName: '감염병의 예방 및 관리에 관한 법률',
    keywords: ['감염병', '법정감염병', '독감', '인플루엔자', '등교중지', '격리', '코로나', '병결'],
    publicUrl: 'https://www.law.go.kr/법령/감염병의예방및관리에관한법률',
    summaryHint: '법정감염병 등교중지 및 출석인정 결석·100% 인정점 연계 근거',
  },
  {
    id: 'school-violence-prevention-act',
    lawName: '학교폭력예방 및 대책에 관한 법률',
    keywords: ['학교폭력', '학폭', '전담기구', '분리조치', '피해학생', '가해학생', '심의위원회'],
    publicUrl: 'https://www.law.go.kr/법령/학교폭력예방및대책에관한법률',
    summaryHint: '학교폭력 사안 조사, 긴급조치, 학교장 자체해결 및 교육지원청 심의위원회 절차',
  },
];

export function selectRelevantNationalLaws(question: string): NationalLawCatalogItem[] {
  const q = question.toLowerCase();
  const matched = NATIONAL_LAW_CATALOG.filter((law) =>
    law.keywords.some((kw) => q.includes(kw.toLowerCase()))
  );
  if (matched.length > 0) return matched.slice(0, 2);
  return [NATIONAL_LAW_CATALOG[0]];
}

export function buildDemoNationalLawRefs(question: string): NationalLawRef[] {
  if (/경조사|휴가|복무/.test(question)) {
    return [
      {
        lawName: '국가공무원 복무규정',
        articleRef: '제20조 제1항 및 별표 2',
        effectiveDate: '2025-07-01',
        exactQuote:
          '경조사별 휴가일수표: 본인 결혼 5일, 배우자·본인 및 배우자의 부모 사망 5일, 본인 및 배우자의 조부모·외조부모 사망 3일.',
        hierarchyNote:
          '최상위 대통령령으로서 단위학교 복무 매뉴얼(2일)보다 우선 적용되며, 학교 규정 개정의 직접 법적 근거가 됩니다.',
        url: 'https://www.law.go.kr/법령/국가공무원복무규정',
      },
    ];
  }
  if (/인정점|병결|독감|감염병|지필평가/.test(question)) {
    return [
      {
        lawName: '감염병의 예방 및 관리에 관한 법률 · 초·중등교육법 시행령',
        articleRef: '감염병예방법 제42조 / 학교생활기록 작성 및 관리지침',
        effectiveDate: '2026-03-01',
        exactQuote:
          '법정감염병으로 학교장이 등교중지를 명한 경우 출석인정 결석으로 처리하며, 시도교육청 학업성적관리 시행지침에 따라 불이익이 없도록 100% 인정점을 부여한다.',
        hierarchyNote:
          '상위 법령 및 교육부 훈령에 따라 일반 질병 결석(80%)과 법정감염병 등교중지(100%)를 명확히 구분해야 합니다.',
        url: 'https://www.law.go.kr/법령/감염병의예방및관리에관한법률',
      },
    ];
  }
  if (/출장|여비/.test(question)) {
    return [
      {
        lawName: '공무원 여비 규정',
        articleRef: '제18조 (근무지 내 국내 출장 시의 여비)',
        effectiveDate: '2025-01-01',
        exactQuote:
          '근무지 내 국내 출장의 경우 출장 여행시간이 4시간 이상인 공무원에게는 2만원을 지급하고, 4시간 미만인 경우 1만원을 지급한다. 공용차량 이용 시 1만원을 감액한다.',
        hierarchyNote: '학교 자체 여비 기준은 공무원 여비 규정 한도 내에서 집행되어야 합니다.',
        url: 'https://www.law.go.kr/법령/공무원여비규정',
      },
    ];
  }
  return [
    {
      lawName: '초·중등교육법',
      articleRef: '제32조 (학교운영위원회 기능)',
      effectiveDate: '2025-03-01',
      exactQuote:
        '국·공립학교 학교운영위원회는 학교헌장 및 학칙의 제정·개정, 방과후 활동 및 교육과정 운영에 관한 사항을 심의한다.',
      hierarchyNote: '단위학교 규정 및 교육청 지침의 최상위 법률 근거입니다.',
      url: 'https://www.law.go.kr/법령/초·중등교육법',
    },
  ];
}

export interface NationalLawBranchResult {
  summaryText: string;
  sourceKind: 'drf_api' | 'gemini_web' | 'catalog_fallback';
  usage: TokenUsageMetrics;
}

/**
 * Fetches 3rd-tier National Law context (Branch C):
 * 1) If school proxy mode is active, tries /api/law/search (law.go.kr DRF Open API via Worker) first.
 * 2) Otherwise (or if DRF is disabled), uses Gemini url_context + google_search on law.go.kr public URLs.
 */
export async function fetchNationalLawContext(params: {
  apiKey: string;
  question: string;
}): Promise<NationalLawBranchResult> {
  const zeroUsage: TokenUsageMetrics = {
    inputTokens: 0,
    outputTokens: 0,
    cachedTokens: 0,
    thoughtTokens: 0,
    totalTokens: 0,
  };

  const targetLaws = selectRelevantNationalLaws(params.question);

  // Tier 1: Try official law.go.kr DRF proxy if running in School Proxy mode
  if (isSchoolProxyActive()) {
    const proxy = getActiveProxyConfig();
    try {
      const q = encodeURIComponent(targetLaws[0]?.lawName || params.question.slice(0, 30));
      const res = await fetch(`${proxy.proxyUrl}/api/law/search?query=${q}`, {
        headers: { 'X-School-Code': proxy.accessCode },
      });
      if (res.ok) {
        const data = (await res.json()) as {
          enabled?: boolean;
          laws?: Array<{
            lawName: string;
            effectiveDate?: string;
            promulgationNo?: string;
            detailUrl?: string;
            summary?: string;
          }>;
        };
        if (data.enabled && Array.isArray(data.laws) && data.laws.length > 0) {
          const text = data.laws
            .slice(0, 3)
            .map(
              (l, idx) =>
                `[국가법령정보센터 DRF ${idx + 1}] ${l.lawName} (시행일: ${l.effectiveDate || '최신'})\n링크: ${l.detailUrl || ''}\n요지: ${l.summary || ''}`
            )
            .join('\n\n');
          return { summaryText: text, sourceKind: 'drf_api', usage: zeroUsage };
        }
      }
    } catch {
      // Fall through to Gemini url_context + google_search below
    }
  }

  // Tier 2: Zero-Server Gemini url_context + google_search against law.go.kr
  try {
    const ai = createGeminiClient(params.apiKey);
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      store: false,
      input: `질문 "${params.question}"과 직접 관련된 대한민국 최상위 교육·공무원 법령 조항을 확인해 줘.
우선 확인 대상 법령:
${targetLaws.map((l, i) => `${i + 1}. ${l.lawName} (${l.publicUrl}) — ${l.summaryHint}`).join('\n')}

법령명, 정확한 조항 번호(제○조·별표), 시행일, 핵심 원문 문구와 학교 규정 대비 우선 적용 관계를 간결하게 정리해 줘.`,
      tools: [{ type: 'url_context' as const }, { type: 'google_search' as const }],
      generation_config: {
        thinking_level: 'minimal',
      },
    });

    const summaryText = extractInteractionOutputText(interaction);
    const usage = extractUsageMetrics(interaction);
    if (summaryText.trim()) {
      return { summaryText, sourceKind: 'gemini_web', usage };
    }
  } catch {
    // Fallback to built-in law catalog hint
  }

  const fallbackText = targetLaws
    .map((l) => `[참고 상위 법령] ${l.lawName} (${l.publicUrl}): ${l.summaryHint}`)
    .join('\n');
  return { summaryText: fallbackText, sourceKind: 'catalog_fallback', usage: zeroUsage };
}
