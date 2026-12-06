import { z } from 'zod';
import type { BranchASchoolRuleExtract, CrossCheckAnswer } from '../types/rulesQa';

export const BranchASchoolRuleExtractZod = z.object({
  found: z.boolean(),
  matchedArticles: z
    .array(
      z.object({
        docName: z.string().default('학교 규정집'),
        articleRef: z.string().default('조항 미상'),
        exactQuote: z.string().default(''),
        summary: z.string().default(''),
        pageNumber: z.number().nullable().optional(),
      })
    )
    .default([]),
  missingReason: z.string().nullable().optional(),
});

export const CrossCheckAnswerZod = z.object({
  verdict: z.enum([
    'MATCH',
    'NOTICE_SUPERSEDES',
    'CONFLICT_REVIEW_NEEDED',
    'INSUFFICIENT_DATA',
  ]),
  confidenceLevel: z.enum(['HIGH_GROUNDED', 'PARTIAL', 'UNVERIFIED']),
  summaryAnswer: z.string(),
  schoolRuleRefs: z
    .array(
      z.object({
        docName: z.string(),
        articleRef: z.string(),
        exactQuote: z.string(),
        interpretation: z.string(),
        pageNumber: z.number().optional(),
      })
    )
    .default([]),
  officeNoticeRefs: z
    .array(
      z.object({
        noticeTitle: z.string(),
        url: z.string(),
        effectiveDate: z.string().nullable().optional(),
        exactQuote: z.string(),
        keyChange: z.string(),
      })
    )
    .default([]),
  conflictDetail: z.string().nullable().default(null),
  actionChecklist: z
    .array(
      z.object({
        stepOrder: z.number(),
        task: z.string(),
        requiredForm: z.string().nullable().optional(),
        warningNote: z.string().nullable().optional(),
      })
    )
    .default([]),
  followUpQuestions: z.array(z.string()).default([]),
});

export const schoolRuleExtractJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['found', 'matchedArticles', 'missingReason'],
  properties: {
    found: {
      type: 'boolean',
      description: '업로드된 학교 규정집에서 질문과 직접 관련된 조항을 찾았는지 여부',
    },
    matchedArticles: {
      type: 'array',
      description: '추출된 학교 규정 조항 목록',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['docName', 'articleRef', 'exactQuote', 'summary', 'pageNumber'],
        properties: {
          docName: { type: 'string', description: '규정 문서명 (예: 2026_학업성적관리규정.pdf)' },
          articleRef: { type: 'string', description: '정확한 조항 번호 (예: 제12조 제2항 제1호)' },
          exactQuote: { type: 'string', description: '규정 원문에서 발췌한 정확한 문구' },
          summary: { type: 'string', description: '해당 조항의 실무 적용 요약' },
          pageNumber: {
            type: ['integer', 'null'],
            description: '확인 가능한 경우 페이지 번호, 불명확하면 null',
          },
        },
      },
    },
    missingReason: {
      type: ['string', 'null'],
      description: 'found가 false일 때 근거를 찾지 못한 이유',
    },
  },
} as const;

export const crossCheckAnswerJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'verdict',
    'confidenceLevel',
    'summaryAnswer',
    'schoolRuleRefs',
    'officeNoticeRefs',
    'conflictDetail',
    'actionChecklist',
    'followUpQuestions',
  ],
  properties: {
    verdict: {
      type: 'string',
      enum: ['MATCH', 'NOTICE_SUPERSEDES', 'CONFLICT_REVIEW_NEEDED', 'INSUFFICIENT_DATA'],
      description:
        'MATCH(규정·공지 일치), NOTICE_SUPERSEDES(교육청 최신 공지 우선 적용 주의), CONFLICT_REVIEW_NEEDED(규정 상충·개정 검토 필요), INSUFFICIENT_DATA(근거 자료 미확인)',
    },
    confidenceLevel: {
      type: 'string',
      enum: ['HIGH_GROUNDED', 'PARTIAL', 'UNVERIFIED'],
      description: '원문 근거 충족도',
    },
    summaryAnswer: {
      type: 'string',
      description:
        '신규 교사도 즉시 이해할 수 있는 핵심 결론 (3~5줄 요약, 인라인 각주 [규정1], [공지1] 표기 포함)',
    },
    schoolRuleRefs: {
      type: 'array',
      description: '우리 학교 규정 근거 목록',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['docName', 'articleRef', 'exactQuote', 'interpretation'],
        properties: {
          docName: { type: 'string' },
          articleRef: { type: 'string' },
          exactQuote: { type: 'string' },
          interpretation: { type: 'string' },
          pageNumber: { type: 'integer' },
        },
      },
    },
    officeNoticeRefs: {
      type: 'array',
      description: '교육청 공지 근거 목록',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['noticeTitle', 'url', 'effectiveDate', 'exactQuote', 'keyChange'],
        properties: {
          noticeTitle: { type: 'string' },
          url: { type: 'string' },
          effectiveDate: { type: ['string', 'null'] },
          exactQuote: { type: 'string' },
          keyChange: { type: 'string' },
        },
      },
    },
    conflictDetail: {
      type: ['string', 'null'],
      description: '학교 규정과 교육청 공지가 상충하거나 차이가 날 때 구체적 대조 설명 (없으면 null)',
    },
    actionChecklist: {
      type: 'array',
      description: '담당 교사가 즉시 실행할 행정 처리 절차 체크리스트',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['stepOrder', 'task', 'requiredForm', 'warningNote'],
        properties: {
          stepOrder: { type: 'integer' },
          task: { type: 'string' },
          requiredForm: { type: ['string', 'null'] },
          warningNote: { type: ['string', 'null'] },
        },
      },
    },
    followUpQuestions: {
      type: 'array',
      description: '맥락상 신규 교사가 이어서 물어볼 만한 후속 질문 2~3개',
      items: { type: 'string' },
    },
  },
} as const;

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new Error('응답에서 유효한 JSON 객체를 파싱할 수 없습니다.');
  }
}

export function parseBranchASchoolRuleExtract(rawText: string): BranchASchoolRuleExtract {
  try {
    const parsed = extractJsonObject(rawText);
    const result = BranchASchoolRuleExtractZod.safeParse(parsed);
    if (result.success) {
      return result.data;
    }
  } catch {
    // Fall back to safe unverified structure
  }
  return {
    found: false,
    matchedArticles: [],
    missingReason: rawText.trim()
      ? '규정집 응답을 구조화하지 못했습니다. 원문 텍스트를 참고해 주세요.'
      : '규정집에서 관련 조항을 찾지 못했습니다.',
  };
}

export function parseCrossCheckAnswer(rawText: string): CrossCheckAnswer {
  try {
    const parsed = extractJsonObject(rawText);
    const result = CrossCheckAnswerZod.safeParse(parsed);
    if (result.success) {
      return result.data;
    }
  } catch {
    // Fall back to safe structured answer preserving raw text
  }

  return {
    verdict: 'INSUFFICIENT_DATA',
    confidenceLevel: 'UNVERIFIED',
    summaryAnswer:
      rawText.trim() ||
      '제공된 학교 규정집 및 교육청 공지에서 직접적인 근거를 확인하지 못했습니다.',
    schoolRuleRefs: [],
    officeNoticeRefs: [],
    conflictDetail: null,
    actionChecklist: [],
    followUpQuestions: [],
  };
}
