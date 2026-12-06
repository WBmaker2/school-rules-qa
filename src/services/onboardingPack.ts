import { validateOnboardingPack } from '../schemas/qaSchemas';
import type {
  NoticeSource,
  PresetQuestionItem,
  RegionalOnboardingTemplate,
  SchoolOnboardingPack,
} from '../types/rulesQa';
import { sanitizeFilename } from './hwpx/xmlEscape';

function makeStandardPresets(regionShort: string): PresetQuestionItem[] {
  return [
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
      text: `${regionShort} 관내 출장과 관외 출장 여비 지급 및 공용차량 감액 기준은?`,
    },
    {
      category: '방과후·늘봄',
      text: '방과후·늘봄학교 외부 강사 교체 시 학교운영위원회 심의 절차는?',
    },
  ];
}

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

function createRegionalTemplate(params: {
  regionId: string;
  regionLabel: string;
  shortName: string;
  domainHint: string;
  noticeUrl: string;
  policyUrl: string;
  description?: string;
}): RegionalOnboardingTemplate {
  return {
    regionId: params.regionId,
    regionLabel: params.regionLabel,
    domainHint: params.domainHint,
    description:
      params.description ||
      `${params.regionLabel} 공지·학업성적·교원 복무 안내 링크 및 ${params.shortName} 학교 현장 빈출 질문 4종`,
    pack: {
      schemaVersion: '1.0',
      packName: `${params.regionLabel} 학교 업무 표준 온보딩 팩`,
      regionName: params.regionLabel,
      schoolName: `${params.shortName} 우리 학교`,
      exportedAt: '2026-03-01T00:00:00.000Z',
      notices: [
        {
          url: params.noticeUrl,
          label: `${params.regionLabel} 공지사항 게시판`,
          selected: true,
        },
        {
          url: params.policyUrl,
          label: `${params.regionLabel} 학업성적·복무·교육정책 자료실`,
          selected: true,
        },
      ],
      presetQuestions: makeStandardPresets(params.shortName),
    },
  };
}

/**
 * Complete catalog of all 17 Korean Metropolitan/Provincial Offices of Education
 * plus the National Common Standard Pack (18 total).
 */
