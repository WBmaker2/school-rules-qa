import {
  parseRegulationAuditReport,
  regulationAuditJsonSchema,
} from '../../schemas/qaSchemas';
import type {
  AuditFindingItem,
  NoticeSource,
  RegulationAuditReport,
  RegulationDocument,
  RevisionComparisonRow,
  RevisionDraft,
  UrlContextCheckResult,
} from '../../types/rulesQa';
import {
  createGeminiClient,
  delayMs,
  extractUsageMetrics,
  GEMINI_MODEL,
  sumUsageMetrics,
  withRateLimitRetry,
} from './geminiClient';
import { isSchoolProxyActive } from './proxyTransport';
import {
  buildFileSearchMetadataFilter,
  runStreamedInteraction,
  selectRelevantNoticeExcerpt,
} from './qaOrchestrator';
import { analyzeOfficeNoticeUrls } from './urlContextService';

export interface AuditProgressState {
  stage: 'idle' | 'extracting_notices' | 'auditing_rules' | 'done' | 'error';
  message: string;
  thoughtSummary?: string;
}

export interface ExecuteRegulationAuditParams {
  apiKey: string;
  schoolName: string;
  fileSearchStoreName: string | null;
  allDocuments: RegulationDocument[];
  selectedNotices: NoticeSource[];
  deepAuditMode: boolean;
  enableWebSearchFallback: boolean;
  onProgress?: (state: AuditProgressState) => void;
  onUrlResults?: (results: UrlContextCheckResult[]) => void;
}

