export interface MonthlyBriefingTask {
  id: string;
  label: string;
  category: string;
}

export interface MonthlyAcademicBriefing {
  month: number; // 1..12
  themeTitle: string;
  summary: string;
  focusCategories: string[];
  checklist: MonthlyBriefingTask[];
  recommendedQuestions: string[];
}

export const ACADEMIC_CALENDAR_BRIEFINGS: MonthlyAcademicBriefing[] = [
  {
    month: 1,
    themeTitle: '방학 중 복무(41조 연수) · 학년도말 성적/인수인계 준비',
    summary: '동계 방학 중 교원 연수(교육공무원법 제41조) 처리와 차년도 규정 개정 사전 점검 시기입니다.',
    focusCategories: ['복무', '학업성적'],
    checklist: [
      { id: 'm1-1', label: '방학 중 교육공무원법 제41조 연수 나이스 승인 및 복무 점검', category: '복무' },
      { id: 'm1-2', label: '차년도 학업성적관리규정 개정 사항 사전 취합', category: '학업성적' },
    ],
    recommendedQuestions: [
      '방학 중 교육공무원법 제41조 연수 신청 절차와 해외 연수 시 유의사항은?',
      '학년도 말 업무 인수인계서 작성 시 필수 첨부 규정 근거는 무엇인가요?',
    ],
  },
  {
    month: 2,
    themeTitle: '학년말 마감 · 전입 교사 인수인계 · 신학년도 규정 확정',
    summary: '졸업·수료 학적 마감과 전입 교사 온보딩, 신학년도 시행지침 일괄 감사 핵심 시기입니다.',
    focusCategories: ['학업성적', '방과후/돌봄'],
    checklist: [
      { id: 'm2-1', label: '신학년도 교육청 학업성적관리 시행지침과 본교 규정 일괄 감사 실행', category: '학업성적' },
      { id: 'm2-2', label: '방과후·늘봄학교 강사 계약 및 학교운영위원회 심의 완료', category: '방과후/돌봄' },
    ],
    recommendedQuestions: [
      '신학년도 방과후·늘봄학교 강사 선정 및 학운위 심의 절차는?',
      '전입 교사가 3월 첫 주에 꼭 확인해야 할 출결·복무 규정은?',
    ],
  },
  {
    month: 3,
    themeTitle: '새 학기 규정 공포 · 학업성적관리위원회 · 교외체험학습 안내',
    summary: '신학년도 학업성적관리규정·학생생활규정 확정 공포 및 학부모 가정통신문 안내 시기입니다.',
    focusCategories: ['학업성적', '생활규정', '방과후/돌봄'],
    checklist: [
      { id: 'm3-1', label: '학업성적관리위원회 심의 및 신학년도 평가계획 공지', category: '학업성적' },
      { id: 'm3-2', label: '교외체험학습 신청 기한·연간 인정 일수 가정통신문 발송', category: '생활규정' },
    ],
    recommendedQuestions: [
      '신학년도 학업성적관리규정 개정 시 학업성적관리위원회 심의 절차는?',
      '교외체험학습 사전 신청 기한과 출석인정 최대 일수는 몇 일인가요?',
    ],
  },
  {
    month: 4,
    themeTitle: '1학기 1차 지필평가 · 결시생 인정점 · 평가 보안 관리',
    summary: '중간고사(1차 지필평가) 출제 보안, 병결·법정감염병 결시생 인정점 산출 점검 시기입니다.',
    focusCategories: ['학업성적'],
    checklist: [
      { id: 'm4-1', label: '지필평가 병결(80%) vs 법정감염병 등교중지(100%) 인정점 기준 재확인', category: '학업성적' },
      { id: 'm4-2', label: '성적 이의신청 기간 및 증빙서류(진단서 5일 이내) 안내', category: '학업성적' },
    ],
    recommendedQuestions: [
      '지필평가 당일 병결(또는 법정감염병 등교중지) 학생의 인정점 산출 기준은?',
      '지필평가 결시 시 약봉투나 처방전만으로 인정점 부여가 가능한가요?',
    ],
  },
  {
    month: 5,
    themeTitle: '현장체험학습 · 스승의날 청탁금지법 · 출장 여비 정산',
    summary: '수련활동·현장체험학습 안전 계약, 관내·관외 출장 여비 정산 및 청렴 복무 점검 시기입니다.',
    focusCategories: ['예산/회계', '복무'],
    checklist: [
      { id: 'm5-1', label: '현장체험학습 인솔 교사 출장 여비 및 안전요원 배치 기준 확인', category: '예산/회계' },
      { id: 'm5-2', label: '경조사·공가·연가 나이스 증빙서류 첨부 기준 점검', category: '복무' },
    ],
    recommendedQuestions: [
      '관내 출장과 관외 출장 여비 지급 기준 및 공용차량 감액 기준은?',
      '경조사 휴가 일수와 나이스 복무 상신 시 증빙서류는?',
    ],
  },
  {
    month: 6,
    themeTitle: '1학기 2차 지필평가 · 수행평가 미응시 처리 · 학기말 성적 산출',
    summary: '기말고사(2차 지필평가)와 수행평가 결시자 기본점수 부여 및 학교생활기록부 점검 시기입니다.',
    focusCategories: ['학업성적'],
    checklist: [
      { id: 'm6-1', label: '1차·2차 지필평가 모두 결시한 학생의 인정점 산출 기준 확인', category: '학업성적' },
      { id: 'm6-2', label: '수행평가 미응시(질병·미인정) 기본점수 부여 조항 대조', category: '학업성적' },
    ],
    recommendedQuestions: [
      '1차·2차 지필평가 모두 병결한 학생의 인정점 산출 기준은 어떻게 되나요?',
      '수행평가 미응시 학생의 기본점수 및 추가 응시 기회 부여 기준은?',
    ],
  },
  {
    month: 7,
    themeTitle: '1학기 성적 마감 · 하계 방학 근무조 · 41조 연수 승인',
    summary: '1학기 생활기록부 마감과 하계 방학 중 복무(41조 연수·병가·연가) 결재 처리 시기입니다.',
    focusCategories: ['학업성적', '복무'],
    checklist: [
      { id: 'm7-1', label: '학기말 성적 이의신청 종료 및 학교장 결재 완료 확인', category: '학업성적' },
      { id: 'm7-2', label: '하계 방학 중 교육공무원법 제41조 연수 및 근무조 편성 결재', category: '복무' },
    ],
    recommendedQuestions: [
      '여름방학 중 교육공무원법 제41조 연수 상신 시 결재선과 유의사항은?',
      '학기말 성적 산출 후 오류 발견 시 정정 대장 및 위원회 심의 절차는?',
    ],
  },
  {
    month: 8,
    themeTitle: '2학기 개학 준비 · 방과후/늘봄 강사 변경 · 예산 중간 점검',
    summary: '2학기 방과후·늘봄학교 프로그램 개편, 강사 교체 학운위 심의 및 출결 규정 정비 시기입니다.',
    focusCategories: ['방과후/돌봄', '예산/회계'],
    checklist: [
      { id: 'm8-1', label: '2학기 방과후·늘봄 강사 교체 및 수강료 변경 학운위 심의 확인', category: '방과후/돌봄' },
      { id: 'm8-2', label: '2학기 행사·협의회비 예산 품의 및 집행 증빙 기준 점검', category: '예산/회계' },
    ],
    recommendedQuestions: [
      '방과후학교 강사 교체 시 학교운영위원회 심의 절차는?',
      '교내 협의회비 집행 시 필수 증빙서류와 1인당 단가 제한 기준은?',
    ],
  },
  {
    month: 9,
    themeTitle: '2학기 평가계획 안내 · 가을 현장체험학습 · 학생 출결 관리',
    summary: '2학기 평가계획 확정 공지, 추석 연휴 전후 교외체험학습 및 출결 마감 점검 시기입니다.',
    focusCategories: ['학업성적', '생활규정'],
    checklist: [
      { id: 'm9-1', label: '2학기 지필·수행평가 계획 변경 사항 위원회 심의 및 공지', category: '학업성적' },
      { id: 'm9-2', label: '질병결석·출석인정결석·미인정결석 증빙 기한 확인', category: '생활규정' },
    ],
    recommendedQuestions: [
      '학생 출결(질병·출석인정·미인정) 증빙서류 제출 기한은 며칠인가요?',
      '2학기 평가계획 변경 시 학부모 사전 안내 기한은 어떻게 되나요?',
    ],
  },
  {
    month: 10,
    themeTitle: '2학기 1차 지필평가 · 독감 유행기 법정감염병 등교중지 대응',
    summary: '환절기 인플루엔자 등 법정감염병 확산 시 출석인정 결석 및 100% 인정점 적용 핵심 시기입니다.',
    focusCategories: ['학업성적', '생활규정'],
    checklist: [
      { id: 'm10-1', label: '인플루엔자 등 법정감염병 등교중지 출석인정·인정점 100% 기준 재공지', category: '학업성적' },
      { id: 'm10-2', label: '교직원 병가(연 6일 초과 시 진단서) 및 보결 수당 규정 확인', category: '복무' },
    ],
    recommendedQuestions: [
      '독감(인플루엔자) 등교중지 학생의 지필평가 인정점과 필요 서류는?',
      '교직원 병가 연 6일 초과 시 진단서 제출 및 복무 처리 절차는?',
    ],
  },
  {
    month: 11,
    themeTitle: '수능·학기말 평가 준비 · 차년도 예산 편성 · 규정 개정 의견 수렴',
    summary: '학년말 지필평가 운영, 차년도 학교회계 본예산 편성 및 학교 규정 개정 의견 수렴 시기입니다.',
    focusCategories: ['학업성적', '예산/회계'],
    checklist: [
      { id: 'm11-1', label: '수능·학년말 지필평가 감독 복무 및 출장 처리 기준 확인', category: '복무' },
      { id: 'm11-2', label: '올해 누적된 규정 상충 항목 일괄 감사 및 개정 초안 취합', category: '학업성적' },
    ],
    recommendedQuestions: [
      '학년말 규정 개정 시 교직원 의견 수렴 및 학교운영위원회 심의 절차는?',
      '차년도 학교회계 예산 편성 시 학교운영위원회 심의 기한은?',
    ],
  },
  {
    month: 12,
    themeTitle: '2학기 성적 마감 · 연말 복무 정산 · 업무 인수인계 FAQ집 발행',
    summary: '연간 성적·출결 마감, 교직원 연가보상/복무 점검 및 내년 담당자용 인수인계 FAQ집(.hwpx) 정리 시기입니다.',
    focusCategories: ['학업성적', '복무', '기타'],
    checklist: [
      { id: 'm12-1', label: '2학기 지필·수행평가 마감 및 생활기록부 입력 완료 점검', category: '학업성적' },
      { id: 'm12-2', label: '세션 FAQ 인수인계집(.hwpx) 및 전체 워크스페이스 백업 저장', category: '기타' },
    ],
    recommendedQuestions: [
      '2학기 기말평가 결시생 인정점 산출 및 위원회 최종 결재 절차는?',
      '연말 경조사 휴가 및 병가·연가 잔여 일수 마감 처리 유의사항은?',
    ],
  },
];

export function getMonthlyBriefing(month: number): MonthlyAcademicBriefing {
  const clamped = ((month - 1) % 12 + 12) % 12;
  return ACADEMIC_CALENDAR_BRIEFINGS[clamped] ?? ACADEMIC_CALENDAR_BRIEFINGS[2];
}
