import {
  committeePacketJsonSchema,
  noticeLetterJsonSchema,
  parseCommitteePacketDraft,
  parseNoticeLetterDraft,
} from '../../schemas/qaSchemas';
import type {
  AdminDocType,
  ChatMessage,
  CommitteePacketDraft,
  NoticeLetterDraft,
  RegulationAuditReport,
  RevisionDraft,
} from '../../types/rulesQa';
import { extractInteractionOutputText } from './citationParser';
import { createGeminiClient, delayMs, GEMINI_MODEL, withRateLimitRetry } from './geminiClient';

export interface AdminDocSourceContext {
  schoolName: string;
  activeMessage?: ChatMessage | null;
  latestAudit?: RegulationAuditReport | null;
  revisionDraft?: RevisionDraft | null;
}

export function buildDemoCommitteePacket(ctx: AdminDocSourceContext): CommitteePacketDraft {
  const school = ctx.schoolName || '우리 학교';
  const titleBase =
    ctx.revisionDraft?.regulationName ||
    (ctx.activeMessage?.question ? `${school} 학업성적관리규정` : `${school} 학업성적·복무 규정`);

  return {
    docType: 'committee_agenda',
    agendaNumber: '제2026-1호',
    committeeName: ctx.revisionDraft?.committeeName || '학업성적관리위원회',
    title: `${titleBase} 일부개정(안) 심의`,
    meetingDate: '2026년 3월 ○일(○) 15:30',
    meetingPlace: `${school} 본관 2층 회의실`,
    proposalReason:
      ctx.revisionDraft?.summaryReason ||
      ctx.latestAudit?.overallSummary ||
      '교육청 2026학년도 최신 시행지침 및 상위 법령 개정 사항(법정감염병 100% 인정점, 경조사 휴가 일수 확대 등)을 단위학교 규정에 적기 반영하고자 함.',
    keyPoints:
      ctx.revisionDraft?.rows.map((r) => `[${r.articleRef}] ${r.revisionReason}`) ?? [
        '[제14조 제2항] 법정감염병 등교중지 학생 지필평가 인정점 100% 단서 신설',
        '[제8조 별표 1] 조부모·외조부모 사망 경조사 휴가 2일 → 3일 현행화',
      ],
    resolutionText: '제출된 「일부개정(안) 신·구조문대비표」를 원안대로 심의·의결함.',
    minutesSummary:
      '간사가 교육청 최신 지침 변경 배경 및 신·구조문대비표 주요 내용을 설명하였으며, 참석 위원 질의·검토 결과 상위 지침과의 정합성이 확인되어 출석 위원 전원 찬성으로 원안 가결함.',
    memberRoles: ['위원장 (교감)', '간사 (교무부장)', '위원 (연구부장)', '위원 (교과대표)', '위원 (교과대표)'],
    generatedAt: new Date().toISOString(),
    isDemo: true,
  };
}

export function buildDemoNoticeLetter(
  ctx: AdminDocSourceContext,
  docType: 'parent_letter' | 'staff_notice'
): NoticeLetterDraft {
  const school = ctx.schoolName || '우리 학교';
  if (docType === 'staff_notice') {
    return {
      docType: 'staff_notice',
      issueNumber: '교무기획부-2026-1호',
      title: `${school} 2026학년도 규정 개정 및 교육청 지침 변경 전달연수 안내`,
      recipientLabel: '전 교직원 선생님께',
      greeting:
        '새 학기 교육활동과 학사 업무에 노고가 많으십니다. 2026학년도 교육청 최신 시행지침과 본교 규정 대조 결과, 현장에서 즉시 유의해야 할 변경 사항을 안내드립니다.',
      effectiveDate: '2026년 3월 1일부터 즉시 적용',
      highlights: [
        {
          heading: '1. 법정감염병 등교중지 학생 지필평가 인정점 (100% 적용)',
          detail:
            '독감·코로나 등 감염병예방법상 법정감염병으로 학교장이 등교중지를 명한 경우, 일반 병결(80%)이 아닌 "출석인정 결석"으로 나이스 입력하고 인정점 100%를 부여합니다.',
        },
        {
          heading: '2. 조부모·외조부모 사망 경조사 휴가 확대 (2일 → 3일)',
          detail:
            '국가공무원 복무규정 별표 2 개정에 따라 나이스 [복무]-[개인근무상황신청] 시 3일 상신이 가능합니다(토·공휴일 제외).',
        },
      ],
      qaItems: [
        {
          question: '진단서 제출 기한은 언제까지인가요?',
          answer: '결시일로부터 5일 이내에 질병명과 등교중지(격리) 기간이 명시된 의사 진단서 또는 진료확인서를 제출해야 합니다.',
        },
        {
          question: '증빙서류 보관은 어떻게 하나요?',
          answer: '나이스 결재 첨부 및 내부결재 사유서 원본을 학업성적관리위원회 심의록과 함께 5년간 보존합니다.',
        },
      ],
      contactDepartment: '교무기획부 성적계 · 복무담당',
      closingNote: '붙임 신·구조문대비표 및 규정집 전문은 학교 업무포털 자료실에서 확인하실 수 있습니다.',
      generatedAt: new Date().toISOString(),
      isDemo: true,
    };
  }

  return {
    docType: 'parent_letter',
    issueNumber: '가정통신문 제2026-1호',
    title: '2026학년도 지필평가 결시생 인정점 및 출결 처리 기준 안내',
    recipientLabel: '학부모님께',
    greeting:
      `안녕하십니까? 항상 ${school} 교육활동에 깊은 관심과 따뜻한 협조를 보내주시는 학부모님께 진심으로 감사드립니다. 2026학년도 교육청 시행지침 개정에 따라 변경된 평가·출결 안내 사항을 전해드립니다.`,
    effectiveDate: '2026년 3월 1일 시행',
    highlights: [
      {
        heading: '1. 법정감염병 등교중지 시 지필평가 인정점 100% 보장',
        detail:
          '독감(인플루엔자) 등 법정감염병으로 의사의 진단을 받아 학교장 등교중지 조치를 받은 경우, 출석인정 결석으로 처리되며 지필평가 인정점은 100%가 부여됩니다.',
      },
      {
        heading: '2. 일반 질병 결시(80% 인정점) 증빙서류 제출 안내',
        detail:
          '일반 질병으로 지필평가에 응시하지 못한 경우 결시일로부터 5일 이내에 의사 진단서 또는 진료확인서를 담임교사에게 제출해 주셔야 합니다.',
      },
    ],
    qaItems: [
      {
        question: '약봉투나 처방전만으로도 인정점을 받을 수 있나요?',
        answer: '아니요. 질병명과 진료 일자(격리 기간)가 확인되는 의사의 진단서 또는 진료확인서를 제출해 주셔야 합니다.',
      },
    ],
    contactDepartment: `${school} 교무기획부`,
    closingNote: `기타 궁금하신 사항은 담임교사 또는 ${school} 교무기획부로 언제든지 문의해 주시기 바랍니다.`,
    generatedAt: new Date().toISOString(),
    isDemo: true,
  };
}