export async function runDemoRegulationAudit(params: {
  schoolName: string;
  allDocuments: RegulationDocument[];
  selectedNotices: NoticeSource[];
  onProgress?: (state: AuditProgressState) => void;
}): Promise<RegulationAuditReport> {
  const activeDocs = params.allDocuments.filter((d) => d.selected && d.status === 'ready');
  const activeNotices = params.selectedNotices.filter((n) => n.selected);

  params.onProgress?.({
    stage: 'extracting_notices',
    message: '[체험 모드] 교육청 최신 공지 핵심 변경 지침을 추출하고 있습니다...',
  });
  await delayMs(260);

  const thoughtSummary =
    '우리 학교 학업성적관리규정(제14조) 및 교직원 복무 매뉴얼(제8조)을 경상북도교육청 2026학년도 시행지침과 일괄 대조한 결과, 상충 1건·보완 권장 1건·일치 1건이 식별되었습니다.';

  params.onProgress?.({
    stage: 'auditing_rules',
    message: '[체험 모드] 학교 규정집 전체 조항과 일괄 교차 대조 중...',
    thoughtSummary,
  });
  await delayMs(280);

  const sampleUrl =
    activeNotices[0]?.url ||
    'https://www.gbe.kr/main/na/ntt/selectNttList.do?mi=3626&bbsId=1887';

  const findings: AuditFindingItem[] = [
    {
      id: 'demo-audit-finding-1',
      severity: 'CONFLICT_CRITICAL',
      regulationDocName: '2025_교직원_복무_매뉴얼.hwpx',
      articleRef: '제8조 제1항 별표 1',
      currentClause:
        '경조사별 휴가일수: 본인 결혼 5일, 배우자·본인 및 배우자의 부모 사망 5일, 조부모·외조부모 사망 2일. 사유 발생일 전후로 연속하여 실시한다.',
      noticeTitle: '경상북도교육청 교원 복무규정 개정(경조사 휴가 일수 확대) 안내',
      noticeUrl: sampleUrl,
      effectiveDate: '2026-01-01',
      noticeRequirement:
        '국가공무원 복무규정 별표 2 개정에 따라 조부모·외조부모 사망 경조사 휴가 일수를 2일에서 3일로 확대 적용.',
      gapSummary:
        '현행 학교 복무 매뉴얼은 개정 전 기준(2일)을 유지하고 있어 상위 법령 및 교육청 최신 지침(3일)과 직접 상충합니다.',
      suggestedClause:
        '경조사별 휴가일수: 본인 결혼 5일, 배우자·본인 및 배우자의 부모 사망 5일, 조부모·외조부모 사망 3일. 사유 발생일 전후로 연속하여 실시한다.',
      revisionReason:
        '국가공무원 복무규정 별표 2 개정 사항(조부모·외조부모 사망 휴가 2일 → 3일) 반영',
    },
    {
      id: 'demo-audit-finding-2',
      severity: 'NOTICE_SUPERSEDES',
      regulationDocName: '2026_우리학교_학업성적관리규정.pdf',
      articleRef: '제14조 제2항 제1호',
      currentClause:
        '질병으로 인하여 지필평가에 결시한 학생이 의사의 진단서 또는 소견서를 결시일로부터 5일 이내에 제출한 경우, 해당 학기 내 동일 과목 지필평가 성적의 80%를 인정점으로 부여한다.',
      noticeTitle: '경상북도교육청 2026학년도 학업성적관리 시행지침 개정 안내',
      noticeUrl: sampleUrl,
      effectiveDate: '2026-03-01',
      noticeRequirement:
        '감염병예방법상 법정감염병(인플루엔자 등)으로 학교장이 등교중지를 명한 경우 출석인정 결석으로 처리하고 지필평가 인정점은 100% 부여.',
      gapSummary:
        '일반 병결(80%) 조항만 존재하고 법정감염병 등교중지(100% 인정점) 단서 조항이 명시되지 않아 현장 혼선 우려가 있습니다.',
      suggestedClause:
        '① 일반 질병으로 인하여 지필평가에 결시한 학생이 의사의 진단서 또는 진료확인서를 결시일로부터 5일 이내에 제출한 경우 기준 성적의 80%를 인정점으로 부여한다.\n② 다만, 감염병예방법상 법정감염병으로 학교장이 등교중지를 명하여 출석인정 결석으로 처리된 경우에는 기준 성적의 100%를 인정점으로 부여한다.',
      revisionReason:
        '2026학년도 학업성적관리 시행지침에 따른 법정감염병 등교중지 100% 인정점 단서 신설',
    },
    {
      id: 'demo-audit-finding-3',
      severity: 'ALIGNED',
      regulationDocName: '2026_우리학교_학업성적관리규정.pdf',
      articleRef: '제15조(성적 이의신청)',
      currentClause:
        '학생 및 학부모는 성적 공개일로부터 3일 이내에 담당 교사에게 이의신청을 할 수 있다.',
      noticeTitle: '경상북도교육청 2026학년도 학업성적관리 시행지침 개정 안내',
      noticeUrl: sampleUrl,
      effectiveDate: '2026-03-01',
      noticeRequirement:
        '성적 확인 및 이의신청 기간은 최소 3일 이상 확보하여 학생·학부모 확인 절차를 운영한다.',
      gapSummary: '현행 학교 규정의 3일 이의신청 기간이 교육청 지침 요건과 일치합니다.',
      suggestedClause:
        '학생 및 학부모는 성적 공개일로부터 3일 이내에 담당 교사에게 이의신청을 할 수 있다. (현행 유지)',
      revisionReason: '교육청 지침과 일치하여 개정 불필요',
    },
  ];

  params.onProgress?.({
    stage: 'done',
    message: '[체험 모드] 일괄 규정 감사가 완료되었습니다.',
    thoughtSummary,
  });

  return {
    id: `audit-demo-${Date.now()}`,
    schoolName: params.schoolName || '우리 학교',
    createdAt: new Date().toISOString(),
    targetDocNames:
      activeDocs.length > 0
        ? activeDocs.map((d) => d.displayName)
        : ['2026_우리학교_학업성적관리규정.pdf', '2025_교직원_복무_매뉴얼.hwpx'],
    targetNoticeLabels:
      activeNotices.length > 0
        ? activeNotices.map((n) => n.label || n.fallbackAttachment?.title || n.url)
        : ['경상북도교육청 2026학년도 학업성적관리·복무 시행지침 공지 (샘플)'],
    overallSummary:
      '등록된 학교 규정집과 경상북도교육청 최신 공지를 일괄 점검한 결과, 즉시 개정이 필요한 상충 조항 1건(경조사 휴가 일수)과 단서 신설이 권장되는 항목 1건(법정감염병 100% 인정점)이 발견되었습니다.',
    findings,
    thoughtSummary,
    isDemo: true,
  };
}

