import {
  parseRevisionDraft,
  revisionDraftJsonSchema,
} from '../../schemas/qaSchemas';
import type { ChatMessage, RevisionDraft } from '../../types/rulesQa';
import { extractInteractionOutputText } from './citationParser';
import { createGeminiClient, delayMs, GEMINI_MODEL, withRateLimitRetry } from './geminiClient';
import { isSchoolProxyActive } from './proxyTransport';

export function buildDemoRevisionDraft(
  message: ChatMessage,
  schoolName: string
): RevisionDraft {
  const answer = message.answer;
  const firstRule = answer?.schoolRuleRefs[0];
  const firstNotice = answer?.officeNoticeRefs[0];

  const isServiceRule = /경조사|휴가|복무/.test(message.question);

  if (isServiceRule) {
    return {
      regulationName: `${schoolName} 교직원 복무 매뉴얼`,
      committeeName: '교직원 협의회 및 내부결재',
      effectiveDateProposal: '개정 결재일로부터 즉시 시행',
      summaryReason:
        '국가공무원 복무규정 및 경상북도교육청 최신 복무 지침에 따라 조부모·외조부모 사망 경조사 휴가 일수를 현행화함.',
      rows: [
        {
          articleRef: firstRule?.articleRef || '제8조 제1항 별표 1',
          currentClause:
            firstRule?.exactQuote ||
            '경조사별 휴가일수: 본인 결혼 5일, 배우자·본인 및 배우자의 부모 사망 5일, 조부모·외조부모 사망 2일.',
          proposedClause:
            '경조사별 휴가일수: 본인 결혼 5일, 배우자·본인 및 배우자의 부모 사망 5일, 조부모·외조부모 사망 3일.',
          revisionReason:
            '상위 법령(국가공무원 복무규정 별표 2) 개정에 따른 경조사 휴가 일수 확대 반영(2일 → 3일)',
          basisNotice:
            firstNotice?.noticeTitle || '경상북도교육청 교원 복무규정 개정 안내',
        },
      ],
      generatedAt: new Date().toISOString(),
      isDemo: true,
    };
  }

  return {
    regulationName: `${schoolName} 학업성적관리규정`,
    committeeName: '학업성적관리위원회 심의',
    effectiveDateProposal: '2026학년도 1학기부터 적용',
    summaryReason:
      '경상북도교육청 학업성적관리 시행지침 개정 사항을 반영하여 법정감염병 등교중지 학생의 지필평가 인정점 기준(100%)을 명확히 신설함.',
    rows: [
      {
        articleRef: firstRule?.articleRef || '제14조 제2항 제1호',
        currentClause:
          firstRule?.exactQuote ||
          '질병으로 인하여 지필평가에 결시한 학생이 의사의 진단서 또는 소견서를 결시일로부터 5일 이내에 제출한 경우, 해당 학기 내 동일 과목 지필평가 성적의 80%를 인정점으로 부여한다.',
        proposedClause:
          '① 일반 질병으로 인하여 지필평가에 결시한 학생이 의사의 진단서 또는 진료확인서를 결시일로부터 5일 이내에 제출한 경우 기준 성적의 80%를 인정점으로 부여한다.\n② 다만, 감염병예방법상 법정감염병(인플루엔자 등)으로 학교장이 등교중지를 명하여 출석인정 결석으로 처리된 경우에는 기준 성적의 100%를 인정점으로 부여한다.',
        revisionReason:
          '일반 질병 결시(80%)와 법정감염병 등교중지 출석인정 결석(100%)의 인정점 산출 기준을 조문에 명문화하여 행정 혼선 방지',
        basisNotice:
          firstNotice?.noticeTitle || '경상북도교육청 학업성적관리 시행지침 개정 안내',
      },
    ],
    generatedAt: new Date().toISOString(),
    isDemo: true,
  };
}

export async function generateRevisionDraft(params: {
  apiKey: string;
  schoolName: string;
  message: ChatMessage;
}): Promise<RevisionDraft> {
  if ((!params.apiKey.trim() && !isSchoolProxyActive()) || params.message.isDemoResponse) {
    await delayMs(320);
    return buildDemoRevisionDraft(params.message, params.schoolName);
  }

  const ai = createGeminiClient(params.apiKey);
  const answer = params.message.answer;
  if (!answer) {
    throw new Error('신·구조문대비표를 생성할 교차 검증 결과가 없습니다.');
  }

  const prompt = `당신은 한국 학교의 규정 정비를 지원하는 행정·교무 전문가입니다.
아래 교차 검증 결과를 바탕으로 학교 위원회(학업성적관리위원회/학교운영위원회 등) 심의에 바로 제출할 수 있는 「신·구조문대비표」 개정(안)을 JSON 스키마에 맞춰 작성해 주세요.

[작성 원칙]
1. 현행 조문(currentClause)은 아래 확인된 학교 규정 원문(exactQuote)을 최대한 그대로 유지하세요. 신설 조항은 "<신 설>"로 표기하세요.
2. 개정(안)(proposedClause)은 교육청 최신 공지의 변경 사항·시행일·예외 기준을 명확한 법령 조문체("~한다", "다만, ~의 경우에는 ~한다")로 작성하세요.
3. 개정 사유(revisionReason)와 근거 공지(basisNotice)를 구체적으로 명시하세요.

[기관명] ${params.schoolName}
[원래 질의] ${params.message.question}
[충돌/주의 요약] ${answer.conflictDetail || answer.summaryAnswer}
[학교 규정 근거]
${JSON.stringify(answer.schoolRuleRefs, null, 2)}
[교육청 공지 근거]
${JSON.stringify(answer.officeNoticeRefs, null, 2)}`;

  const { result: interaction } = await withRateLimitRetry(() =>
    ai.interactions.create({
      model: GEMINI_MODEL,
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: revisionDraftJsonSchema as unknown as Record<string, unknown>,
      },
      generation_config: {
        thinking_level: 'medium',
      },
    })
  );

  const parsed = parseRevisionDraft(extractInteractionOutputText(interaction), false);
  if (parsed.rows.length === 0) {
    return buildDemoRevisionDraft(params.message, params.schoolName);
  }
  return parsed;
}
