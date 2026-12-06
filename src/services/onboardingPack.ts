import { validateOnboardingPack } from '../schemas/qaSchemas';
import type {
  NoticeSource,
  PresetQuestionItem,
  SchoolOnboardingPack,
} from '../types/rulesQa';
import { sanitizeFilename } from './hwpx/xmlEscape';

export const GYEONGBUK_DEFAULT_PACK: SchoolOnboardingPack = {
  schemaVersion: '1.0',
  packName: '경상북도교육청 학교 업무 표준 온보딩 팩',
  regionName: '경상북도교육청',
  schoolName: '경북 우리 학교',
  exportedAt: '2026-03-01T00:00:00.000Z',
  notices: [
    {
      url: 'https://www.gbe.kr/main/na/ntt/selectNttList.do?mi=3626&bbsId=1887',
      label: '경상북도교육청 공지사항 게시판',
      selected: true,
    },
    {
      url: 'https://www.gbe.kr/main/cm/cntnts/cntntsView.do?mi=3738&cntntsId=1600',
      label: '경상북도교육청 학업성적관리·교육과정 자료실',
      selected: true,
    },
    {
      url: 'https://www.gbe.kr/main/na/ntt/selectNttList.do?mi=3627&bbsId=1888',
      label: '경상북도교육청 행정·복무·늘봄학교 안내',
      selected: false,
    },
  ],
  presetQuestions: [
    {
      category: '학업성적',
      text: '지필평가 당일 병결(또는 법정감염병 등교중지) 학생의 인정점 산출 기준은?',
    },
    {
      category: '교직원 복무',
      text: '경조사 휴가 일수와 나이스 복무 상신 시 증빙서류는?',
    },
    {
      category: '출장·여비',
      text: '경북 관내 출장과 관외 출장(시·군 간 이동 포함) 여비 지급 기준 차이는?',
    },
    {
      category: '방과후·늘봄',
      text: '방과후·늘봄학교 외부 강사 교체 시 학교운영위원회 심의 절차는?',
    },
  ],
};

export function buildSchoolOnboardingPack(params: {
  packName?: string;
  regionName?: string;
  schoolName: string;
  notices: NoticeSource[];
  presetQuestions: PresetQuestionItem[];
  includeFallbackTexts?: boolean;
}): SchoolOnboardingPack {
  // Security guarantee: NEVER include API keys, store tokens, or local private credentials
  return {
    schemaVersion: '1.0',
    packName: params.packName?.trim() || `${params.schoolName || '우리 학교'} 업무 온보딩 팩`,
    regionName: params.regionName?.trim() || '경상북도교육청',
    schoolName: params.schoolName?.trim() || '우리 학교',
    exportedAt: new Date().toISOString(),
    notices: params.notices.map((n) => ({
      url: n.url,
      label: n.label || n.fallbackAttachment?.title || n.url || '교육청 공지',
      selected: n.selected,
      ...(params.includeFallbackTexts && n.fallbackAttachment?.extractedText
        ? { fallbackText: n.fallbackAttachment.extractedText }
        : {}),
    })),
    presetQuestions: params.presetQuestions.map((p) => ({
      category: p.category,
      text: p.text,
    })),
  };
}

export function serializeOnboardingPack(pack: SchoolOnboardingPack): {
  json: string;
  fileName: string;
} {
  const safePack = validateOnboardingPack(pack);
  const fileName = `${sanitizeFilename(safePack.schoolName)}_업무온보딩팩_${new Date().toISOString().slice(0, 10)}.json`;
  return {
    json: JSON.stringify(safePack, null, 2),
    fileName,
  };
}

export function parseOnboardingPackJson(rawJson: string): SchoolOnboardingPack {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('올바른 JSON 파일 형식이 아닙니다.');
  }

  // Strip any unexpected sensitive keys before validation
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const cleanObj = { ...(parsed as Record<string, unknown>) };
    delete cleanObj.apiKey;
    delete cleanObj.api_key;
    delete cleanObj.token;
    return validateOnboardingPack(cleanObj);
  }

  return validateOnboardingPack(parsed);
}

export function convertPackNoticesToSources(pack: SchoolOnboardingPack): NoticeSource[] {
  const now = new Date().toISOString();
  return pack.notices.map((item, idx) => ({
    id: `pack-notice-${Date.now()}-${idx}`,
    url: item.url,
    label: item.label,
    status: item.fallbackText ? 'success' : 'idle',
    selected: item.selected ?? true,
    addedAt: now,
    ...(item.fallbackText
      ? {
          fallbackAttachment: {
            id: `pack-fb-${Date.now()}-${idx}`,
            title: item.label,
            sourceType: 'pasted_text' as const,
            extractedText: item.fallbackText,
            addedAt: now,
          },
        }
      : {}),
  }));
}
