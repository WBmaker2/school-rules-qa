import { z } from 'zod';
import type {
  AuditFindingItem,
  BranchASchoolRuleExtract,
  CommitteePacketDraft,
  CrossCheckAnswer,
  NoticeLetterDraft,
  RegulationAuditReport,
  RegulationDiffItem,
  RegulationVersionDiffReport,
  RevisionDraft,
  SchoolOnboardingPack,
  WorkspaceBackupPayload,
} from '../types/rulesQa';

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
  nationalLawRefs: z
    .array(
      z.object({
        lawName: z.string(),
        articleRef: z.string(),
        effectiveDate: z.string().nullable().optional(),
        exactQuote: z.string(),
        hierarchyNote: z.string(),
        url: z.string().optional(),
      })
    )
    .optional()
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

export const RevisionDraftZod = z.object({
  regulationName: z.string().default('학교 규정 개정(안)'),
  committeeName: z.string().default('학업성적관리위원회 / 학교운영위원회'),
  effectiveDateProposal: z.string().default('심의·공포 즉시 시행'),
  summaryReason: z.string().default('교육청 최신 지침 및 상위 법령 개정 사항 반영'),
  rows: z
    .array(
      z.object({
        articleRef: z.string(),
        currentClause: z.string(),
        proposedClause: z.string(),
        revisionReason: z.string(),
        basisNotice: z.string().default('교육청 최신 공지'),
      })
    )
    .default([]),
});

export const SchoolOnboardingPackZod = z.object({
  schemaVersion: z.literal('1.0'),
  packName: z.string().min(1),
  regionName: z.string().default('경상북도교육청'),
  schoolName: z.string().default('우리 학교'),
  exportedAt: z.string(),
  notices: z
    .array(
      z.object({
        url: z.string(),
        label: z.string(),
        selected: z.boolean().optional(),
        fallbackText: z.string().optional(),
      })
    )
    .default([]),
  presetQuestions: z
    .array(
      z.object({
        category: z.string(),
        text: z.string().min(1),
      })
    )
    .default([]),
});

export const AuditFindingItemZod = z.object({
  id: z.string().optional(),
  severity: z.enum(['CONFLICT_CRITICAL', 'NOTICE_SUPERSEDES', 'ALIGNED']),
  regulationDocName: z.string().default('우리 학교 규정집'),
  articleRef: z.string().default('관련 조항 확인 필요'),
  currentClause: z.string().default(''),
  noticeTitle: z.string().default('교육청 최신 공지'),
  noticeUrl: z.string().optional(),
  effectiveDate: z.string().nullable().optional(),
  noticeRequirement: z.string().default(''),
  gapSummary: z.string().default(''),
  suggestedClause: z.string().default(''),
  revisionReason: z.string().default('교육청 최신 지침 반영'),
});

export const RegulationAuditRawZod = z.object({
  overallSummary: z.string().default('학교 규정집과 교육청 공지 일괄 대조 결과입니다.'),
  findings: z.array(AuditFindingItemZod).default([]),
});

export const WorkspaceBackupZod = z.object({
  schemaVersion: z.literal('1.0'),
  exportedAt: z.string(),
  schoolName: z.string().default('우리 학교'),
  settings: z
    .object({
      schoolName: z.string().default('우리 학교'),
      connectionMode: z.enum(['byok', 'school_proxy']).default('byok'),
      schoolProxyUrl: z.string().default(''),
      userRole: z.enum(['admin', 'teacher']).default('admin'),
      fileSearchStoreName: z.string().nullable().default(null),
      enableWebSearchFallback: z.boolean().default(false),
      enableNationalLawCheck: z.boolean().default(false),
      deepVerifyMode: z.boolean().default(false),
      hwpxApprovalMode: z.enum(['none', '3col', '4col']).default('3col'),
      hwpxIncludePageNumbers: z.boolean().default(true),
      customPresets: z
        .array(
          z.object({
            category: z.string(),
            text: z.string().min(1),
          })
        )
        .default([]),
    })
    .strip(),
  notices: z.array(z.any()).default([]),
  documentsMeta: z.array(z.any()).default([]),
  sessions: z.array(z.any()).default([]),
  auditReports: z.array(z.any()).default([]),
});