function summarizeSourceContext(ctx: AdminDocSourceContext): string {
  const parts: string[] = [`[학교명] ${ctx.schoolName}`];
  if (ctx.revisionDraft) {
    parts.push(`[신·구조문대비표]\n${JSON.stringify(ctx.revisionDraft, null, 2)}`);
  }
  if (ctx.activeMessage?.answer) {
    parts.push(
      `[최근 Q&A 검증 결과]\n질의: ${ctx.activeMessage.question}\n결론: ${ctx.activeMessage.answer.summaryAnswer}\n상충: ${ctx.activeMessage.answer.conflictDetail || '없음'}`
    );
  }
  if (ctx.latestAudit) {
    parts.push(
      `[일괄 감사 총평]\n${ctx.latestAudit.overallSummary}\n항목: ${ctx.latestAudit.findings
        .filter((f) => f.severity !== 'ALIGNED')
        .map((f) => `${f.regulationDocName} ${f.articleRef}: ${f.gapSummary}`)
        .join(' / ')}`
    );
  }
  return parts.join('\n\n');
}

export async function generateAdminDocumentDraft(params: {
  apiKey: string;
  hasActiveCredential: boolean;
  docType: AdminDocType;
  context: AdminDocSourceContext;
}): Promise<CommitteePacketDraft | NoticeLetterDraft> {
  if (!params.hasActiveCredential) {
    await delayMs(260);
    if (params.docType === 'committee_agenda') {
      return buildDemoCommitteePacket(params.context);
    }
    return buildDemoNoticeLetter(params.context, params.docType);
  }

  const ai = createGeminiClient(params.apiKey);
  const ctxSummary = summarizeSourceContext(params.context);

  if (params.docType === 'committee_agenda') {
    const { result: interaction } = await withRateLimitRetry(() =>
      ai.interactions.create({
        model: GEMINI_MODEL,
        store: false,
        input: `당신은 한국 학교 위원회(학업성적관리위원회·학교운영위원회) 실무 간사입니다.
아래 근거 자료를 바탕으로 즉시 결재·회의에 활용할 수 있는 「심의 안건지 및 회의록 초안」을 JSON 스키마에 맞춰 작성해 주세요.

${ctxSummary}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: committeePacketJsonSchema as unknown as Record<string, unknown>,
        },
        generation_config: { thinking_level: 'medium' },
      })
    );
    return parseCommitteePacketDraft(extractInteractionOutputText(interaction), false);
  }

  const targetAudience =
    params.docType === 'parent_letter'
      ? '학부모가 이해하기 쉬운 정중하고 친절한 가정통신문 문체'
      : '교직원에게 나이스·K-에듀파인 실무 처리 기준을 명쾌하게 전달하는 연수 안내문 문체';

  const { result: interaction } = await withRateLimitRetry(() =>
    ai.interactions.create({
      model: GEMINI_MODEL,
      store: false,
      input: `당신은 한국 학교 교무기획부 담당 교사입니다.
아래 근거 자료를 바탕으로 ${targetAudience}로 안내문을 JSON 스키마에 맞춰 작성해 주세요.

${ctxSummary}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: noticeLetterJsonSchema as unknown as Record<string, unknown>,
      },
      generation_config: { thinking_level: 'medium' },
    })
  );

  return parseNoticeLetterDraft(extractInteractionOutputText(interaction), params.docType, false);
}
