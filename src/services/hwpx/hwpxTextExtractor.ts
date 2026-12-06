import JSZip from 'jszip';

export interface HwpxExtractionResult {
  text: string;
  sectionCount: number;
  paragraphCount: number;
  tableCount: number;
  charCount: number;
  preview: string;
}

function getLocalName(node: Element): string {
  return node.localName || node.nodeName.replace(/^[^:]+:/, '');
}

function getDirectChildrenByLocalName(parent: Element, localName: string): Element[] {
  const result: Element[] = [];
  for (let i = 0; i < parent.childNodes.length; i += 1) {
    const child = parent.childNodes[i];
    if (child.nodeType === 1 && getLocalName(child as Element) === localName) {
      result.push(child as Element);
    }
  }
  return result;
}

function findDirectChildByLocalName(parent: Element, localName: string): Element | null {
  for (let i = 0; i < parent.childNodes.length; i += 1) {
    const child = parent.childNodes[i];
    if (child.nodeType === 1 && getLocalName(child as Element) === localName) {
      return child as Element;
    }
  }
  return null;
}

function extractInlineTextFromParagraph(pElement: Element): string {
  const parts: string[] = [];

  const walk = (node: Node) => {
    if (node.nodeType !== 1) return;
    const el = node as Element;
    const name = getLocalName(el);

    // Avoid descending into nested tables inside a paragraph (handled separately)
    if (name === 'tbl') return;

    if (name === 't') {
      parts.push(el.textContent ?? '');
      return;
    }

    if (name === 'lineBreak' || name === 'br') {
      parts.push('\n');
      return;
    }

    if (name === 'tab') {
      parts.push(' ');
      return;
    }

    for (let i = 0; i < el.childNodes.length; i += 1) {
      walk(el.childNodes[i]);
    }
  };

  walk(pElement);
  return parts.join('').replace(/[ \t]+/g, ' ').trim();
}

function extractCellText(tcElement: Element): string {
  const lines: string[] = [];

  const collectParagraphs = (container: Element) => {
    for (let i = 0; i < container.childNodes.length; i += 1) {
      const child = container.childNodes[i];
      if (child.nodeType !== 1) continue;
      const el = child as Element;
      const name = getLocalName(el);
      if (name === 'p') {
        const text = extractInlineTextFromParagraph(el);
        if (text) lines.push(text);
      } else if (name === 'subList') {
        collectParagraphs(el);
      }
    }
  };

  collectParagraphs(tcElement);
  return lines.join(' / ').replace(/\|/g, '\\|').replace(/\n+/g, ' ').trim();
}

function getPositiveIntAttr(el: Element | null, attrName: string, fallback: number): number {
  if (!el) return fallback;
  const raw = el.getAttribute(attrName);
  if (!raw) return fallback;
  const num = Number.parseInt(raw, 10);
  return Number.isFinite(num) && num >= 1 ? num : fallback;
}

