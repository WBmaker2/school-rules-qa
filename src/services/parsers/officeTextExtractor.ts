import JSZip from 'jszip';

export interface OfficeExtractionResult {
  text: string;
  format: 'docx' | 'xlsx';
  unitCount: number; // paragraphs or sheets
  tableCount: number;
  charCount: number;
  preview: string;
}

export function isLegacyHwpFile(fileName: string): boolean {
  const lower = fileName.trim().toLowerCase();
  return lower.endsWith('.hwp') && !lower.endsWith('.hwpx');
}

function getLocalName(node: Element): string {
  return node.localName || node.nodeName.replace(/^[^:]+:/, '');
}

function getDirectChildren(parent: Element, localName: string): Element[] {
  const out: Element[] = [];
  for (let i = 0; i < parent.childNodes.length; i += 1) {
    const child = parent.childNodes[i];
    if (child.nodeType === 1 && getLocalName(child as Element) === localName) {
      out.push(child as Element);
    }
  }
  return out;
}

function extractDocxParagraphText(pEl: Element): string {
  const parts: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType !== 1) return;
    const el = node as Element;
    const name = getLocalName(el);
    if (name === 't') {
      parts.push(el.textContent ?? '');
      return;
    }
    if (name === 'br') {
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
  walk(pEl);
  return parts.join('').replace(/[ \t]+/g, ' ').trim();
}

function serializeDocxTable(tblEl: Element): string {
  const rows = getDirectChildren(tblEl, 'tr');
  if (rows.length === 0) return '';

  const matrix: string[][] = [];
  let maxCols = 0;

  for (const tr of rows) {
    const cells = getDirectChildren(tr, 'tc');
    const rowValues: string[] = [];
    for (const tc of cells) {
      const pEls = getDirectChildren(tc, 'p');
      const cellText = pEls
        .map((p) => extractDocxParagraphText(p))
        .filter(Boolean)
        .join(' / ')
        .replace(/\|/g, '\\|');

      // Check w:gridSpan for horizontal merged cells
      let span = 1;
      const tcPr = getDirectChildren(tc, 'tcPr')[0];
      if (tcPr) {
        const gridSpan = getDirectChildren(tcPr, 'gridSpan')[0];
        const rawSpan =
          gridSpan?.getAttribute('w:val') ?? gridSpan?.getAttribute('val');
        if (rawSpan) {
          const parsed = Number.parseInt(rawSpan, 10);
          if (Number.isFinite(parsed) && parsed > 1) span = parsed;
        }
      }

      rowValues.push(cellText);
      for (let s = 1; s < span; s += 1) {
        rowValues.push('');
      }
    }
    if (rowValues.some(Boolean)) {
      maxCols = Math.max(maxCols, rowValues.length);
      matrix.push(rowValues);
    }
  }

  if (matrix.length === 0 || maxCols === 0) return '';

  const normalized = matrix.map((r) => {
    const copy = [...r];
    while (copy.length < maxCols) copy.push('');
    return copy;
  });

  const md = [
    `| ${normalized[0].join(' | ')} |`,
    `| ${normalized[0].map(() => '---').join(' | ')} |`,
    ...normalized.slice(1).map((r) => `| ${r.join(' | ')} |`),
  ];
  return md.join('\n');
}

/**
 * Extracts paragraphs and tables (as Markdown tables) from a .docx archive in the browser.
 */
export async function extractTextFromDocx(
  input: File | Blob | ArrayBuffer | Uint8Array,
  documentName = '문서.docx'
): Promise<OfficeExtractionResult> {
  const zip = await JSZip.loadAsync(input);
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('유효한 DOCX 문서가 아닙니다. word/document.xml을 찾을 수 없습니다.');
  }

  const xmlStr = await docFile.async('string');
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlStr, 'application/xml');
  if (xmlDoc.getElementsByTagName('parsererror').length > 0) {
    throw new Error('DOCX XML 파싱 중 오류가 발생했습니다.');
  }

  const body =
    xmlDoc.getElementsByTagName('w:body')[0] ??
    xmlDoc.getElementsByTagName('body')[0] ??
    xmlDoc.documentElement;

  const blocks: string[] = [];
  let paragraphCount = 0;
  let tableCount = 0;

  for (let i = 0; i < body.childNodes.length; i += 1) {
    const child = body.childNodes[i];
    if (child.nodeType !== 1) continue;
    const el = child as Element;
    const name = getLocalName(el);
    if (name === 'p') {
      const txt = extractDocxParagraphText(el);
      if (txt) {
        blocks.push(txt);
        paragraphCount += 1;
      }
    } else if (name === 'tbl') {
      const md = serializeDocxTable(el);
      if (md) {
        blocks.push(md);
        tableCount += 1;
      }
    }
  }

  const extractedDate = new Date().toISOString().slice(0, 10);
  const header = `[문서명: ${documentName} / 추출일: ${extractedDate} / 원본포맷: DOCX]`;
  const bodyText = blocks.join('\n\n').trim();
  const fullText = bodyText ? `${header}\n\n${bodyText}` : header;

  return {
    text: fullText,
    format: 'docx',
    unitCount: paragraphCount,
    tableCount,
    charCount: fullText.length,
    preview: bodyText.slice(0, 400),
  };
}

function excelColLettersToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i += 1) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

/**
 * Extracts sheets from an .xlsx workbook into Markdown tables using JSZip + DOMParser.
 */
