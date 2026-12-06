import type {
  ChatMessage,
  CrossCheckVerdict,
  HwpxApprovalMode,
  HwpxExportOptions,
} from '../../../types/rulesQa';
import { escapeXml, splitParagraphLines } from '../xmlEscape';

// A4 body width: 59528 - 5669 (left) - 5669 (right) = 48190 HWPUNIT
export const A4_CONTENT_WIDTH = 48190;

export const DEFAULT_HWPX_OPTIONS: HwpxExportOptions = {
  approvalMode: '3col',
  includePageNumbers: true,
};

export const SECTION_NAMESPACES =
  'xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hp10="http://www.hancom.co.kr/hwpml/2016/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" xmlns:hhs="http://www.hancom.co.kr/hwpml/2011/history" xmlns:hm="http://www.hancom.co.kr/hwpml/2011/master-page" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf/" xmlns:ooxmlchart="http://www.hancom.co.kr/hwpml/2016/ooxmlchart" xmlns:hwpunitchar="http://www.hancom.co.kr/hwpml/2016/HwpUnitChar" xmlns:epub="http://www.idpf.org/2007/ops" xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0"';

export const SEC_PR_XML = `<hp:secPr id="" textDirection="HORIZONTAL" spaceColumns="1134" tabStop="8000" outlineShapeIDRef="1" memoShapeIDRef="0" textVerticalWidthHead="0" masterPageCnt="0">
          <hp:grid lineGrid="0" charGrid="0" wonggojiFormat="0"/>
          <hp:startNum pageStartsOn="BOTH" page="0" pic="0" tbl="0" equation="0"/>
          <hp:visibility hideFirstHeader="0" hideFirstFooter="0" hideFirstMasterPage="0" border="SHOW_ALL" fill="SHOW_ALL" hideFirstPageNum="0" hideFirstEmptyLine="0" showLineNumber="0"/>
          <hp:pagePr landscape="WIDELY" width="59528" height="84188" gutterType="LEFT_ONLY">
            <hp:margin header="4252" footer="4252" gutter="0" left="5669" right="5669" top="5669" bottom="4252"/>
          </hp:pagePr>
          <hp:footNotePr>
            <hp:autoNumFormat type="DIGIT" userChar="" prefixChar="" suffixChar=")" supscript="0"/>
            <hp:noteLine length="-1" type="SOLID" width="0.12 mm" color="#000000"/>
            <hp:noteSpacing betweenNotes="283" belowLine="567" aboveLine="850"/>
            <hp:numbering type="CONTINUOUS" newNum="1"/>
            <hp:placement place="EACH_COLUMN" beneathText="0"/>
          </hp:footNotePr>
          <hp:endNotePr>
            <hp:autoNumFormat type="DIGIT" userChar="" prefixChar="" suffixChar=")" supscript="0"/>
            <hp:noteLine length="14692344" type="SOLID" width="0.12 mm" color="#000000"/>
            <hp:noteSpacing betweenNotes="0" belowLine="567" aboveLine="850"/>
            <hp:numbering type="CONTINUOUS" newNum="1"/>
            <hp:placement place="END_OF_DOCUMENT" beneathText="0"/>
          </hp:endNotePr>
          <hp:pageBorderFill type="BOTH" borderFillIDRef="1" textBorder="PAPER" headerInside="0" footerInside="0" fillArea="PAPER">
            <hp:offset left="1417" right="1417" top="1417" bottom="1417"/>
          </hp:pageBorderFill>
        </hp:secPr>`;

export function getVerdictKoreanLabel(verdict: CrossCheckVerdict): string {
  switch (verdict) {
    case 'MATCH':
      return '규정·공지 일치 (정상 적용 가능)';
    case 'NOTICE_SUPERSEDES':
      return '교육청 최신 공지 우선 적용 주의';
    case 'CONFLICT_REVIEW_NEEDED':
      return '학교 규정 상충 · 개정 검토 필요';
    case 'INSUFFICIENT_DATA':
      return '자료 미확인 (추가 근거 확인 필요)';
  }
}

export function getModeKoreanLabel(mode: ChatMessage['mode']): string {
  switch (mode) {
    case 'school_only':
      return '우리 학교 규정집 단독 조회';
    case 'notice_only':
      return '교육청 공지 URL 단독 조회';
    case 'cross_check':
      return '학교 규정 + 교육청 공지 교차 검증';
  }
}

