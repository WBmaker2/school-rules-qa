import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { extractTextFromHwpx } from '../services/hwpx/hwpxTextExtractor';

async function createSampleHwpxBuffer(): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file('mimetype', 'application/hwp+zip', { compression: 'STORE' });

  const section0 = `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>
<hs:sec xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph">
  <hp:p id="1" paraPrIDRef="0">
    <hp:run charPrIDRef="0"><hp:t>제3장 학업성적 평가 및 인정점 산출</hp:t></hp:run>
  </hp:p>
  <hp:p id="2" paraPrIDRef="0">
    <hp:run charPrIDRef="0"><hp:t>제14조 제2항 ① 질병으로 인한 결시생은 80% 인정점을 부여한다.</hp:t></hp:run>
  </hp:p>
  <hp:p id="3" paraPrIDRef="0">
    <hp:run charPrIDRef="0">
      <hp:tbl id="10" rowCnt="3" colCnt="3">
        <hp:tr>
          <hp:tc><hp:subList><hp:p><hp:run><hp:t>결시 사유</hp:t></hp:run></hp:p></hp:subList></hp:tc>
          <hp:tc><hp:subList><hp:p><hp:run><hp:t>인정점 비율</hp:t></hp:run></hp:p></hp:subList></hp:tc>
          <hp:tc><hp:subList><hp:p><hp:run><hp:t>증빙 서류</hp:t></hp:run></hp:p></hp:subList></hp:tc>
        </hp:tr>
        <hp:tr>
          <hp:tc><hp:subList><hp:p><hp:run><hp:t>법정감염병 등교중지</hp:t></hp:run></hp:p></hp:subList></hp:tc>
          <hp:tc><hp:subList><hp:p><hp:run><hp:t>100%</hp:t></hp:run></hp:p></hp:subList></hp:tc>
          <hp:tc><hp:subList><hp:p><hp:run><hp:t>의사 진단서</hp:t></hp:run></hp:p></hp:subList></hp:tc>
        </hp:tr>
        <hp:tr>
          <hp:tc><hp:subList><hp:p><hp:run><hp:t>일반 병결</hp:t></hp:run></hp:p></hp:subList></hp:tc>
          <hp:tc><hp:subList><hp:p><hp:run><hp:t>80%</hp:t></hp:run></hp:p></hp:subList></hp:tc>
          <hp:tc><hp:subList><hp:p><hp:run><hp:t>진료확인서</hp:t></hp:run></hp:p></hp:subList></hp:tc>
        </hp:tr>
      </hp:tbl>
      <hp:t/>
    </hp:run>
  </hp:p>
</hs:sec>`;

  zip.file('Contents/section0.xml', section0);
  return zip.generateAsync({ type: 'uint8array' });
}

