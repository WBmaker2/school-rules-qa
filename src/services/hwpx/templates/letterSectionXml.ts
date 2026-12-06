import type { HwpxExportOptions, NoticeLetterDraft } from '../../../types/rulesQa';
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
 * Generates an official Korean school parent notice letter (가정통신문)
 * or staff briefing handout (교직원 전달연수 안내문) in OWPML (.hwpx) format.
 * Total table widths strictly sum to 48190 HWPUNIT.
 */
export function buildNoticeLetterSectionXml(
  draft: NoticeLetterDraft,
  schoolName: string,
  options: HwpxExportOptions = DEFAULT_HWPX_OPTIONS
): string {
  const ids = new IdCounter();
  const blocks: string[] = [];

  const docBadge = draft.docType === 'parent_letter' ? '가정통신문' : '교직원 전달연수 안내';

  blocks.push(
    renderTextParagraph(`${schoolName} ${docBadge} (${draft.issueNumber})`, ids, {
      paraPr: 1,
      charPr: 6,
      includeSecPr: true,
      includePageFooter: options.includePageNumbers,
      footerLabel: `${schoolName} ${docBadge}`,
    })
  );

  blocks.push(renderTextParagraph(draft.title, ids, { paraPr: 1, charPr: 1 }));

  if (options.approvalMode !== 'none' && draft.docType === 'staff_notice') {
    const approvalXml = renderApprovalBoxTable(
      options.approvalMode,
      schoolName,
      draft.contactDepartment || '교무기획부',
      ids
    );
    if (approvalXml) blocks.push(approvalXml);
  }

  // Greeting
  blocks.push(renderTextParagraph(draft.recipientLabel, ids, { paraPr: 2, charPr: 2 }));
  blocks.push(renderTextParagraph(draft.greeting, ids, { paraPr: 0, charPr: 0 }));

  // Meta bar table (12190 + 36000 = 48190)
  const metaRows: TableCellSpec[][] = [
    [
      { text: '적용(시행) 시기', charPr: 3, borderFill: 3 },
      { text: draft.effectiveDate, charPr: 3, borderFill: 4 },
    ],
    [
      { text: '담당 부서 / 문의', charPr: 3, borderFill: 3 },
      { text: draft.contactDepartment, charPr: 4, borderFill: 2 },
    ],
  ];
  blocks.push(renderTable(['구분', '안내 사항'], metaRows, [12190, 36000], ids));

  // Key highlights
  blocks.push(renderTextParagraph('■ 주요 변경 및 안내 사항', ids, { paraPr: 2, charPr: 2 }));
  const highlightRows: TableCellSpec[][] =
    draft.highlights.length > 0
      ? draft.highlights.map((h) => [
          { text: h.heading, charPr: 3, borderFill: 3 },
          { text: h.detail, charPr: 4, borderFill: 2 },
        ])
      : [[{ text: '안내 사항', charPr: 3, borderFill: 3 }, { text: '-', charPr: 4, borderFill: 2 }]];
  blocks.push(renderTable(['핵심 항목', '상세 안내'], highlightRows, [15190, 33000], ids));

  // Q&A section
  if (draft.qaItems.length > 0) {
    blocks.push(renderTextParagraph('■ 자주 묻는 질문 (Q&A)', ids, { paraPr: 2, charPr: 2 }));
    const qaRows: TableCellSpec[][] = draft.qaItems.map((qa, idx) => [
      { text: `Q${idx + 1}. ${qa.question}`, charPr: 3, borderFill: 3 },
      { text: `A. ${qa.answer}`, charPr: 4, borderFill: 2 },
    ]);
    blocks.push(renderTable(['질문', '안내 답변'], qaRows, [17190, 31000], ids));
  }

  // Closing & Principal signature line
  blocks.push(renderTextParagraph(draft.closingNote, ids, { paraPr: 2, charPr: 0 }));
  const todayLabel = new Date(draft.generatedAt).toLocaleDateString('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  blocks.push(renderTextParagraph(todayLabel, ids, { paraPr: 1, charPr: 0 }));
  blocks.push(renderTextParagraph(`${schoolName}장 (직인생략)`, ids, { paraPr: 1, charPr: 1 }));

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>
<hs:sec ${SECTION_NAMESPACES}>
${blocks.join('\n')}
</hs:sec>`;
}
