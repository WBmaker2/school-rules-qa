import { describe, expect, it } from 'vitest';
import {
  buildSchoolOnboardingPack,
  GYEONGBUK_DEFAULT_PACK,
  parseOnboardingPackJson,
  serializeOnboardingPack,
} from '../services/onboardingPack';

describe('onboardingPack', () => {
  it('provides Gyeongbuk Office of Education default template with gbe.kr URLs', () => {
    expect(GYEONGBUK_DEFAULT_PACK.regionName).toBe('경상북도교육청');
    expect(GYEONGBUK_DEFAULT_PACK.notices.length).toBeGreaterThanOrEqual(3);
    expect(GYEONGBUK_DEFAULT_PACK.notices[0].url).toContain('gbe.kr');
    expect(GYEONGBUK_DEFAULT_PACK.presetQuestions.length).toBeGreaterThanOrEqual(4);
  });

  it('serializes and parses a school onboarding pack while strictly excluding API keys', () => {
    const pack = buildSchoolOnboardingPack({
      schoolName: '안동중학교',
      regionName: '경상북도교육청',
      notices: [
        {
          id: 'n1',
          url: 'https://www.gbe.kr/main/na/ntt/selectNttList.do?mi=3626&bbsId=1887',
          label: '경북교육청 공지',
          status: 'idle',
          selected: true,
          addedAt: '2026-03-01T00:00:00.000Z',
        },
      ],
      presetQuestions: [{ category: '학업성적', text: '병결 인정점 기준은?' }],
    });

    const { json, fileName } = serializeOnboardingPack(pack);
    expect(fileName).toContain('안동중학교');
    expect(json).not.toContain('apiKey');

    // Inject a rogue apiKey field into imported JSON and verify it gets stripped safely
    const tainted = JSON.parse(json) as Record<string, unknown>;
    tainted.apiKey = 'AIzaSySECRET_SHOULD_BE_STRIPPED';
    const reparsed = parseOnboardingPackJson(JSON.stringify(tainted));

    expect(reparsed.schoolName).toBe('안동중학교');
    expect((reparsed as unknown as Record<string, unknown>).apiKey).toBeUndefined();
    expect(reparsed.notices).toHaveLength(1);
  });
});