export interface ParagraphOpts {
  paraPr?: number;
  charPr?: number;
  pageBreak?: boolean;
  includeSecPr?: boolean;
  includePageFooter?: boolean;
  footerLabel?: string;
}

export class IdCounter {
  private value = 1000;
  next(): number {
    this.value += 1;
    return this.value;
  }
}

export function buildFooterCtrlXml(ids: IdCounter, label = ''): string {
  const footerId = ids.next();
  const pid = ids.next();
  const prefix = label ? `${escapeXml(label)}  |  - ` : '- ';
  return `<hp:ctrl>
          <hp:footer id="${footerId}" applyPageType="BOTH">
            <hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">
              <hp:p id="${pid}" paraPrIDRef="1" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
                <hp:run charPrIDRef="6"><hp:t>${prefix}</hp:t><hp:ctrl><hp:autoNum num="1" numType="PAGE"><hp:autoNumFormat type="DIGIT" userChar="" prefixChar="" suffixChar="" supscript="0"/></hp:autoNum></hp:ctrl><hp:t> -</hp:t></hp:run>
              </hp:p>
            </hp:subList>
          </hp:footer>
        </hp:ctrl>`;
}

export function renderTextParagraph(
  text: string,
  ids: IdCounter,
  opts: ParagraphOpts = {}
): string {
  const paraPr = opts.paraPr ?? 0;
  const charPr = opts.charPr ?? 0;
  const pageBreak = opts.pageBreak ? '1' : '0';
  const lines = splitParagraphLines(text);

  return lines
    .map((line, lineIdx) => {
      const pid = ids.next();
      const pb = lineIdx === 0 ? pageBreak : '0';
      const secPr = lineIdx === 0 && opts.includeSecPr ? SEC_PR_XML : '';
      const footerCtrl =
        lineIdx === 0 && opts.includePageFooter
          ? buildFooterCtrlXml(ids, opts.footerLabel)
          : '';
      return `  <hp:p id="${pid}" paraPrIDRef="${paraPr}" styleIDRef="0" pageBreak="${pb}" columnBreak="0" merged="0">
    <hp:run charPrIDRef="${charPr}">${secPr}${footerCtrl}<hp:t>${escapeXml(line)}</hp:t></hp:run>
  </hp:p>`;
    })
    .join('\n');
}

export interface TableCellSpec {
  text: string;
  charPr?: number;
  paraPr?: number;
  borderFill?: number;
  height?: number;
}

export function renderTable(
  headers: string[] | null,
  rows: TableCellSpec[][],
  colWidths: number[],
  ids: IdCounter
): string {
  const totalWidth = colWidths.reduce((a, b) => a + b, 0);
  if (totalWidth !== A4_CONTENT_WIDTH) {
    const diff = A4_CONTENT_WIDTH - totalWidth;
    colWidths = [...colWidths];
    colWidths[colWidths.length - 1] += diff;
  }

  const allRows: TableCellSpec[][] = headers
    ? [
        headers.map((h) => ({
          text: h,
          charPr: 3,
          paraPr: 5,
          borderFill: 3,
        })),
        ...rows,
      ]
    : rows;

  const rowCnt = allRows.length;
  const colCnt = colWidths.length;
  const tblId = ids.next();
  const wrapperPid = ids.next();
  const totalHeight = allRows.reduce((sum, row) => sum + (row[0]?.height ?? 1800), 0);

  const trsXml = allRows
    .map((row, rowIdx) => {
      const rowHeight = row[0]?.height ?? 1800;
      const tcsXml = row
        .map((cell, colIdx) => {
          const width = colWidths[colIdx];
          const bf = cell.borderFill ?? 2;
          const cp = cell.charPr ?? 4;
          const pp = cell.paraPr ?? 4;
          const subLines = splitParagraphLines(cell.text)
            .map(
              (line) => `            <hp:p id="${ids.next()}" paraPrIDRef="${pp}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
              <hp:run charPrIDRef="${cp}"><hp:t>${escapeXml(line)}</hp:t></hp:run>
            </hp:p>`
            )
            .join('\n');

          return `        <hp:tc name="" header="${headers && rowIdx === 0 ? '1' : '0'}" hasMargin="1" protect="0" editable="0" dirty="0" borderFillIDRef="${bf}">
          <hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">
${subLines}
          </hp:subList>
          <hp:cellAddr colAddr="${colIdx}" rowAddr="${rowIdx}"/>
          <hp:cellSpan colSpan="1" rowSpan="1"/>
          <hp:cellSz width="${width}" height="${rowHeight}"/>
          <hp:cellMargin left="180" right="180" top="120" bottom="120"/>
        </hp:tc>`;
        })
        .join('\n');
      return `      <hp:tr>\n${tcsXml}\n      </hp:tr>`;
    })
    .join('\n');

  return `  <hp:p id="${wrapperPid}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="0">
      <hp:tbl id="${tblId}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="${headers ? '1' : '0'}" rowCnt="${rowCnt}" colCnt="${colCnt}" cellSpacing="0" borderFillIDRef="1" noAdjust="0">
        <hp:sz width="${A4_CONTENT_WIDTH}" widthRelTo="ABSOLUTE" height="${totalHeight}" heightRelTo="ABSOLUTE" protect="0"/>
        <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>
        <hp:outMargin left="0" right="0" top="100" bottom="160"/>
        <hp:inMargin left="180" right="180" top="120" bottom="120"/>
${trsXml}
      </hp:tbl>
      <hp:t/>
    </hp:run>
  </hp:p>`;
}

