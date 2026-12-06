import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import {
  extractTextFromDocx,
  extractTextFromXlsx,
  isLegacyHwpFile,
} from '../services/parsers/officeTextExtractor';

describe('officeTextExtractor (.docx / .xlsx / .hwp detection)', () => {
  it('detects legacy .hwp files while excluding .hwpx', () => {
    expect(isLegacyHwpFile('2026_학업성적관리규정.hwp')).toBe(true);
    expect(isLegacyHwpFile('2026_학업성적관리규정.HWP')).toBe(true);
    expect(isLegacyHwpFile('2026_학업성적관리규정.hwpx')).toBe(false);
    expect(isLegacyHwpFile('규정.pdf')).toBe(false);
  });

  it('extracts paragraphs and tables from a .docx archive into structured markdown', async () => {
    const zip = new JSZip();
    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:p><w:r><w:t>제14조(인정점 부여)</w:t></w:r></w:p>
          <w:tbl>
            <w:tr>
              <w:tc><w:p><w:r><w:t>결시 사유</w:t></w:r></w:p></w:tc>
              <w:tc><w:p><w:r><w:t>인정 비율</w:t></w:r></w:p></w:tc>
            </w:tr>
            <w:tr>
              <w:tc><w:p><w:r><w:t>법정감염병 등교중지</w:t></w:r></w:p></w:tc>
              <w:tc><w:p><w:r><w:t>100%</w:t></w:r></w:p></w:tc>
            </w:tr>
          </w:tbl>
        </w:body>
      </w:document>`
    );

    const bytes = await zip.generateAsync({ type: 'uint8array' });
    const res = await extractTextFromDocx(bytes, '성적규정.docx');

    expect(res.format).toBe('docx');
    expect(res.unitCount).toBe(1);
    expect(res.tableCount).toBe(1);
    expect(res.text).toContain('제14조(인정점 부여)');
    expect(res.text).toContain('| 결시 사유 | 인정 비율 |');
    expect(res.text).toContain('| 법정감염병 등교중지 | 100% |');
  });

  it('extracts multi-sheet .xlsx tables resolving sharedStrings', async () => {
    const zip = new JSZip();
    zip.file(
      'xl/sharedStrings.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
      <sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
        <si><t>출장 구분</t></si>
        <si><t>지급액</t></si>
        <si><t>관내 4시간 이상</t></si>
      </sst>`
    );
    zip.file(
      'xl/workbook.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
      <workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
        <sheets><sheet name="여비단가표" sheetId="1"/></sheets>
      </workbook>`
    );
    zip.file(
      'xl/worksheets/sheet1.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
      <worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
        <sheetData>
          <row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>
          <row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><v>20000</v></c></row>
        </sheetData>
      </worksheet>`
    );

    const bytes = await zip.generateAsync({ type: 'uint8array' });
    const res = await extractTextFromXlsx(bytes, '여비기준.xlsx');

    expect(res.format).toBe('xlsx');
    expect(res.unitCount).toBe(1);
    expect(res.tableCount).toBe(1);
    expect(res.text).toContain('## [시트: 여비단가표]');
    expect(res.text).toContain('| 출장 구분 | 지급액 |');
    expect(res.text).toContain('| 관내 4시간 이상 | 20000 |');
  });
});