export const REGIONAL_ONBOARDING_PACKS: RegionalOnboardingTemplate[] = [
  {
    regionId: 'gyeongbuk',
    regionLabel: '경상북도교육청',
    domainHint: 'gbe.kr',
    description: '경북교육청 공지·학업성적·늘봄학교 링크 및 경북 시·군 출장·복무 질문 프리셋',
    pack: GYEONGBUK_DEFAULT_PACK,
  },
  createRegionalTemplate({
    regionId: 'seoul',
    regionLabel: '서울특별시교육청',
    shortName: '서울',
    domainHint: 'sen.go.kr',
    noticeUrl: 'https://www.sen.go.kr/user/bbs/BD_selectBbsList.do?q_bbsSn=1044',
    policyUrl: 'https://www.sen.go.kr/sen/index.do',
  }),
  createRegionalTemplate({
    regionId: 'gyeonggi',
    regionLabel: '경기도교육청',
    shortName: '경기',
    domainHint: 'goe.go.kr',
    noticeUrl: 'https://www.goe.go.kr/goe/na/ntt/selectNttList.do?mi=10523&bbsId=1761',
    policyUrl: 'https://www.goe.go.kr/goe/main.do',
  }),
  createRegionalTemplate({
    regionId: 'busan',
    regionLabel: '부산광역시교육청',
    shortName: '부산',
    domainHint: 'pen.go.kr',
    noticeUrl: 'https://www.pen.go.kr/main/na/ntt/selectNttList.do?mi=30367&bbsId=2364',
    policyUrl: 'https://www.pen.go.kr/main/main.do',
  }),
  createRegionalTemplate({
    regionId: 'daegu',
    regionLabel: '대구광역시교육청',
    shortName: '대구',
    domainHint: 'dge.go.kr',
    noticeUrl: 'https://www.dge.go.kr/main/na/ntt/selectNttList.do?mi=5186&bbsId=1047',
    policyUrl: 'https://www.dge.go.kr/main/main.do',
  }),
  createRegionalTemplate({
    regionId: 'incheon',
    regionLabel: '인천광역시교육청',
    shortName: '인천',
    domainHint: 'ice.go.kr',
    noticeUrl: 'https://www.ice.go.kr/ice/na/ntt/selectNttList.do?mi=10995&bbsId=1515',
    policyUrl: 'https://www.ice.go.kr/ice/main.do',
  }),
  createRegionalTemplate({
    regionId: 'gwangju',
    regionLabel: '광주광역시교육청',
    shortName: '광주',
    domainHint: 'gen.go.kr',
    noticeUrl: 'https://www.gen.go.kr/xboard/board.php?tbnum=32',
    policyUrl: 'https://www.gen.go.kr/main/main.php',
  }),
  createRegionalTemplate({
    regionId: 'daejeon',
    regionLabel: '대전광역시교육청',
    shortName: '대전',
    domainHint: 'dje.go.kr',
    noticeUrl: 'https://www.dje.go.kr/boardCnts/list.do?boardID=54&m=030202&s=dje',
    policyUrl: 'https://www.dje.go.kr/main.do?s=dje',
  }),
  createRegionalTemplate({
    regionId: 'ulsan',
    regionLabel: '울산광역시교육청',
    shortName: '울산',
    domainHint: 'use.go.kr',
    noticeUrl: 'https://www.use.go.kr/user/bbs/BD_selectBbsList.do?q_bbsSn=1025',
    policyUrl: 'https://www.use.go.kr/index.do',
  }),
  createRegionalTemplate({
    regionId: 'sejong',
    regionLabel: '세종특별자치시교육청',
    shortName: '세종',
    domainHint: 'sje.go.kr',
    noticeUrl: 'https://www.sje.go.kr/sje/na/ntt/selectNttList.do?mi=52132&bbsId=108',
    policyUrl: 'https://www.sje.go.kr/sje/main.do',
  }),
  createRegionalTemplate({
    regionId: 'gangwon',
    regionLabel: '강원특별자치도교육청',
    shortName: '강원',
    domainHint: 'gwe.go.kr',
    noticeUrl: 'https://www.gwe.go.kr/main/bbs/list.do?key=bTIzMDcyMTExNjUzMzU=',
    policyUrl: 'https://www.gwe.go.kr/main/index.do',
  }),
  createRegionalTemplate({
    regionId: 'chungbuk',
    regionLabel: '충청북도교육청',
    shortName: '충북',
    domainHint: 'cbe.go.kr',
    noticeUrl: 'https://www.cbe.go.kr/cbe/na/ntt/selectNttList.do?mi=11716&bbsId=1798',
    policyUrl: 'https://www.cbe.go.kr/cbe/main.do',
  }),
  createRegionalTemplate({
    regionId: 'chungnam',
    regionLabel: '충청남도교육청',
    shortName: '충남',
    domainHint: 'cne.go.kr',
    noticeUrl: 'https://www.cne.go.kr/boardCnts/list.do?boardID=642&m=020101&s=cne',
    policyUrl: 'https://www.cne.go.kr/main.do?s=cne',
  }),
  createRegionalTemplate({
    regionId: 'jeonbuk',
    regionLabel: '전북특별자치도교육청',
    shortName: '전북',
    domainHint: 'jbe.go.kr',
    noticeUrl: 'https://www.jbe.go.kr/board/list.jbe?boardId=BBS_0000130&menuCd=DOM_000000105001000000',
    policyUrl: 'https://www.jbe.go.kr/index.jbe',
  }),
  createRegionalTemplate({
    regionId: 'jeonnam',
    regionLabel: '전라남도교육청',
    shortName: '전남',
    domainHint: 'jne.go.kr',
    noticeUrl: 'https://www.jne.go.kr/main/na/ntt/selectNttList.do?mi=259&bbsId=101',
    policyUrl: 'https://www.jne.go.kr/main/main.do',
  }),
  createRegionalTemplate({
    regionId: 'gyeongnam',
    regionLabel: '경상남도교육청',
    shortName: '경남',
    domainHint: 'gne.go.kr',
    noticeUrl: 'https://www.gne.go.kr/index.gne?menuCd=DOM_000000135001001000',
    policyUrl: 'https://www.gne.go.kr/index.gne',
  }),
  createRegionalTemplate({
    regionId: 'jeju',
    regionLabel: '제주특별자치도교육청',
    shortName: '제주',
    domainHint: 'jje.go.kr',
    noticeUrl: 'https://www.jje.go.kr/index.jje?menuCd=DOM_000000103001001000',
    policyUrl: 'https://www.jje.go.kr/index.jje',
  }),
  {
    regionId: 'national',
    regionLabel: '전국 공통 표준 (교육부·법령)',
    domainHint: 'moe.go.kr / law.go.kr',
    description: '특정 시도와 무관하게 전국 초·중·고교에서 공통 활용하는 교육부·국가법령 기준 팩',
    pack: {
      schemaVersion: '1.0',
      packName: '전국 공통 학교 업무 표준 온보딩 팩',
      regionName: '전국 공통(교육부)',
      schoolName: '우리 학교',
      exportedAt: '2026-03-01T00:00:00.000Z',
      notices: [
        {
          url: 'https://www.moe.go.kr/boardCnts/listRenew.do?boardID=337&m=0303&s=moe',
          label: '교육부 공지사항 게시판',
          selected: true,
        },
        {
          url: 'https://www.law.go.kr/',
          label: '국가법령정보센터 (초·중등교육법 · 국가공무원 복무규정)',
          selected: false,
        },
      ],
      presetQuestions: makeStandardPresets('전국'),
    },
  },
];

export function getRegionalPackById(regionId: string): RegionalOnboardingTemplate {
  return (
    REGIONAL_ONBOARDING_PACKS.find((item) => item.regionId === regionId) ??
    REGIONAL_ONBOARDING_PACKS[0]
  );
}

export function buildSchoolOnboardingPack(params: {
  packName?: string;
  regionName?: string;
  schoolName: string;
  notices: NoticeSource[];
  presetQuestions: PresetQuestionItem[];
  includeFallbackTexts?: boolean;
}): SchoolOnboardingPack {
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

  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const cleanObj = { ...(parsed as Record<string, unknown>) };
    delete cleanObj.apiKey;
    delete cleanObj.api_key;
    delete cleanObj.schoolAccessCode;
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