/**
 * Renders an official Korean administrative approval box (결재란)
 * aligned to the right side of the A4 content width (total strictly 48190 HWPUNIT).
 * Default: 3col (담당 · 교감 · 교장), optional: 4col (담당 · 부장 · 교감 · 교장).
 */
export function renderApprovalBoxTable(
  mode: HwpxApprovalMode,
  schoolName: string,
  docCategoryLabel: string,
  ids: IdCounter
): string | null {
  if (mode === 'none') return null;

  const roles = mode === '4col' ? ['담당', '부장', '교감', '교장'] : ['담당', '교감', '교장'];
  const roleWidth = 5800;
  const labelWidth = 2800;
  const approvalTotalWidth = labelWidth + roleWidth * roles.length;
  const leftSpacerWidth = A4_CONTENT_WIDTH - approvalTotalWidth;

  const colWidths = [leftSpacerWidth, labelWidth, ...roles.map(() => roleWidth)];

  const headerRow: TableCellSpec[] = [
    {
      text: `${schoolName} · ${docCategoryLabel}`,
      charPr: 6,
      paraPr: 4,
      borderFill: 1,
      height: 1500,
    },
    { text: '결재', charPr: 3, paraPr: 5, borderFill: 3, height: 1500 },
    ...roles.map((r) => ({
      text: r,
      charPr: 3,
      paraPr: 5,
      borderFill: 3,
      height: 1500,
    })),
  ];

  const signRow: TableCellSpec[] = [
    { text: '', charPr: 6, paraPr: 4, borderFill: 1, height: 2800 },
    { text: '서명', charPr: 6, paraPr: 5, borderFill: 3, height: 2800 },
    ...roles.map(() => ({
      text: '',
      charPr: 4,
      paraPr: 5,
      borderFill: 2,
      height: 2800,
    })),
  ];

  return renderTable(null, [headerRow, signRow], colWidths, ids);
}

