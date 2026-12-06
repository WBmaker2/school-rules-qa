import { describe, expect, it } from 'vitest';
import {
  computeLocalArticleDiff,
  convertDiffReportToRevisionDraft,
  runDemoRegulationVersionDiff,
} from '../services/gemini/regulationDiffService';

describe('regulationDiffService', () => {
  it('computes ADDED, MODIFIED, and REMOVED articles between two regulation texts', () => {
    const oldText = `제1조(목적) 2025년 기준 목적이다.
제2조(인정점) 질병 결시는 일괄 80%로 한다.
제3조(폐지조항) 종이 성적표를 일괄 배부한다.`;

    const newText = `제1조(목적) 2025년 기준 목적이다.
제2조(인정점) 일반 질병 결시는 80%, 법정감염병 등교중지는 100%로 한다.
제4조(AI 수행평가) 생성형 AI 활용 기준을 평가계획서에 명시한다.`;

    const diff = computeLocalArticleDiff({
      oldText,
      newText,
      oldDocName: '2025_학업성적관리규정.hwpx',
      newDocName: '2026_학업성적관리규정.hwpx',
      schoolName: '안동샘플중',
    });

    expect(diff.items).toHaveLength(3);
    expect(diff.items.find((i) => i.changeType === 'MODIFIED')?.articleRef).toContain('제2조');
    expect(diff.items.find((i) => i.changeType === 'REMOVED')?.articleRef).toContain('제3조');
    expect(diff.items.find((i) => i.changeType === 'ADDED')?.articleRef).toContain('제4조');

    const revisionDraft = convertDiffReportToRevisionDraft(diff);
    expect(revisionDraft.rows).toHaveLength(3);
    expect(revisionDraft.regulationName).toContain('안동샘플중');
  });

  it('generates demo version diff report cleanly', async () => {
    const demo = await runDemoRegulationVersionDiff({ schoolName: '경북샘플고' });
    expect(demo.isDemo).toBe(true);
    expect(demo.items.length).toBeGreaterThanOrEqual(3);
  });
});
