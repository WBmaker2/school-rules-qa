import type { CommitteePacketDraft, HwpxExportOptions } from '../../../types/rulesQa';
import {
  DEFAULT_HWPX_OPTIONS,
  IdCounter,
  SECTION_NAMESPACES,
  renderApprovalBoxTable,
  renderTable,
  renderTextParagraph,
  type TableCellSpec,
} from './qaSectionXml';

/**
 * Generates an official Korean school committee agenda + meeting minutes packet (.hwpx)
 * matching A4 width 48190 HWPUNIT.
 */
export function buildCommitteePacketSectionXml(
  draft: CommitteePacketDraft,
  schoolName: string,
  options: HwpxExportOptions = DEFAULT_HWPX_OPTIONS
): string {
  const ids = new IdCounter();
  const blocks: string[] = [];

  blocks.push(
    renderTextParagraph(`[의안 ${draft.agendaNumber}] ${draft.committeeName} 심의 안건지`, ids, {
      paraPr: 1,
      charPr: 1,
      includeSecPr: true,
      includePageFooter: options.includePageNumbers,
      footerLabel: `${schoolName} ${draft.committeeName} 심의 안건지`,
    })
  );

  if (options.approvalMode !== 'none') {
    const approvalXml = renderApprovalBoxTable(
      options.approvalMode,
      schoolName,
      draft.committeeName,
      ids
    );
    if (approvalXml) blocks.push(approvalXml);
  }

  // 1. 회의 및 안건 개요 표 (12190 + 36000 = 48190)
  blocks.push(renderTextParagraph('1. 심의 안건 개요', ids, { paraPr: 2, charPr: 2 }));
  const overviewRows: TableCellSpec[][] = [
    [
      { text: '안건명', charPr: 3, borderFill: 3 },
      { text: draft.title, charPr: 3, borderFill: 4 },
    ],
    [
      { text: '심의 기구', charPr: 3, borderFill: 3 },
      { text: `${schoolName} ${draft.committeeName}`, charPr: 4, borderFill: 2 },
    ],
    [
      { text: '회의 일시 / 장소', charPr: 3, borderFill: 3 },
      { text: `${draft.meetingDate}  |  ${draft.meetingPlace}`, charPr: 4, borderFill: 2 },
    ],
    [
      { text: '제안 이유', charPr: 3, borderFill: 3 },
      { text: draft.proposalReason, charPr: 4, borderFill: 2 },
    ],
  ];
  blocks.push(renderTable(['구분', '내용'], overviewRows, [12190, 36000], ids));

  // 2. 주요 골자
  blocks.push(renderTextParagraph('2. 주요 심의 내용 (골자)', ids, { paraPr: 2, charPr: 2 }));
  const points =
    draft.keyPoints.length > 0 ? draft.keyPoints : ['세부 내용은 붙임 신·구조문대비표 참조'];
  points.forEach((pt, idx) => {
    blocks.push(
      renderTextParagraph(`${idx + 1}) ${pt}`, ids, { paraPr: 3, charPr: 0 })
    );
  });

  // 3. 심의 의결 주문 & 회의록 요지 (pageBreak for clean minutes sheet)
  blocks.push(
    renderTextParagraph(`${draft.committeeName} 회의록 및 심의 결과`, ids, {
      paraPr: 1,
      charPr: 1,
      pageBreak: true,
    })
  );

  const minutesRows: TableCellSpec[][] = [
    [
      { text: '의결 주문', charPr: 3, borderFill: 3 },
      { text: draft.resolutionText, charPr: 3, borderFill: 4 },
    ],
    [
      { text: '회의 경과 및 협의 요지', charPr: 3, borderFill: 3 },
      { text: draft.minutesSummary, charPr: 4, borderFill: 2 },
    ],
  ];
  blocks.push(renderTable(['항목', '심의 기록'], minutesRows, [12190, 36000], ids));

  // 4. 참석 위원 서명부 (12000 + 12000 + 12000 + 12190 = 48190)
  blocks.push(renderTextParagraph('■ 참석 위원 확인 및 서명', ids, { paraPr: 2, charPr: 2 }));
  const roles =
    draft.memberRoles.length > 0
      ? draft.memberRoles
      : ['위원장(교감)', '간사(교무부장)', '위원', '위원', '위원'];

  const signRows: TableCellSpec[][] = roles.map((role) => [
    { text: role, charPr: 3, borderFill: 3 },
    { text: '', charPr: 4, borderFill: 2 },
    { text: '찬성 / 반대', charPr: 6, borderFill: 2 },
    { text: '(서명 또는 날인)', charPr: 6, borderFill: 2 },
  ]);
  blocks.push(
    renderTable(['직위 / 역할', '성명', '의견', '서명'], signRows, [14000, 12000, 10000, 12190], ids)
  );

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>
<hs:sec ${SECTION_NAMESPACES}>
${blocks.join('\n')}
</hs:sec>`;
}