function renderMessageBodyBlocks(
  message: ChatMessage,
  schoolName: string,
  ids: IdCounter,
  options: {
    isFirstSection: boolean;
    pageBreakBefore?: boolean;
    itemIndex?: number;
    exportOptions: HwpxExportOptions;
  }
): string[] {
  const blocks: string[] = [];
  const answer = message.answer;
  const headingPrefix =
    options.itemIndex !== undefined ? `[질의 ${options.itemIndex}] ` : '';

  blocks.push(
    renderTextParagraph(`${headingPrefix}학교 규정 · 교육청 공지 업무 근거 확인서`, ids, {
      paraPr: 1,
      charPr: 1,
      includeSecPr: options.isFirstSection,
      includePageFooter: options.isFirstSection && options.exportOptions.includePageNumbers,
      footerLabel: `${schoolName} 업무 근거 확인서`,
      pageBreak: options.pageBreakBefore,
    })
  );

  // Optional official approval box (only on single report or first section)
  if (options.isFirstSection && options.exportOptions.approvalMode !== 'none') {
    const approvalXml = renderApprovalBoxTable(
      options.exportOptions.approvalMode,
      schoolName,
      '내부결재 참고',
      ids
    );
    if (approvalXml) blocks.push(approvalXml);
  }

  const reviewedAt = new Date(message.createdAt).toLocaleString('ko-KR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  blocks.push(
    renderTextParagraph(
      `기관명: ${schoolName}  |  검토 일시: ${reviewedAt}  |  검증 모드: ${getModeKoreanLabel(message.mode)}`,
      ids,
      { paraPr: 1, charPr: 6 }
    )
  );

  // 1. 질의 개요 및 판정 요약 표
  blocks.push(renderTextParagraph('1. 질의 내용 및 교차 검증 판정 요약', ids, { paraPr: 2, charPr: 2 }));

  const verdictLabel = answer
    ? getVerdictKoreanLabel(answer.verdict)
    : '응답 데이터 없음';
  const verdictBorderFill =
    answer?.verdict === 'CONFLICT_REVIEW_NEEDED' || answer?.verdict === 'NOTICE_SUPERSEDES'
      ? 5
      : 4;
  const verdictCharPr =
    answer?.verdict === 'CONFLICT_REVIEW_NEEDED' || answer?.verdict === 'NOTICE_SUPERSEDES'
      ? 5
      : 3;

  const summaryRows: TableCellSpec[][] = [
    [
      { text: '질의 내용', charPr: 3, borderFill: 3 },
      { text: message.question, charPr: 4, borderFill: 2 },
    ],
    [
      { text: '교차 검증 판정', charPr: 3, borderFill: 3 },
      { text: verdictLabel, charPr: verdictCharPr, borderFill: verdictBorderFill },
    ],
    [
      { text: '핵심 결론 요약', charPr: 3, borderFill: 3 },
      { text: answer?.summaryAnswer ?? message.errorMessage ?? '-', charPr: 4, borderFill: 2 },
    ],
  ];

  if (answer?.conflictDetail) {
    summaryRows.push([
      { text: '규정·공지 상충 내용', charPr: 5, borderFill: 5 },
      { text: answer.conflictDetail, charPr: 4, borderFill: 5 },
    ]);
  }

  blocks.push(renderTable(['항목', '검토 결과'], summaryRows, [11190, 37000], ids));

  // 2. 우리 학교 규정 근거 표
  blocks.push(renderTextParagraph('2. 우리 학교 규정집 근거 조항', ids, { paraPr: 2, charPr: 2 }));
  if (answer && answer.schoolRuleRefs.length > 0) {
    const ruleRows: TableCellSpec[][] = answer.schoolRuleRefs.map((ref) => [
      { text: ref.docName, charPr: 4 },
      { text: ref.articleRef + (ref.pageNumber ? ` (p.${ref.pageNumber})` : ''), charPr: 3 },
      {
        text: `"${ref.exactQuote}"\n→ 실무 해석: ${ref.interpretation}`,
        charPr: 4,
      },
    ]);
    blocks.push(
      renderTable(
        ['문서명', '근거 조항', '원문 발췌 및 실무 해석'],
        ruleRows,
        [11000, 9190, 28000],
        ids
      )
    );
  } else {
    blocks.push(
      renderTextParagraph('• 해당 질의와 직접 일치하는 학교 규정 조항이 확인되지 않았습니다.', ids, {
        paraPr: 3,
        charPr: 6,
      })
    );
  }

  // 3. 교육청 최신 공지 근거 표
  blocks.push(renderTextParagraph('3. 교육청 최신 공지 및 지침 근거', ids, { paraPr: 2, charPr: 2 }));
  if (answer && answer.officeNoticeRefs.length > 0) {
    const noticeRows: TableCellSpec[][] = answer.officeNoticeRefs.map((ref) => [
      {
        text: `${ref.noticeTitle}${ref.effectiveDate ? `\n(시행일: ${ref.effectiveDate})` : ''}`,
        charPr: 3,
      },
      { text: ref.url || '첨부 문서/붙여넣기 본문', charPr: 6 },
      {
        text: `${ref.keyChange}\n원문: "${ref.exactQuote}"`,
        charPr: 4,
      },
    ]);
    blocks.push(
      renderTable(
        ['공지 제목 / 시행일', '원문 출처(URL)', '핵심 지침 및 원문 발췌'],
        noticeRows,
        [12000, 12190, 24000],
        ids
      )
    );
  } else {
    blocks.push(
      renderTextParagraph('• 연계된 교육청 공지 근거가 없거나 규정 단독 조회 모드입니다.', ids, {
        paraPr: 3,
        charPr: 6,
      })
    );
  }

  // 4. 담당자 실무 처리 체크리스트
  blocks.push(renderTextParagraph('4. 담당자 실무 처리 체크리스트', ids, { paraPr: 2, charPr: 2 }));
  if (answer && answer.actionChecklist.length > 0) {
    const checkRows: TableCellSpec[][] = answer.actionChecklist.map((item) => [
      { text: `${item.stepOrder}`, charPr: 3, paraPr: 5 },
      { text: item.task, charPr: 4 },
      { text: item.requiredForm || '-', charPr: 4 },
      { text: item.warningNote || '-', charPr: item.warningNote ? 5 : 4 },
    ]);
    blocks.push(
      renderTable(
        ['단계', '실무 처리 절차', '필요 서식/결재', '유의사항'],
        checkRows,
        [4190, 20000, 11000, 13000],
        ids
      )
    );
  } else {
    blocks.push(
      renderTextParagraph('• 별도 실무 체크리스트 항목이 없습니다.', ids, {
        paraPr: 3,
        charPr: 6,
      })
    );
  }

  // 5. 원본 참조 출처 목록
  const fileCites = message.fileCitations ?? [];
  const urlCites = message.urlCitations ?? [];
  if (fileCites.length > 0 || urlCites.length > 0) {
    blocks.push(renderTextParagraph('5. 시스템 검증 출처 목록', ids, { paraPr: 2, charPr: 2 }));
    fileCites.forEach((c, idx) => {
      blocks.push(
        renderTextParagraph(
          `[규정 출처 ${idx + 1}] ${c.fileName}${c.pageNumber ? ` (p.${c.pageNumber})` : ''} — ${c.source}`,
          ids,
          { paraPr: 3, charPr: 6 }
        )
      );
    });
    urlCites.forEach((c, idx) => {
      blocks.push(
        renderTextParagraph(`[공지 출처 ${idx + 1}] ${c.title} — ${c.url}`, ids, {
          paraPr: 3,
          charPr: 6,
        })
      );
    });
  }

  return blocks;
}

