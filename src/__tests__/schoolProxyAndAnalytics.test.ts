import { describe, expect, it } from 'vitest';
import {
  computeFaqAnalyticsSummary,
  createAnonymousFaqEvent,
} from '../services/faqAnalyticsService';
import {
  canManageVaultDocuments,
  hasActiveAiCredential,
  isSchoolProxyActive,
} from '../services/gemini/proxyTransport';

describe('schoolProxy RBAC & anonymous FAQ analytics', () => {
  it('enforces read-only vault permissions for teacher role in school_proxy mode', () => {
    expect(canManageVaultDocuments({ connectionMode: 'byok', userRole: 'teacher' })).toBe(true);
    expect(canManageVaultDocuments({ connectionMode: 'school_proxy', userRole: 'admin' })).toBe(true);
    expect(canManageVaultDocuments({ connectionMode: 'school_proxy', userRole: 'teacher' })).toBe(false);

    expect(
      isSchoolProxyActive({
        connectionMode: 'school_proxy',
        schoolProxyUrl: 'https://proxy.school.workers.dev',
        schoolAccessCode: 'TEACHER-2026',
      })
    ).toBe(true);

    expect(
      hasActiveAiCredential({
        apiKey: '',
        connectionMode: 'school_proxy',
        schoolProxyUrl: 'https://proxy.school.workers.dev',
        schoolAccessCode: 'TEACHER-2026',
      })
    ).toBe(true);
  });

  it('sanitizes PII before recording FAQ events and computes accurate TOP FAQ summary', () => {
    const ev1 = createAnonymousFaqEvent({
      question: '김철수 학생(010-9999-8888) 독감 인정점 기준은?',
      verdict: 'NOTICE_SUPERSEDES',
      mode: 'cross_check',
    });
    expect(ev1.sanitizedQuestion).not.toContain('김철수');
    expect(ev1.sanitizedQuestion).not.toContain('010-9999-8888');
    expect(ev1.category).toBe('학업성적');

    const ev2 = createAnonymousFaqEvent({
      question: '경조사 휴가 일수는?',
      verdict: 'CONFLICT_REVIEW_NEEDED',
      mode: 'cross_check',
    });
    const ev3 = createAnonymousFaqEvent({
      question: '경조사 휴가 일수는?',
      verdict: 'MATCH',
      mode: 'school_only',
    });

    const summary = computeFaqAnalyticsSummary([ev1, ev2, ev3]);
    expect(summary.totalQueries).toBe(3);
    expect(summary.conflictRatePercent).toBe(67);
    expect(summary.topQuestions[0].question).toBe('경조사 휴가 일수는?');
    expect(summary.topQuestions[0].count).toBe(2);
  });
});