function getNonNegativeIntAttr(el: Element | null, attrName: string): number | null {
  if (!el) return null;
  const raw = el.getAttribute(attrName);
  if (raw === null || raw === '') return null;
  const num = Number.parseInt(raw, 10);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

/**
 * Serializes OWPML <hp:tbl> into a column-aligned Markdown pipe table,
 * resolving <hp:cellSpan colSpan/rowSpan> and <hp:cellAddr colAddr/rowAddr>
 * via a 2D virtual grid so merged cells never shift neighboring columns.
 */
function serializeTableToMarkdown(tblElement: Element): string {
  const trElements = getDirectChildrenByLocalName(tblElement, 'tr');
  if (trElements.length === 0) return '';

  const grid: Array<Array<string | undefined>> = [];
  let maxCols = 0;

  for (let rowIdx = 0; rowIdx < trElements.length; rowIdx += 1) {
    const tr = trElements[rowIdx];
    const tcElements = getDirectChildrenByLocalName(tr, 'tc');
    if (!grid[rowIdx]) grid[rowIdx] = [];

    let cursorCol = 0;

    for (const tc of tcElements) {
      const cellSpanEl = findDirectChildByLocalName(tc, 'cellSpan');
      const cellAddrEl = findDirectChildByLocalName(tc, 'cellAddr');

      const colSpan = getPositiveIntAttr(cellSpanEl, 'colSpan', 1);
      const rowSpan = getPositiveIntAttr(cellSpanEl, 'rowSpan', 1);

      const explicitCol = getNonNegativeIntAttr(cellAddrEl, 'colAddr');
      const explicitRow = getNonNegativeIntAttr(cellAddrEl, 'rowAddr');

      const targetRow = explicitRow ?? rowIdx;
      if (!grid[targetRow]) grid[targetRow] = [];

      let targetCol: number;
      if (explicitCol !== null && grid[targetRow][explicitCol] === undefined) {
        targetCol = explicitCol;
      } else {
        while (grid[targetRow][cursorCol] !== undefined) {
          cursorCol += 1;
        }
        targetCol = cursorCol;
      }

      const cellText = extractCellText(tc);

      for (let r = 0; r < rowSpan; r += 1) {
        const fillRow = targetRow + r;
        if (!grid[fillRow]) grid[fillRow] = [];
        for (let c = 0; c < colSpan; c += 1) {
          const fillCol = targetCol + c;
          if (r === 0 && c === 0) {
            grid[fillRow][fillCol] = cellText;
          } else if (c === 0 && r > 0) {
            // Propagate vertical rowSpan label so LLM keeps exact row-category mapping
            grid[fillRow][fillCol] = cellText ? `${cellText}` : '';
          } else {
            // Horizontal colSpan continuation cell
            grid[fillRow][fillCol] = '';
          }
        }
      }

      cursorCol = Math.max(cursorCol, targetCol + colSpan);
      maxCols = Math.max(maxCols, targetCol + colSpan);
    }
  }

  const normalizedRows: string[][] = [];
  for (const row of grid) {
    if (!row) continue;
    const cells: string[] = [];
    let hasAnyText = false;
    for (let c = 0; c < maxCols; c += 1) {
      const val = row[c] ?? '';
      if (val) hasAnyText = true;
      cells.push(val);
    }
    if (hasAnyText) {
      normalizedRows.push(cells);
    }
  }

  if (normalizedRows.length === 0 || maxCols === 0) return '';

  const mdLines: string[] = [];
  const header = normalizedRows[0];
  mdLines.push(`| ${header.join(' | ')} |`);
  mdLines.push(`| ${header.map(() => '---').join(' | ')} |`);
  for (let i = 1; i < normalizedRows.length; i += 1) {
    mdLines.push(`| ${normalizedRows[i].join(' | ')} |`);
  }

  return mdLines.join('\n');
}

function extractBlocksFromSectionDoc(doc: Document): {
  blocks: string[];
  paragraphCount: number;
  tableCount: number;
} {
  const blocks: string[] = [];
  let paragraphCount = 0;
  let tableCount = 0;

  const root = doc.documentElement;
  if (!root) {
    return { blocks, paragraphCount, tableCount };
  }

  const walkParagraphForTables = (pElement: Element): Element[] => {
    const tables: Element[] = [];
    const scan = (el: Element) => {
      for (let i = 0; i < el.childNodes.length; i += 1) {
        const child = el.childNodes[i];
        if (child.nodeType !== 1) continue;
        const childEl = child as Element;
        const name = getLocalName(childEl);
        if (name === 'tbl') {
          tables.push(childEl);
        } else {
          scan(childEl);
        }
      }
    };
    scan(pElement);
    return tables;
  };

  for (let i = 0; i < root.childNodes.length; i += 1) {
    const child = root.childNodes[i];
    if (child.nodeType !== 1) continue;
    const el = child as Element;
    const name = getLocalName(el);

    if (name === 'p') {
      const pText = extractInlineTextFromParagraph(el);
      if (pText) {
        blocks.push(pText);
        paragraphCount += 1;
      }

      const nestedTables = walkParagraphForTables(el);
      for (const tbl of nestedTables) {
        const mdTable = serializeTableToMarkdown(tbl);
        if (mdTable) {
          blocks.push(mdTable);
          tableCount += 1;
        }
      }
    } else if (name === 'tbl') {
      const mdTable = serializeTableToMarkdown(el);
      if (mdTable) {
        blocks.push(mdTable);
        tableCount += 1;
      }
    }
  }

  return { blocks, paragraphCount, tableCount };
}

function getSectionSortOrder(path: string): number {
  const match = path.match(/section(\d+)\.xml$/i);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
}

export async function extractTextFromHwpx(
  input: File | Blob | ArrayBuffer | Uint8Array,
  documentName = '문서.hwpx'
): Promise<HwpxExtractionResult> {
  const zip = await JSZip.loadAsync(input);

  const sectionPaths = Object.keys(zip.files)
    .filter((filePath) => /^Contents\/section\d+\.xml$/i.test(filePath) && !zip.files[filePath].dir)
    .sort((a, b) => getSectionSortOrder(a) - getSectionSortOrder(b));

  if (sectionPaths.length === 0) {
    throw new Error(
      '유효한 HWPX 문서가 아닙니다. Contents/section*.xml 본문 파일을 찾을 수 없습니다.'
    );
  }

  const parser = new DOMParser();
  const allBlocks: string[] = [];
  let totalParagraphs = 0;
  let totalTables = 0;

  for (let idx = 0; idx < sectionPaths.length; idx += 1) {
    const sectionPath = sectionPaths[idx];
    const xmlContent = await zip.files[sectionPath].async('string');
    const xmlDoc = parser.parseFromString(xmlContent, 'application/xml');

    const parserError = xmlDoc.getElementsByTagName('parsererror');
    if (parserError.length > 0) {
      throw new Error(`HWPX 섹션(${sectionPath}) XML 파싱 중 오류가 발생했습니다.`);
    }

    if (sectionPaths.length > 1) {
      allBlocks.push(`--- [구역 ${idx + 1}] ---`);
    }

    const { blocks, paragraphCount, tableCount } = extractBlocksFromSectionDoc(xmlDoc);
    allBlocks.push(...blocks);
    totalParagraphs += paragraphCount;
    totalTables += tableCount;
  }

  const extractedDate = new Date().toISOString().slice(0, 10);
  const metaHeader = `[문서명: ${documentName} / 추출일: ${extractedDate} / 원본포맷: HWPX]`;
  const bodyText = allBlocks.join('\n\n').trim();
  const fullText = bodyText ? `${metaHeader}\n\n${bodyText}` : metaHeader;

  return {
    text: fullText,
    sectionCount: sectionPaths.length,
    paragraphCount: totalParagraphs,
    tableCount: totalTables,
    charCount: fullText.length,
    preview: bodyText.slice(0, 400),
  };
}