export const RegulationVersionDiffRawZod = z.object({
  overallSummary: z.string().default('전·후 학년도 규정집 변경 사항 비교 요약입니다.'),
  items: z
    .array(
      z.object({
        id: z.string().optional(),
        changeType: z.enum(['ADDED', 'MODIFIED', 'REMOVED']),
        articleRef: z.string().default('조항 미상'),
        oldClause: z.string().default(''),
        newClause: z.string().default(''),
        changeSummary: z.string().default(''),
        impactNote: z.string().default(''),
      })
    )
    .default([]),
});

export const CommitteePacketRawZod = z.object({
  agendaNumber: z.string().default('제2026-1호'),
  committeeName: z.string().default('학업성적관리위원회'),
  title: z.string().default('학교 규정 일부개정(안) 심의'),
  meetingDate: z.string().default('2026년 3월 중'),
  meetingPlace: z.string().default('본교 회의실'),
  proposalReason: z.string().default('교육청 최신 지침 반영을 위한 규정 정비'),
  keyPoints: z.array(z.string()).default([]),
  resolutionText: z.string().default('원안대로 심의·의결함.'),
  minutesSummary: z.string().default('안건 취지 설명 후 위원 전원 찬성으로 원안 가결함.'),
  memberRoles: z.array(z.string()).default(['위원장(교감)', '간사(교무부장)', '위원', '위원', '위원']),
});