export async function executeRegulationAudit(
  params: ExecuteRegulationAuditParams
): Promise<RegulationAuditReport> {
  const activeDocs = params.allDocuments.filter((d) => d.selected && d.status === 'ready');
  const activeNotices = params.selectedNotices.filter((n) => n.selected);

  if (!params.apiKey.trim() && !isSchoolProxyActive()) {
    return runDemoRegulationAudit({
      schoolName: params.schoolName,
      allDocuments: params.allDocuments,
      selectedNotices: params.selectedNotices,
      onProgress: params.onProgress,
    });
  }

  if (!params.fileSearchStoreName || activeDocs.length === 0) {
    throw new Error(
      '일괄 감사를 실행할 학교 규정집이 선택되어 있지 않습니다. 좌측 서고에서 규정집을 업로드·선택해 주세요.'
    );
  }

  const activeUrls = activeNotices
    .map((n) => n.url.trim())
    .filter((u) => /^https?:\/\//i.test(u));
  const fallbackNotices = activeNotices.filter((n) => Boolean(n.fallbackAttachment));

  if (activeUrls.length === 0 && fallbackNotices.length === 0) {
    throw new Error(
      '대조할 교육청 공지 URL 또는 첨부 공지 자료가 선택되어 있지 않습니다. 좌측 공지 패널에서 1건 이상 선택해 주세요.'
    );
  }

  const ai = createGeminiClient(params.apiKey);

  // Step 1: Extract key changed/new mandates from selected education office notices
  params.onProgress?.({
    stage: 'extracting_notices',
    message: `1/2 단계: 교육청 공지 ${activeNotices.length}건에서 개정·신설 핵심 지침을 추출 중입니다...`,
  });

  let noticeSummaryText = '';
  let step1Usage = {
    inputTokens: 0,
    outputTokens: 0,
    cachedTokens: 0,
    thoughtTokens: 0,
    totalTokens: 0,
  };

  if (activeUrls.length > 0) {
    const { result: branchB } = await withRateLimitRetry(() =>
      analyzeOfficeNoticeUrls({
        apiKey: params.apiKey,
        userQuestion:
          '학교 규정(학업성적관리규정, 복무규정, 출결·생활규정, 방과후/늘봄, 출장·여비 등)의 개정이나 보완이 필요한 모든 최신 변경 지침, 시행일, 수치·일수·비율 변경, 예외 조건을 빠짐없이 목록으로 정리해 줘.',
        noticeUrls: activeUrls,
        enableWebSearchFallback: params.enableWebSearchFallback,
      })
    );
    noticeSummaryText = branchB.summaryText;
    step1Usage = branchB.usage;
    if (branchB.urlContextResults.length > 0) {
      params.onUrlResults?.(branchB.urlContextResults);
    }
  }

  const fallbackTextBlocks = fallbackNotices
    .map((n, idx) => {
      const att = n.fallbackAttachment!;
      const { excerpt } = selectRelevantNoticeExcerpt(
        att.extractedText,
        '개정 변경 신설 시행일 인정점 출결 복무 휴가 여비 심의 기준 예외 별표',
        14000
      );
      return `[첨부/붙여넣기 공지 ${idx + 1}: ${att.title}]\n${excerpt}`;
    })
    .join('\n\n---\n\n');

  // Step 2: Cross-audit against School Regulation File Search Store
  const thinkingLevel = params.deepAuditMode ? 'high' : 'medium';
  const metadataFilter = buildFileSearchMetadataFilter(params.allDocuments, activeDocs);

  params.onProgress?.({
    stage: 'auditing_rules',
    message: `2/2 단계: 우리 학교 규정집 ${activeDocs.length}건과 전체 조항을 일괄 대조 중입니다 (${thinkingLevel})...`,
  });

  const auditPrompt = `당신은 "${params.schoolName}"의 규정 정비를 총괄하는 교육행정 감사 전문가입니다.
아래 [교육청 최신 공지 핵심 지침]과 업로드된 [우리 학교 규정집(File Search)]을 전체적으로 대조하여,
학교 규정의 개정이 필요하거나 보완해야 할 조항, 그리고 정상 일치하는 주요 조항을 JSON 스키마에 맞춰 일괄 점검 보고서로 작성해 주세요.

[감사 원칙 — 환각 엄금]
1. 반드시 File Search에서 확인된 실제 학교 규정 조항(제○조 제○항)과 원문 문구를 currentClause에 인용하세요. 학교 규정에 아예 없는 신설 필요 조항이면 currentClause를 "<신 설>"로 표기하세요.
2. 교육청 공지 내용과 학교 규정이 수치·일수·비율·절차 면에서 직접 다르면 severity를 "CONFLICT_CRITICAL"로 판정하세요.
3. 학교 규정이 틀리진 않으나 교육청 공지의 새로운 예외 기준·시행 지침이 빠져 있어 단서 보완이 필요하면 "NOTICE_SUPERSEDES"로 판정하세요.
4. 상호 부합하여 개정이 불필요한 확인 조항은 "ALIGNED"로 기록하세요.
5. suggestedClause는 위원회 신·구조문대비표에 바로 넣을 수 있는 명확한 법령 조문체로 작성하세요.

[검토 대상 학교 규정집]
${activeDocs.map((d) => `- ${d.displayName} (${d.category}, ${d.schoolYear}년)`).join('\n')}

[교육청 공지 URL 분석 요지]
${noticeSummaryText || '(URL 분석 없음)'}

[사용자가 직접 첨부/붙여넣기한 교육청 공지 본문]
${fallbackTextBlocks || '(없음)'}`;

  const { result: streamedAudit } = await withRateLimitRetry(() =>
    runStreamedInteraction({
      ai,
      request: {
        model: GEMINI_MODEL,
        store: false,
        input: auditPrompt,
        tools: [
          {
            type: 'file_search',
            file_search_store_names: [params.fileSearchStoreName!],
            metadata_filter: metadataFilter,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: regulationAuditJsonSchema as unknown as Record<string, unknown>,
        },
        generation_config: {
          thinking_level: thinkingLevel,
          thinking_summaries: 'auto',
        },
      },
      onThoughtDelta: (thought) => {
        params.onProgress?.({
          stage: 'auditing_rules',
          message: `2/2 단계: 조항별 상충 여부 및 개정(안) 문구 검토 중 (${thinkingLevel})...`,
          thoughtSummary: thought,
        });
      },
    })
  );

  const report = parseRegulationAuditReport({
    rawText: streamedAudit.outputText,
    schoolName: params.schoolName,
    targetDocNames: activeDocs.map((d) => d.displayName),
    targetNoticeLabels: activeNotices.map(
      (n) => n.label || n.fallbackAttachment?.title || n.url
    ),
    isDemo: false,
  });

  const step2Usage = extractUsageMetrics(streamedAudit.interaction);
  report.usage = sumUsageMetrics([step1Usage, step2Usage]);
  report.thoughtSummary = streamedAudit.thoughtSummary || undefined;

  params.onProgress?.({
    stage: 'done',
    message: `일괄 규정 감사가 완료되었습니다 (총 ${report.findings.length}건 검토).`,
    thoughtSummary: report.thoughtSummary,
  });

  return report;
}

/**
 * Converts user-selected AuditFindingItem entries into a unified RevisionDraft
 * ready for inline editing and .hwpx export.
 */
export function buildRevisionDraftFromAuditFindings(
  report: RegulationAuditReport,
  selectedFindingIds: string[]
): RevisionDraft {
  const idSet = new Set(selectedFindingIds);
  const picked = report.findings.filter((f) => idSet.has(f.id));
  const targetFindings = picked.length > 0 ? picked : report.findings;

  const uniqueRegNames = Array.from(
    new Set(targetFindings.map((f) => f.regulationDocName.replace(/\.(pdf|hwpx|txt)$/i, '')))
  );

  const regulationName =
    uniqueRegNames.length === 1
      ? `${report.schoolName} ${uniqueRegNames[0]}`
      : `${report.schoolName} 학교 규정 통합 개정(안)`;

  const hasAcademic = targetFindings.some((f) => /성적|평가|인정점|출결/.test(f.regulationDocName + f.gapSummary));
  const hasService = targetFindings.some((f) => /복무|휴가|출장/.test(f.regulationDocName + f.gapSummary));

  const committeeName =
    hasAcademic && !hasService
      ? '학업성적관리위원회 심의'
      : hasService && !hasAcademic
        ? '교직원 협의회 및 내부결재'
        : '학업성적관리위원회 / 학교운영위원회 심의';

  const effectiveDates = targetFindings
    .map((f) => f.effectiveDate)
    .filter((d): d is string => Boolean(d && d.trim()));

  const rows: RevisionComparisonRow[] = targetFindings.map((item, idx) => ({
    id: `row-${item.id}-${idx}`,
    articleRef:
      uniqueRegNames.length > 1
        ? `${item.regulationDocName.replace(/\.(pdf|hwpx|txt)$/i, '')} ${item.articleRef}`
        : item.articleRef,
    currentClause: item.currentClause || '<신 설>',
    proposedClause: item.suggestedClause || item.noticeRequirement,
    revisionReason: item.revisionReason || item.gapSummary,
    basisNotice: item.effectiveDate
      ? `${item.noticeTitle} (시행: ${item.effectiveDate})`
      : item.noticeTitle,
  }));

  return {
    regulationName,
    committeeName,
    effectiveDateProposal: effectiveDates[0]
      ? `${effectiveDates[0]} (또는 심의·공포 즉시 시행)`
      : '심의·공포일로부터 즉시 시행',
    summaryReason: report.overallSummary,
    rows,
    generatedAt: new Date().toISOString(),
    isDemo: report.isDemo,
  };
}

/**
 * Generates a ready-to-paste K-Edufine internal approval draft (내부결재 기안문 요약)
 * following Korean school official document (개조식) conventions.
 */
export function buildEdufineDraftText(draft: RevisionDraft, schoolName: string): string {
  const uniqueNotices = Array.from(
    new Set(draft.rows.map((r) => r.basisNotice.trim()).filter(Boolean))
  );
  const basisLine =
    uniqueNotices.length > 0 ? uniqueNotices.join(', ') : '교육청 최신 시행지침 공지';

  const itemLines =
    draft.rows.length > 0
      ? draft.rows.map(
          (row, idx) =>
            `   ${String.fromCharCode(0x2460 + (idx % 15))} ${row.articleRef}: ${row.revisionReason}`
        )
      : ['   ① 세부 개정 조항은 붙임 신·구조문대비표 참조'];

  return [
    `[제목] ${draft.regulationName} 일부개정(안) 내부결재(심의 요청)`,
    '',
    `1. 관련: ${basisLine}`,
    `2. 개정 취지: ${draft.summaryReason}`,
    `3. 주요 개정 내용 (${draft.rows.length}건):`,
    ...itemLines,
    `4. 심의 기구 및 추진 절차: ${draft.committeeName}`,
    `5. 시행 예정일: ${draft.effectiveDateProposal}`,
    `6. 행정 사항: ${schoolName} 교직원 안내 및 학교 홈페이지(규정집) 탑재 예정`,
    '',
    `붙임  ${draft.regulationName} 일부개정(안) 신·구조문대비표 1부.  끝.`,
  ].join('\n');
}