export async function extractTextFromXlsx(
  input: File | Blob | ArrayBuffer | Uint8Array,
  documentName = '표.xlsx'
): Promise<OfficeExtractionResult> {
  const zip = await JSZip.loadAsync(input);
  const parser = new DOMParser();

  // 1) Shared strings table
  const sharedStrings: string[] = [];
  const sharedStringsFile = zip.file('xl/sharedStrings.xml');
  if (sharedStringsFile) {
    const ssXml = await sharedStringsFile.async('string');
    const ssDoc = parser.parseFromString(ssXml, 'application/xml');
    const siNodes = ssDoc.getElementsByTagName('si');
    for (let i = 0; i < siNodes.length; i += 1) {
      const tNodes = siNodes[i].getElementsByTagName('t');
      let text = '';
      for (let j = 0; j < tNodes.length; j += 1) {
        text += tNodes[j].textContent ?? '';
      }
      sharedStrings.push(text.replace(/\s+/g, ' ').trim());
    }
  }

  // 2) Sheet names from xl/workbook.xml
  const sheetNames: string[] = [];
  const workbookFile = zip.file('xl/workbook.xml');
  if (workbookFile) {
    const wbXml = await workbookFile.async('string');
    const wbDoc = parser.parseFromString(wbXml, 'application/xml');
    const sheetEls = wbDoc.getElementsByTagName('sheet');
    for (let i = 0; i < sheetEls.length; i += 1) {
      const name = sheetEls[i].getAttribute('name');
      if (name) sheetNames.push(name);
    }
  }

  // 3) Worksheets in numeric order
  const sheetPaths = Object.keys(zip.files)
    .filter((p) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(p) && !zip.files[p].dir)
    .sort((a, b) => {
      const na = Number(a.match(/sheet(\d+)\.xml/i)?.[1] ?? 0);
      const nb = Number(b.match(/sheet(\d+)\.xml/i)?.[1] ?? 0);
      return na - nb;
    });

  if (sheetPaths.length === 0) {
    throw new Error('유효한 XLSX 파일이 아닙니다. 워크시트 데이터를 찾을 수 없습니다.');
  }

  const sheetBlocks: string[] = [];
  let tableCount = 0;

  for (let sIdx = 0; sIdx < sheetPaths.length; sIdx += 1) {
    const xmlStr = await zip.files[sheetPaths[sIdx]].async('string');
    const sDoc = parser.parseFromString(xmlStr, 'application/xml');
    const rowNodes = sDoc.getElementsByTagName('row');

    const rowsData: string[][] = [];
    let maxCols = 0;

    for (let r = 0; r < rowNodes.length; r += 1) {
      const cellNodes = rowNodes[r].getElementsByTagName('c');
      const rowArr: string[] = [];
      let fallbackCol = 0;

      for (let c = 0; c < cellNodes.length; c += 1) {
        const cell = cellNodes[c];
        const ref = cell.getAttribute('r') ?? '';
        const colMatch = ref.match(/^([A-Z]+)/i);
        const colIdx = colMatch
          ? excelColLettersToIndex(colMatch[1].toUpperCase())
          : fallbackCol;
        fallbackCol = colIdx + 1;

        const cellType = cell.getAttribute('t') ?? '';
        let value = '';

        if (cellType === 's') {
          const vNode = cell.getElementsByTagName('v')[0];
          const ssIdx = Number.parseInt(vNode?.textContent ?? '', 10);
          value = Number.isFinite(ssIdx) ? (sharedStrings[ssIdx] ?? '') : '';
        } else if (cellType === 'inlineStr') {
          const tNodes = cell.getElementsByTagName('t');
          for (let k = 0; k < tNodes.length; k += 1) {
            value += tNodes[k].textContent ?? '';
          }
        } else {
          const vNode = cell.getElementsByTagName('v')[0];
          value = vNode?.textContent ?? '';
        }

        rowArr[colIdx] = value.replace(/\|/g, '\\|').replace(/\n+/g, ' ').trim();
      }

      if (rowArr.some(Boolean)) {
        maxCols = Math.max(maxCols, rowArr.length);
        rowsData.push(rowArr);
      }
    }

    if (rowsData.length === 0 || maxCols === 0) continue;

    const normalized = rowsData.map((row) => {
      const out: string[] = [];
      for (let c = 0; c < maxCols; c += 1) {
        out.push(row[c] ?? '');
      }
      return out;
    });

    const sheetTitle = sheetNames[sIdx] || `시트 ${sIdx + 1}`;
    const mdLines = [
      `## [시트: ${sheetTitle}]`,
      `| ${normalized[0].join(' | ')} |`,
      `| ${normalized[0].map(() => '---').join(' | ')} |`,
      ...normalized.slice(1).map((r) => `| ${r.join(' | ')} |`),
    ];
    sheetBlocks.push(mdLines.join('\n'));
    tableCount += 1;
  }

  const extractedDate = new Date().toISOString().slice(0, 10);
  const header = `[문서명: ${documentName} / 추출일: ${extractedDate} / 원본포맷: XLSX]`;
  const bodyText = sheetBlocks.join('\n\n').trim();
  const fullText = bodyText ? `${header}\n\n${bodyText}` : header;

  return {
    text: fullText,
    format: 'xlsx',
    unitCount: sheetPaths.length,
    tableCount,
    charCount: fullText.length,
    preview: bodyText.slice(0, 400),
  };
}
