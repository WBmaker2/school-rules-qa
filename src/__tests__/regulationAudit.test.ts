import { describe, expect, it } from 'vitest';
import { parseRegulationAuditReport } from '../schemas/qaSchemas';
import {
  buildFileSearchMetadataFilter,
  selectRelevantNoticeExcerpt,
} from '../services/gemini/qaOrchestrator';
import {
  buildEdufineDraftText,
  buildRevisionDraftFromAuditFindings,
  runDemoRegulationAudit,
} from '../services/gemini/regulationAuditService';
import type { RegulationDocument } from '../types/rulesQa';

describe('regulationAudit & RAG precision helpers', () => {
  it('builds AIP-160 metadata_filter for single or subset categories and omits when all selected', () => {
    const allDocs: RegulationDocument[] = [
      {
        id: '1',
        displayName: '성적.pdf',
        originalFileName: '성적.pdf',
        originalFormat: 'pdf',
        category: '학업성적',
        schoolYear: 2026,
        sizeBytes: 1000,
        status: 'ready',
        selected: true,
        uploadedAt: '',
      },
      {
        id: '2',
        displayName: '복무.hwpx',
        originalFileName: '복무.hwpx',
        originalFormat: 'hwpx',
        category: '복무',
        schoolYear: 2025,
        sizeBytes: 1000,
        status: 'ready',
        selected: true,
        uploadedAt: '',
      },
      {
        id: '3',
        displayName: '생활.pdf',
        originalFileName: '생활.pdf',
        originalFormat: 'pdf',
        category: '생활규정',
        schoolYear: 2026,
        sizeBytes: 1000,
        status: 'ready',
        selected: false,
        uploadedAt: '',
      },
    ];

    expect(buildFileSearchMetadataFilter(allDocs, [allDocs[0]])).toBe('category = "학업성적"');
    expect(buildFileSearchMetadataFilter(allDocs, [allDocs[0], allDocs[1]])).toBe(
      '(category = "학업성적" OR category = "복무")'
    );
    expect(buildFileSearchMetadataFilter(allDocs, allDocs)).toBeUndefined();
  });

  it('selectRelevantNoticeExcerpt preserves header and extracts keyword-relevant blocks beyond 14,000 chars', () => {
    const header = '[2026학년도 시행지침 헤더] 시행일: 2026-03-01\n\n';
    const filler = Array.from({ length: 120 }, (_, i) => `제${i + 1}항 일반 안내 문구 ${'가나다라마바사아자차 '.repeat(12)}`).join('\n\n');
    const targetBlock =
      '제99조(법정감염병 인정점 특례) 인플루엔자 등 법정감염병 등교중지 학생에게는 지필평가 인정점 100%를 부여한다.';
    const hugeText = `${header}${filler}\n\n${targetBlock}`;

    expect(hugeText.length).toBeGreaterThan(15000);

    const { excerpt, wasTruncated } = selectRelevantNoticeExcerpt(
      hugeText,
      '법정감염병 등교중지 인정점 기준',
      6000
    );

    expect(wasTruncated).toBe(true);
    expect(excerpt.length).toBeLessThanOrEqual(6000);
    expect(excerpt).toContain('2026학년도 시행지침 헤더');
    expect(excerpt).toContain('법정감염병 인정점 특례');
  });

  it('parses audit JSON, converts selected findings into unified RevisionDraft, and builds K-Edufine draft', async () => {
    const raw = JSON.stringify({
      overallSummary: '상충 1건 발견',
      findings: [
        {
          severity: 'CONFLICT_CRITICAL',
          regulationDocName: '2025_복무규정.hwpx',
          articleRef: '제8조',
          currentClause: '조부모 사망 2일',
          noticeTitle: '경북교육청 복무 개정 공지',
          effectiveDate: '2026-01-01',
          noticeRequirement: '조부모 사망 3일',
          gapSummary: '휴가 일수 상충',
          suggestedClause: '조부모 사망 3일',
          revisionReason: '국가공무원 복무규정 개정 반영',
        },
      ],
    });

    const parsed = parseRegulationAuditReport({
      rawText: raw,
      schoolName: '경북샘플중학교',
      targetDocNames: ['2025_복무규정.hwpx'],
      targetNoticeLabels: ['경북교육청 복무 개정 공지'],
    });

    expect(parsed.findings).toHaveLength(1);
    expect(parsed.findings[0].severity).toBe('CONFLICT_CRITICAL');

    const demoReport = await runDemoRegulationAudit({
      schoolName: '경북샘플중학교',
      allDocuments: [],
      selectedNotices: [],
    });
    expect(demoReport.findings.length).toBeGreaterThanOrEqual(3);

    const pickedIds = demoReport.findings
      .filter((f) => f.severity !== 'ALIGNED')
      .map((f) => f.id);
    const draft = buildRevisionDraftFromAuditFindings(demoReport, pickedIds);

    expect(draft.rows).toHaveLength(2);
    expect(draft.regulationName).toContain('경북샘플중학교');

    const edufine = buildEdufineDraftText(draft, '경북샘플중학교');
    expect(edufine).toContain('[제목]');
    expect(edufine).toContain('1. 관련:');
    expect(edufine).toContain('붙임');
    expect(edufine).toContain('신·구조문대비표 1부.  끝.');
  });
});