export const NoticeLetterRawZod = z.object({
  issueNumber: z.string().default('제2026-1호'),
  title: z.string().default('2026학년도 학교 규정 개정 안내'),
  recipientLabel: z.string().default('학부모님께'),
  greeting: z.string().default('항상 본교 교육 활동에 관심과 성원을 보내주시는 학부모님께 감사드립니다.'),
  effectiveDate: z.string().default('2026년 3월 1일'),
  highlights: z
    .array(
      z.object({
        heading: z.string(),
        detail: z.string(),
      })
    )
    .default([]),
  qaItems: z
    .array(
      z.object({
        question: z.string(),
        answer: z.string(),
      })
    )
    .default([]),
  contactDepartment: z.string().default('교무기획부'),
  closingNote: z.string().default('자세한 사항은 학교 홈페이지 규정집 또는 담당 부서로 문의해 주시기 바랍니다.'),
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
    nationalLawRefs: {
      type: 'array',
      description: '상위 국가법령 근거 목록 (3단 법령 검증 시 작성, 없으면 빈 배열)',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['lawName', 'articleRef', 'effectiveDate', 'exactQuote', 'hierarchyNote'],
        properties: {
          lawName: { type: 'string' },
          articleRef: { type: 'string' },
          effectiveDate: { type: ['string', 'null'] },
          exactQuote: { type: 'string' },
          hierarchyNote: { type: 'string' },
          url: { type: 'string' },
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

export const revisionDraftJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'regulationName',
    'committeeName',
    'effectiveDateProposal',
    'summaryReason',
    'rows',
  ],
  properties: {
    regulationName: { type: 'string', description: '개정 대상 규정명 (예: 학업성적관리규정)' },
    committeeName: { type: 'string', description: '심의 기구명 (예: 학업성적관리위원회)' },
    effectiveDateProposal: { type: 'string', description: '권장 시행일 (예: 2026년 3월 1일)' },
    summaryReason: { type: 'string', description: '개정 취지 및 배경 1~2문장 요약' },
    rows: {
      type: 'array',
      description: '신·구조문대비표 행 목록',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['articleRef', 'currentClause', 'proposedClause', 'revisionReason', 'basisNotice'],
        properties: {
          articleRef: { type: 'string', description: '개정 대상 조항 (예: 제14조 제2항)' },
          currentClause: { type: 'string', description: '현행 학교 규정 조문 원문 (신설 시 <신 설>)' },
          proposedClause: { type: 'string', description: '개정(안) 조문 (변경·추가 부분 명확히 반영)' },
          revisionReason: { type: 'string', description: '구체적 개정 사유' },
          basisNotice: { type: 'string', description: '근거가 되는 교육청 공지명 또는 상위 법령' },
        },
      },
    },
  },
} as const;

export const regulationAuditJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['overallSummary', 'findings'],
  properties: {
    overallSummary: {
      type: 'string',
      description: '우리 학교 규정집과 교육청 최신 공지 전체 대조 결과에 대한 2~3문장 총평',
    },
    findings: {
      type: 'array',
      description: '발견된 규정·공지 대조 항목 목록 (상충·보완 필요 항목 우선)',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'severity',
          'regulationDocName',
          'articleRef',
          'currentClause',
          'noticeTitle',
          'effectiveDate',
          'noticeRequirement',
          'gapSummary',
          'suggestedClause',
          'revisionReason',
        ],
        properties: {
          severity: {
            type: 'string',
            enum: ['CONFLICT_CRITICAL', 'NOTICE_SUPERSEDES', 'ALIGNED'],
            description:
              'CONFLICT_CRITICAL(학교 규정과 직접 상충·개정 필수), NOTICE_SUPERSEDES(교육청 최신 예외/신설 지침 보완 권장), ALIGNED(상호 일치)',
          },
          regulationDocName: { type: 'string', description: '대상 학교 규정 문서명' },
          articleRef: { type: 'string', description: '대상 조항 번호 (신설 시 제○조 신설)' },
          currentClause: {
            type: 'string',
            description: '현행 학교 규정 원문 (신설 시 <신 설>)',
          },
          noticeTitle: { type: 'string', description: '근거 교육청 공지명' },
          effectiveDate: {
            type: ['string', 'null'],
            description: '교육청 공지 시행일 (미상 시 null)',
          },
          noticeRequirement: {
            type: 'string',
            description: '교육청 공지에서 요구하는 핵심 변경·지침 기준',
          },
          gapSummary: {
            type: 'string',
            description: '현행 학교 규정과 교육청 공지 간의 구체적 차이점',
          },
          suggestedClause: {
            type: 'string',
            description: '학교 규정 개정(안) 추천 조문 (법령 조문체)',
          },
          revisionReason: {
            type: 'string',
            description: '신·구조문대비표에 들어갈 개정 사유 요약',
          },
        },
      },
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

export function parseRevisionDraft(rawText: string, isDemo = false): RevisionDraft {
  try {
    const parsed = extractJsonObject(rawText);
    const result = RevisionDraftZod.safeParse(parsed);
    if (result.success) {
      return {
        ...result.data,
        generatedAt: new Date().toISOString(),
        isDemo,
      };
    }
  } catch {
    // Fallback below
  }

  return {
    regulationName: '학교 규정 개정(안)',
    committeeName: '관련 위원회 심의',
    effectiveDateProposal: '공포일로부터 시행',
    summaryReason: '교육청 최신 공지 사항 반영을 위한 조문 정비',
    rows: [],
    generatedAt: new Date().toISOString(),
    isDemo,
  };
}

export function parseRegulationAuditReport(params: {
  rawText: string;
  schoolName: string;
  targetDocNames: string[];
  targetNoticeLabels: string[];
  isDemo?: boolean;
}): RegulationAuditReport {
  const now = new Date().toISOString();
  const baseId = `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  try {
    const parsed = extractJsonObject(params.rawText);
    const result = RegulationAuditRawZod.safeParse(parsed);
    if (result.success) {
      const findings: AuditFindingItem[] = result.data.findings.map((item, idx) => ({
        ...item,
        id: item.id || `finding-${idx + 1}-${Math.random().toString(36).slice(2, 5)}`,
      }));
      return {
        id: baseId,
        schoolName: params.schoolName,
        createdAt: now,
        targetDocNames: params.targetDocNames,
        targetNoticeLabels: params.targetNoticeLabels,
        overallSummary: result.data.overallSummary,
        findings,
        isDemo: params.isDemo,
      };
    }
  } catch {
    // Fallback below
  }

  return {
    id: baseId,
    schoolName: params.schoolName,
    createdAt: now,
    targetDocNames: params.targetDocNames,
    targetNoticeLabels: params.targetNoticeLabels,
    overallSummary:
      params.rawText.trim().slice(0, 300) ||
      '규정집과 교육청 공지를 대조했으나 구조화된 상충 항목을 추출하지 못했습니다.',
    findings: [],
    isDemo: params.isDemo,
  };
}

export function validateOnboardingPack(raw: unknown): SchoolOnboardingPack {
  return SchoolOnboardingPackZod.parse(raw);
}

export const regulationVersionDiffJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['overallSummary', 'items'],
  properties: {
    overallSummary: { type: 'string', description: '전입·복직 교사용 학년도 간 규정 변화 2~3문장 총평' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['changeType', 'articleRef', 'oldClause', 'newClause', 'changeSummary', 'impactNote'],
        properties: {
          changeType: { type: 'string', enum: ['ADDED', 'MODIFIED', 'REMOVED'] },
          articleRef: { type: 'string' },
          oldClause: { type: 'string' },
          newClause: { type: 'string' },
          changeSummary: { type: 'string' },
          impactNote: { type: 'string' },
        },
      },
    },
  },
} as const;

export const committeePacketJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'agendaNumber',
    'committeeName',
    'title',
    'meetingDate',
    'meetingPlace',
    'proposalReason',
    'keyPoints',
    'resolutionText',
    'minutesSummary',
    'memberRoles',
  ],
  properties: {
    agendaNumber: { type: 'string' },
    committeeName: { type: 'string' },
    title: { type: 'string' },
    meetingDate: { type: 'string' },
    meetingPlace: { type: 'string' },
    proposalReason: { type: 'string' },
    keyPoints: { type: 'array', items: { type: 'string' } },
    resolutionText: { type: 'string' },
    minutesSummary: { type: 'string' },
    memberRoles: { type: 'array', items: { type: 'string' } },
  },
} as const;

export const noticeLetterJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'issueNumber',
    'title',
    'recipientLabel',
    'greeting',
    'effectiveDate',
    'highlights',
    'qaItems',
    'contactDepartment',
    'closingNote',
  ],
  properties: {
    issueNumber: { type: 'string' },
    title: { type: 'string' },
    recipientLabel: { type: 'string' },
    greeting: { type: 'string' },
    effectiveDate: { type: 'string' },
    highlights: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['heading', 'detail'],
        properties: {
          heading: { type: 'string' },
          detail: { type: 'string' },
        },
      },
    },
    qaItems: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['question', 'answer'],
        properties: {
          question: { type: 'string' },
          answer: { type: 'string' },
        },
      },
    },
    contactDepartment: { type: 'string' },
    closingNote: { type: 'string' },
  },
} as const;

export function parseRegulationVersionDiff(params: {
  rawText: string;
  schoolName: string;
  oldDocName: string;
  newDocName: string;
  isDemo?: boolean;
}): RegulationVersionDiffReport {
  const now = new Date().toISOString();
  const id = `diff-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  try {
    const parsed = extractJsonObject(params.rawText);
    const result = RegulationVersionDiffRawZod.safeParse(parsed);
    if (result.success) {
      const items: RegulationDiffItem[] = result.data.items.map((item, idx) => ({
        ...item,
        id: item.id || `diff-item-${idx + 1}`,
      }));
      return {
        id,
        schoolName: params.schoolName,
        oldDocName: params.oldDocName,
        newDocName: params.newDocName,
        createdAt: now,
        overallSummary: result.data.overallSummary,
        items,
        isDemo: params.isDemo,
      };
    }
  } catch {
    // fallback
  }
  return {
    id,
    schoolName: params.schoolName,
    oldDocName: params.oldDocName,
    newDocName: params.newDocName,
    createdAt: now,
    overallSummary: params.rawText.trim().slice(0, 300) || '규정집 비교 결과를 구조화하지 못했습니다.',
    items: [],
    isDemo: params.isDemo,
  };
}

export function parseCommitteePacketDraft(
  rawText: string,
  isDemo = false
): CommitteePacketDraft {
  try {
    const parsed = extractJsonObject(rawText);
    const result = CommitteePacketRawZod.safeParse(parsed);
    if (result.success) {
      return {
        docType: 'committee_agenda',
        ...result.data,
        generatedAt: new Date().toISOString(),
        isDemo,
      };
    }
  } catch {
    // fallback
  }
  return {
    docType: 'committee_agenda',
    ...CommitteePacketRawZod.parse({}),
    generatedAt: new Date().toISOString(),
    isDemo,
  };
}

export function parseNoticeLetterDraft(
  rawText: string,
  docType: 'parent_letter' | 'staff_notice',
  isDemo = false
): NoticeLetterDraft {
  try {
    const parsed = extractJsonObject(rawText);
    const result = NoticeLetterRawZod.safeParse(parsed);
    if (result.success) {
      return {
        docType,
        ...result.data,
        generatedAt: new Date().toISOString(),
        isDemo,
      };
    }
  } catch {
    // fallback
  }
  return {
    docType,
    ...NoticeLetterRawZod.parse({}),
    generatedAt: new Date().toISOString(),
    isDemo,
  };
}

export function validateWorkspaceBackup(raw: unknown): WorkspaceBackupPayload {
  return WorkspaceBackupZod.parse(raw) as WorkspaceBackupPayload;
}
