import { validateOnboardingPack } from '../schemas/qaSchemas';
import type {
  NoticeSource,
  PresetQuestionItem,
  RegionalOnboardingTemplate,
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

export const REGIONAL_ONBOARDING_PACKS: RegionalOnboardingTemplate[] = [
  {
    regionId: 'gyeongbuk',
    regionLabel: '경상북도교육청',
    domainHint: 'gbe.kr',
    description: '경북교육청 공지·학업성적·늘봄학교 링크 및 경북 시·군 출장·복무 질문 프리셋',
    pack: GYEONGBUK_DEFAULT_PACK,
  },
  {
    regionId: 'seoul',
    regionLabel: '서울특별시교육청',
    domainHint: 'sen.go.kr',
    description: '서울교육청 공지·학업성적관리·교원 복무 안내 링크 및 서울 현장 질문 프리셋',
    pack: {
      schemaVersion: '1.0',
      packName: '서울특별시교육청 학교 업무 표준 온보딩 팩',
      regionName: '서울특별시교육청',
      schoolName: '서울 우리 학교',
      exportedAt: '2026-03-01T00:00:00.000Z',
      notices: [
        {
          url: 'https://www.sen.go.kr/user/bbs/BD_selectBbsList.do?q_bbsSn=1044',
          label: '서울특별시교육청 공지사항 게시판',
          selected: true,
        },
        {
          url: 'https://www.sen.go.kr/sen/index.do',
          label: '서울특별시교육청 교육정책·학업성적 안내',
          selected: true,
        },
      ],
      presetQuestions: [
        {
          category: '학업성적',
          text: '지필평가 결시생(법정감염병·생리통·병결) 인정점 부여 비율과 증빙서류는?',
        },
        {
          category: '교직원 복무',
          text: '교원 연가·병가·특별휴가(경조사·모성보호시간) 나이스 결재 절차는?',
        },
        {
          category: '학생생활',
          text: '교외체험학습 신청 기한과 출석인정 일수 초과 시 처리 기준은?',
        },
        {
          category: '방과후·돌봄',
          text: '늘봄학교·방과후학교 개인위탁 외부강사 선정 및 계약 변경 심의 절차는?',
        },
      ],
    },
  },
  {
    regionId: 'gyeonggi',
    regionLabel: '경기도교육청',
    domainHint: 'goe.go.kr',
    description: '경기도교육청 공지·교육과정·복무 지침 링크 및 경기 현장 빈출 질문 프리셋',
    pack: {
      schemaVersion: '1.0',
      packName: '경기도교육청 학교 업무 표준 온보딩 팩',
      regionName: '경기도교육청',
      schoolName: '경기 우리 학교',
      exportedAt: '2026-03-01T00:00:00.000Z',
      notices: [
        {
          url: 'https://www.goe.go.kr/goe/na/ntt/selectNttList.do?mi=10523&bbsId=1761',
          label: '경기도교육청 공지사항 게시판',
          selected: true,
        },
        {
          url: 'https://www.goe.go.kr/goe/main.do',
          label: '경기도교육청 학업성적·생활교육 정책 자료',
          selected: true,
        },
      ],
      presetQuestions: [
        {
          category: '학업성적',
          text: '수행평가 미응시(질병·미인정 결석) 학생의 기본점수 및 추가 응시 기준은?',
        },
        {
          category: '교직원 복무',
          text: '경조사 휴가 일수 기준과 방학 중 근무조(교육공무원법 제41조 연수) 처리 절차는?',
        },
        {
          category: '출장·여비',
          text: '경기도 관내·관외 출장 여비(운임·일비·식비) 정산 및 공용차량 감액 기준은?',
        },
        {
          category: '학교운영위',
          text: '현장체험학습 및 방과후학교 운영계획 변경 시 학운위 심의·자문 대상 범위는?',
        },
      ],
    },
  },
  {
    regionId: 'busan',
    regionLabel: '부산광역시교육청',
    domainHint: 'pen.go.kr',
    description: '부산교육청 공지·학업성적·늘봄 안내 링크 및 부산 학교 현장 질문 프리셋',
    pack: {
      schemaVersion: '1.0',
      packName: '부산광역시교육청 학교 업무 표준 온보딩 팩',
      regionName: '부산광역시교육청',
      schoolName: '부산 우리 학교',
      exportedAt: '2026-03-01T00:00:00.000Z',
      notices: [
        {
          url: 'https://www.pen.go.kr/main/na/ntt/selectNttList.do?mi=30367&bbsId=2364',
          label: '부산광역시교육청 공지사항 게시판',
          selected: true,
        },
        {
          url: 'https://www.pen.go.kr/main/main.do',
          label: '부산광역시교육청 학사·복무·늘봄 정책 안내',
          selected: true,
        },
      ],
      presetQuestions: [
        {
          category: '학업성적',
          text: '지필평가 병결 및 법정감염병 등교중지 학생의 인정점 산출·결재 절차는?',
        },
        {
          category: '교직원 복무',
          text: '경조사 특별휴가 및 병가(연 6일 초과 시 진단서) 나이스 상신 기준은?',
        },
        {
          category: '방과후·늘봄',
          text: '늘봄학교 안전귀가 및 강사 교체 시 사전 안내·위원회 심의 절차는?',
        },
        {
          category: '예산·회계',
          text: '교내 행사·연수 협의회비 집행 시 품의서와 증빙서류(영수증·참석자 명단) 기준은?',
        },
      ],
    },
  },
  {
    regionId: 'daegu',
    regionLabel: '대구광역시교육청',
    domainHint: 'dge.go.kr',
    description: '대구교육청 공지·교육과정·복무 안내 링크 및 대구 학교 현장 질문 프리셋',
    pack: {
      schemaVersion: '1.0',
      packName: '대구광역시교육청 학교 업무 표준 온보딩 팩',
      regionName: '대구광역시교육청',
      schoolName: '대구 우리 학교',
      exportedAt: '2026-03-01T00:00:00.000Z',
      notices: [
        {
          url: 'https://www.dge.go.kr/main/na/ntt/selectNttList.do?mi=5186&bbsId=1047',
          label: '대구광역시교육청 공지사항 게시판',
          selected: true,
        },
        {
          url: 'https://www.dge.go.kr/main/main.do',
          label: '대구광역시교육청 학업성적·교원 복무 자료실',
          selected: true,
        },
      ],
      presetQuestions: [
        {
          category: '학업성적',
          text: '지필평가 당일 병결·출석인정 결석의 인정점 비율과 학업성적관리위원회 심의 절차는?',
        },
        {
          category: '교직원 복무',
          text: '조부모 사망 등 경조사 휴가 일수와 증빙서류 사후 제출 기한은?',
        },
        {
          category: '출장·여비',
          text: '대구 관내 출장(4시간 미만/이상) 여비 지급 기준과 연수 출장 처리 방법은?',
        },
        {
          category: '생활규정',
          text: '학생 출결(질병·미인정·출석인정) 증빙서류 제출 기한과 담임 마감 절차는?',
        },
      ],
    },
  },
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
      presetQuestions: [
        {
          category: '학업성적',
          text: '지필평가 당일 병결 학생의 인정점 산출 기준과 제출 서류 기한은?',
        },
        {
          category: '교직원 복무',
          text: '국가공무원 복무규정 기준 경조사 휴가 일수와 나이스 상신 절차는?',
        },
        {
          category: '출장·여비',
          text: '관내 출장과 관외 출장 여비 지급 기준 차이는?',
        },
        {
          category: '방과후·학운위',
          text: '방과후학교 강사 교체 시 학교운영위원회 심의 절차는?',
        },
      ],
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
