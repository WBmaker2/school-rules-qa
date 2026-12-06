import type { HwpxExportOptions, RevisionDraft } from '../../../types/rulesQa';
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
 * Generates an official Korean school regulation revision comparison table
 * (신·구조문대비표) in OWPML (.hwpx) format.
 * 3-column widths: 현행(16000) + 개정(안)(16000) + 개정 사유 및 근거(16190) = 48190 HWPUNIT.
 */
export function buildRevisionTableSectionXml(
  draft: RevisionDraft,
  schoolName: string,
  options: HwpxExportOptions = DEFAULT_HWPX_OPTIONS
): string {
  const ids = new IdCounter();
  const blocks: string[] = [];

  blocks.push(
    renderTextParagraph(`${draft.regulationName} 일부개정(안) 신·구조문대비표`, ids, {
      paraPr: 1,
      charPr: 1,
      includeSecPr: true,
      includePageFooter: options.includePageNumbers,
      footerLabel: `${schoolName} 신·구조문대비표`,
    })
  );

  if (options.approvalMode !== 'none') {
    const approvalXml = renderApprovalBoxTable(
      options.approvalMode,
      schoolName,
      draft.committeeName || '규정 개정 심의안',
      ids
    );
    if (approvalXml) blocks.push(approvalXml);
  }

  const createdDate = new Date(draft.generatedAt).toLocaleDateString('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  blocks.push(
    renderTextParagraph(
      `기관명: ${schoolName}  |  심의 기구: ${draft.committeeName}  |  작성일: ${createdDate}`,
      ids,
      { paraPr: 1, charPr: 6 }
    )
  );

  // 1. 개정 개요 표
  blocks.push(renderTextParagraph('1. 규정 개정 취지 및 시행 예정일', ids, { paraPr: 2, charPr: 2 }));
  const overviewRows: TableCellSpec[][] = [
    [
      { text: '개정 대상 규정', charPr: 3, borderFill: 3 },
      { text: draft.regulationName, charPr: 4, borderFill: 2 },
    ],
    [
      { text: '개정 취지 요약', charPr: 3, borderFill: 3 },
      { text: draft.summaryReason, charPr: 4, borderFill: 2 },
    ],
    [
      { text: '시행 예정일', charPr: 3, borderFill: 3 },
      { text: draft.effectiveDateProposal, charPr: 3, borderFill: 4 },
    ],
  ];
  blocks.push(renderTable(['항목', '내용'], overviewRows, [11190, 37000], ids));

  // 2. 신·구조문대비표 (3열: 16000 + 16000 + 16190 = 48190)
  blocks.push(renderTextParagraph('2. 신·구조문대비표', ids, { paraPr: 2, charPr: 2 }));
  const comparisonRows: TableCellSpec[][] =
    draft.rows.length > 0
      ? draft.rows.map((row) => [
          {
            text: `[${row.articleRef}]\n${row.currentClause}`,
            charPr: 4,
            borderFill: 2,
          },
          {
            text: `[${row.articleRef}]\n${row.proposedClause}`,
            charPr: 3,
            borderFill: 4,
          },
          {
            text: `• 사유: ${row.revisionReason}\n• 근거: ${row.basisNotice}`,
            charPr: 4,
            borderFill: 2,
          },
        ])
      : [
          [
            { text: '현행 조문 없음', charPr: 6, borderFill: 2 },
            { text: '개정안 없음', charPr: 6, borderFill: 2 },
            { text: '-', charPr: 6, borderFill: 2 },
          ],
        ];

  blocks.push(
    renderTable(
      ['현 행', '개 정 (안)', '개정 사유 및 근거 공지'],
      comparisonRows,
      [16000, 16000, 16190],
      ids
    )
  );

  // 3. 부칙 안내
  blocks.push(renderTextParagraph('3. 부칙 및 위원회 심의 유의사항', ids, { paraPr: 2, charPr: 2 }));
  blocks.push(
    renderTextParagraph(
      `• 부칙(시행일): 본 개정 규정은 ${draft.effectiveDateProposal}부터 시행한다.`,
      ids,
      { paraPr: 3, charPr: 0 }
    )
  );
  blocks.push(
    renderTextParagraph(
      '• 본 대비표는 AI 교차 검증 초안입니다. 최종 공포 전 관련 위원회 심의 및 교직원 의견 수렴 절차를 거쳐 확정하시기 바랍니다.',
      ids,
      { paraPr: 3, charPr: 6 }
    )
  );

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>
<hs:sec ${SECTION_NAMESPACES}>
${blocks.join('\n')}
</hs:sec>`;
}