export function buildSingleQaSectionXml(
  message: ChatMessage,
  schoolName: string,
  options: HwpxExportOptions = DEFAULT_HWPX_OPTIONS
): string {
  const ids = new IdCounter();
  const blocks = renderMessageBodyBlocks(message, schoolName, ids, {
    isFirstSection: true,
    pageBreakBefore: false,
    exportOptions: options,
  });

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>
<hs:sec ${SECTION_NAMESPACES}>
${blocks.join('\n')}
</hs:sec>`;
}

export function buildSessionFaqSectionXml(
  messages: ChatMessage[],
  schoolName: string,
  options: HwpxExportOptions = DEFAULT_HWPX_OPTIONS
): string {
  const ids = new IdCounter();
  const qaMessages = messages.filter((m) => m.role === 'assistant' && m.answer);
  const blocks: string[] = [];

  blocks.push(
    renderTextParagraph(`${schoolName} 업무 규정 · 교육청 공지 인수인계 FAQ집`, ids, {
      paraPr: 1,
      charPr: 1,
      includeSecPr: true,
      includePageFooter: options.includePageNumbers,
      footerLabel: `${schoolName} 업무 인수인계 FAQ집`,
    })
  );

  if (options.approvalMode !== 'none') {
    const approvalXml = renderApprovalBoxTable(
      options.approvalMode,
      schoolName,
      '업무 인수인계서',
      ids
    );
    if (approvalXml) blocks.push(approvalXml);
  }

  const exportDate = new Date().toLocaleDateString('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  blocks.push(
    renderTextParagraph(
      `작성일: ${exportDate}  |  수록 질의 건수: 총 ${qaMessages.length}건  |  생성: 학교 규정 Q&A 도우미`,
      ids,
      { paraPr: 1, charPr: 6 }
    )
  );

  blocks.push(renderTextParagraph('목차 (업무 질의 및 교차 검증 요약)', ids, { paraPr: 2, charPr: 2 }));
  const tocRows: TableCellSpec[][] = qaMessages.map((msg, idx) => [
    { text: `${idx + 1}`, charPr: 3, paraPr: 5 },
    { text: msg.question, charPr: 4 },
    {
      text: msg.answer ? getVerdictKoreanLabel(msg.answer.verdict) : '-',
      charPr: 4,
    },
  ]);
  blocks.push(
    renderTable(['번호', '업무 질의 제목', '교차 검증 판정'], tocRows, [4190, 29000, 15000], ids)
  );

  qaMessages.forEach((msg, idx) => {
    const itemBlocks = renderMessageBodyBlocks(msg, schoolName, ids, {
      isFirstSection: false,
      pageBreakBefore: true,
      itemIndex: idx + 1,
      exportOptions: options,
    });
    blocks.push(...itemBlocks);
  });

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>
<hs:sec ${SECTION_NAMESPACES}>
${blocks.join('\n')}
</hs:sec>`;
}
