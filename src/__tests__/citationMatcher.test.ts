import { describe, expect, it } from 'vitest';
import {
  extractArticleContextSnippet,
  findMatchingLocalDocument,
  matchFileCitationForRuleRef,
} from '../services/gemini/citationMatcher';
import type { FileCitationItem, RegulationDocument, SchoolRuleRef } from '../types/rulesQa';

describe('citationMatcher', () => {
  it('matches the right FileCitationItem by docName, pageNumber, and quote overlap (not index)', () => {
    const fileCitations: FileCitationItem[] = [
      {
        id: 'fc-1',
        fileName: '2025_교직원_복무_매뉴얼.hwpx',
        source: '제8조 경조사 휴가 일수: 조부모 사망 2일',
        pageNumber: 5,
      },
      {
        id: 'fc-2',
        fileName: '2026_우리학교_학업성적관리규정.pdf',
        source: '제14조 질병으로 인하여 지필평가에 결시한 학생은 80%를 인정점으로 부여한다.',
        pageNumber: 12,
        mediaId: 'media-chart-14',
      },
    ];

    const ruleRef: SchoolRuleRef = {
      docName: '2026_우리학교_학업성적관리규정.pdf',
      articleRef: '제14조 제2항',
      exactQuote: '질병으로 인하여 지필평가에 결시한 학생은 80%를 인정점으로 부여한다.',
      interpretation: '일반 병결 80%',
      pageNumber: 12,
    };

    const matched = matchFileCitationForRuleRef(ruleRef, fileCitations);
    expect(matched?.id).toBe('fc-2');
    expect(matched?.mediaId).toBe('media-chart-14');
  });

  it('matches local documents preferring ones with cached PDF or text', () => {
    const docs: RegulationDocument[] = [
      {
        id: 'doc-1',
        displayName: '2025_교직원_복무_매뉴얼.hwpx',
        originalFileName: '2025_교직원_복무_매뉴얼.hwpx',
        originalFormat: 'hwpx',
        category: '복무',
        schoolYear: 2025,
        sizeBytes: 50000,
        status: 'ready',
        selected: true,
        hasLocalText: true,
        uploadedAt: '2026-03-01T00:00:00.000Z',
      },
    ];

    const matched = findMatchingLocalDocument('2025 교직원 복무 매뉴얼', docs);
    expect(matched?.id).toBe('doc-1');
    expect(matched?.hasLocalText).toBe(true);
  });

  it('extracts surrounding context snippet by exact quote or Korean article fallback', () => {
    const fullText = [
      '제13조(지필평가) 학기당 2회 실시한다.',
      '제14조(결시생 인정점) 질병으로 결시한 학생은 진단서 제출 시 80%를 인정점으로 부여한다.',
      '제15조(이의신청) 3일 이내 신청한다.',
    ].join('\n');

    const byQuote = extractArticleContextSnippet(
      fullText,
      '제14조',
      '질병으로 결시한 학생은 진단서 제출 시 80%를 인정점으로 부여한다.'
    );
    expect(byQuote.found).toBe(true);
    expect(byQuote.lineNumber).toBe(2);
    expect(byQuote.match).toContain('80%');
    expect(byQuote.before).toContain('제13조');

    const byArticle = extractArticleContextSnippet(
      fullText,
      '제15조 제1항',
      '존재하지 않는 원문 발췌문'
    );
    expect(byArticle.found).toBe(true);
    expect(byArticle.lineNumber).toBe(3);
    expect(byArticle.match).toContain('제15조');
  });
});