async function createMergedCellHwpxBuffer(): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file('mimetype', 'application/hwp+zip', { compression: 'STORE' });

  const section0 = `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>
<hs:sec xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph">
  <hp:p id="1" paraPrIDRef="0">
    <hp:run charPrIDRef="0">
      <hp:tbl id="20" rowCnt="4" colCnt="3">
        <hp:tr>
          <hp:tc>
            <hp:subList><hp:p><hp:run><hp:t>구분</hp:t></hp:run></hp:p></hp:subList>
            <hp:cellAddr colAddr="0" rowAddr="0"/>
            <hp:cellSpan colSpan="1" rowSpan="1"/>
          </hp:tc>
          <hp:tc>
            <hp:subList><hp:p><hp:run><hp:t>세부 기준 (통합 헤더)</hp:t></hp:run></hp:p></hp:subList>
            <hp:cellAddr colAddr="1" rowAddr="0"/>
            <hp:cellSpan colSpan="2" rowSpan="1"/>
          </hp:tc>
        </hp:tr>
        <hp:tr>
          <hp:tc>
            <hp:subList><hp:p><hp:run><hp:t>출석인정 결석</hp:t></hp:run></hp:p></hp:subList>
            <hp:cellAddr colAddr="0" rowAddr="1"/>
            <hp:cellSpan colSpan="1" rowSpan="2"/>
          </hp:tc>
          <hp:tc>
            <hp:subList><hp:p><hp:run><hp:t>법정감염병 등교중지</hp:t></hp:run></hp:p></hp:subList>
            <hp:cellAddr colAddr="1" rowAddr="1"/>
            <hp:cellSpan colSpan="1" rowSpan="1"/>
          </hp:tc>
          <hp:tc>
            <hp:subList><hp:p><hp:run><hp:t>100%</hp:t></hp:run></hp:p></hp:subList>
            <hp:cellAddr colAddr="2" rowAddr="1"/>
            <hp:cellSpan colSpan="1" rowSpan="1"/>
          </hp:tc>
        </hp:tr>
        <hp:tr>
          <hp:tc>
            <hp:subList><hp:p><hp:run><hp:t>경조사 결석</hp:t></hp:run></hp:p></hp:subList>
            <hp:cellAddr colAddr="1" rowAddr="2"/>
            <hp:cellSpan colSpan="1" rowSpan="1"/>
          </hp:tc>
          <hp:tc>
            <hp:subList><hp:p><hp:run><hp:t>100%</hp:t></hp:run></hp:p></hp:subList>
            <hp:cellAddr colAddr="2" rowAddr="2"/>
            <hp:cellSpan colSpan="1" rowSpan="1"/>
          </hp:tc>
        </hp:tr>
      </hp:tbl>
      <hp:t/>
    </hp:run>
  </hp:p>
</hs:sec>`;

  zip.file('Contents/section0.xml', section0);
  return zip.generateAsync({ type: 'uint8array' });
}

describe('hwpxTextExtractor', () => {
  it('extracts paragraphs, article headers, and multi-column tables as Markdown pipe tables', async () => {
    const hwpxBytes = await createSampleHwpxBuffer();
    const result = await extractTextFromHwpx(hwpxBytes, '2026_학업성적관리규정.hwpx');

    expect(result.sectionCount).toBe(1);
    expect(result.paragraphCount).toBe(2);
    expect(result.tableCount).toBe(1);

    expect(result.text).toContain('[문서명: 2026_학업성적관리규정.hwpx');
    expect(result.text).toContain('원본포맷: HWPX]');
    expect(result.text).toContain('제3장 학업성적 평가 및 인정점 산출');
    expect(result.text).toContain('제14조 제2항 ① 질병으로 인한 결시생은 80% 인정점을 부여한다.');
    expect(result.text).toContain('| 결시 사유 | 인정점 비율 | 증빙 서류 |');
    expect(result.text).toContain('| --- | --- | --- |');
    expect(result.text).toContain('| 법정감염병 등교중지 | 100% | 의사 진단서 |');
    expect(result.text).toContain('| 일반 병결 | 80% | 진료확인서 |');
  });

  it('resolves colSpan and rowSpan merged cells without shifting columns', async () => {
    const hwpxBytes = await createMergedCellHwpxBuffer();
    const result = await extractTextFromHwpx(hwpxBytes, '경북_공지_병합표.hwpx');

    expect(result.tableCount).toBe(1);
    expect(result.text).toContain('| 구분 | 세부 기준 (통합 헤더) |  |');
    expect(result.text).toContain('| 출석인정 결석 | 법정감염병 등교중지 | 100% |');
    // Second row inherits rowSpan category "출석인정 결석" in column 0 without shifting "경조사 결석"
    expect(result.text).toContain('| 출석인정 결석 | 경조사 결석 | 100% |');
  });

  it('throws a clear error when section XML is missing', async () => {
    const zip = new JSZip();
    zip.file('mimetype', 'application/hwp+zip');
    const invalidBytes = await zip.generateAsync({ type: 'uint8array' });

    await expect(extractTextFromHwpx(invalidBytes, 'invalid.hwpx')).rejects.toThrow(
      /section\*\.xml/
    );
  });
});
