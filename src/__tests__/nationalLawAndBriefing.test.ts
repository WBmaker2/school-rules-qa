import { describe, expect, it } from 'vitest';
import {
  ACADEMIC_CALENDAR_BRIEFINGS,
  getMonthlyBriefing,
} from '../services/academicCalendarBriefing';
import {
  buildDemoNationalLawRefs,
  selectRelevantNationalLaws,
} from '../services/law/nationalLawService';
import { REGIONAL_ONBOARDING_PACKS } from '../services/onboardingPack';

describe('nationalLawService, 17-region onboarding packs & monthly briefing', () => {
  it('provides complete 17 metropolitan/provincial offices of education + national pack (18 total)', () => {
    expect(REGIONAL_ONBOARDING_PACKS).toHaveLength(18);
    const regionIds = new Set(REGIONAL_ONBOARDING_PACKS.map((p) => p.regionId));
    expect(regionIds.has('gyeongbuk')).toBe(true);
    expect(regionIds.has('seoul')).toBe(true);
    expect(regionIds.has('jeju')).toBe(true);
    expect(regionIds.has('sejong')).toBe(true);
    expect(regionIds.has('national')).toBe(true);
  });

  it('selects relevant national laws and generates demo 3-tier hierarchy references', () => {
    const serviceLaws = selectRelevantNationalLaws('조부모 사망 경조사 휴가 일수는?');
    expect(serviceLaws[0].lawName).toContain('국가공무원 복무규정');

    const travelLaws = selectRelevantNationalLaws('관내 출장 여비 지급 기준은?');
    expect(travelLaws[0].lawName).toContain('공무원 여비 규정');

    const refs = buildDemoNationalLawRefs('독감 법정감염병 등교중지 인정점은?');
    expect(refs).toHaveLength(1);
    expect(refs[0].lawName).toContain('감염병');
  });

  it('covers all 12 months of Korean school academic calendar briefings', () => {
    expect(ACADEMIC_CALENDAR_BRIEFINGS).toHaveLength(12);
    expect(getMonthlyBriefing(3).month).toBe(3);
    expect(getMonthlyBriefing(12).checklist.length).toBeGreaterThanOrEqual(2);
    expect(getMonthlyBriefing(13).month).toBe(1);
  });
});
