import { describe, expect, it } from 'vitest';
import type { ChatMessage } from '../types/rulesQa';
import {
  createNewSession,
  DEFAULT_STATS,
  migrateLegacyMessagesToSessions,
  searchSessionsByKeyword,
} from '../services/storageManager';

const sampleMsg: ChatMessage = {
  id: 'm1',
  role: 'assistant',
  createdAt: '2026-03-10T09:00:00.000Z',
  question: '지필평가 병결 인정점 기준은?',
  mode: 'cross_check',
  thinkingLevel: 'medium',
  answer: {
    verdict: 'NOTICE_SUPERSEDES',
    confidenceLevel: 'HIGH_GROUNDED',
    summaryAnswer: '법정감염병 등교중지는 100% 인정점을 적용합니다.',
    schoolRuleRefs: [
      {
        docName: '학업성적관리규정.pdf',
        articleRef: '제14조 제2항',
        exactQuote: '질병 결시 80%',
        interpretation: '일반 병결 기준',
      },
    ],
    officeNoticeRefs: [],
    conflictDetail: null,
    actionChecklist: [],
    followUpQuestions: [],
  },
};

describe('sessionManager', () => {
  it('migrates legacy v1 messages into a session without data loss', () => {
    const migrated = migrateLegacyMessagesToSessions([sampleMsg], {
      ...DEFAULT_STATS,
      turns: 1,
      totalInputTokens: 1500,
    });

    expect(migrated).toHaveLength(1);
    expect(migrated[0].messages).toHaveLength(1);
    expect(migrated[0].stats.totalInputTokens).toBe(1500);
    expect(migrated[0].title).toContain('지필평가 병결');
  });

  it('filters multi-sessions by keyword across titles, questions, and cited articles', () => {
    const s1 = createNewSession('학업성적 상담', '학업성적');
    s1.messages = [sampleMsg];

    const s2 = createNewSession('교직원 복무 상담', '복무');
    s2.messages = [
      {
        ...sampleMsg,
        id: 'm2',
        question: '경조사 휴가 일수 문의',
        answer: undefined,
      },
    ];

    expect(searchSessionsByKeyword([s1, s2], '제14조')).toHaveLength(1);
    expect(searchSessionsByKeyword([s1, s2], '제14조')[0].id).toBe(s1.id);

    expect(searchSessionsByKeyword([s1, s2], '경조사')).toHaveLength(1);
    expect(searchSessionsByKeyword([s1, s2], '경조사')[0].id).toBe(s2.id);

    expect(searchSessionsByKeyword([s1, s2], '')).toHaveLength(2);
  });
});
