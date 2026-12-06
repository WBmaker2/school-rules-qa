/**
 * Official Korean administrative document styles for HWPX (Contents/header.xml)
 *
 * CharPr IDs:
 *   0: 기본 본문 (10pt, 함초롬바탕, #111827)
 *   1: 문서 제목 (16pt, 맑은 고딕 Bold, #0F172A)
 *   2: 섹션 소제목 (11.5pt, 맑은 고딕 Bold, #1E3A8A)
 *   3: 표 헤더 (9.5pt, 맑은 고딕 Bold, #1E293B)
 *   4: 표 본문 (9pt, 함초롬바탕, #1F2937)
 *   5: 강조/경고 (9.5pt, 맑은 고딕 Bold, #B91C1C)
 *   6: 부제/메타 (8.5pt, 맑은 고딕, #475569)
 *
 * ParaPr IDs:
 *   0: 기본 좌측 정렬 (줄간격 160%)
 *   1: 중앙 정렬 (제목용, 줄간격 150%)
 *   2: 소제목 (위 여백 600, 아래 여백 200)
 *   3: 개조식 항목 (들여쓰기 400, 줄간격 155%)
 *   4: 표 셀 좌측 정렬 (줄간격 135%)
 *   5: 표 헤더 중앙 정렬 (줄간격 130%)
 *
 * BorderFill IDs:
 *   1: 테두리 없음
 *   2: 일반 표 셀 (실선 0.12mm #CBD5E1, 흰 배경)
 *   3: 표 헤더 셀 (실선 0.12mm #94A3B8, 연회색 #EFF4FA 배경)
 *   4: 강조 배너 셀 (실선 0.25mm #1D4ED8, 연파랑 #EFF6FF 배경)
 *   5: 경고 배너 셀 (실선 0.25mm #DC2626, 연빨강 #FEF2F2 배경)
 */

export function buildHeaderXml(): string {
  const fontFaceLangs = ['HANGUL', 'LATIN', 'HANJA', 'JAPANESE', 'OTHER', 'SYMBOL', 'USER'];
  const fontfacesXml = fontFaceLangs
    .map(
      (lang) => `      <hh:fontface lang="${lang}" fontCnt="2">
        <hh:font id="0" face="함초롬바탕" type="TTF" isEmbedded="0"/>
        <hh:font id="1" face="맑은 고딕" type="TTF" isEmbedded="0"/>
      </hh:fontface>`
    )
    .join('\n');

  const charPr = (
    id: number,
    height: number,
    fontId: number,
    textColor: string,
    bold = false
  ) => `      <hh:charPr id="${id}" height="${height}" textColor="${textColor}" shadeColor="none" useFontSpace="0" useKerning="0" symMark="NONE" borderFillIDRef="1">
        <hh:fontRef hangul="${fontId}" latin="${fontId}" hanja="${fontId}" japanese="${fontId}" other="${fontId}" symbol="${fontId}" user="${fontId}"/>
        <hh:ratio hangul="100" latin="100" hanja="100" japanese="100" other="100" symbol="100" user="100"/>
        <hh:spacing hangul="0" latin="0" hanja="0" japanese="0" other="0" symbol="0" user="0"/>
        <hh:relSz hangul="100" latin="100" hanja="100" japanese="100" other="100" symbol="100" user="100"/>
        <hh:offset hangul="0" latin="0" hanja="0" japanese="0" other="0" symbol="0" user="0"/>
        ${bold ? '<hh:bold/>' : ''}
      </hh:charPr>`;

  const paraPr = (
    id: number,
    align: 'LEFT' | 'CENTER' | 'JUSTIFY',
    lineSpacing: number,
    leftMargin = 0,
    prevMargin = 0,
    nextMargin = 160
  ) => `      <hh:paraPr id="${id}" tabPrIDRef="0" condense="0" fontLineHeight="0" snapToGrid="1" suppressLineNumbers="0" checked="0">
        <hh:align horizontal="${align}" vertical="BASELINE"/>
        <hh:heading type="NONE" idRef="0" level="0"/>
        <hh:breakSetting breakLatinWord="KEEP_WORD" breakNonLatinWord="KEEP_WORD" widowOrphan="0" keepWithNext="0" keepLines="0" pageBreakBefore="0" lineWrap="BREAK"/>
        <hh:autoSpacing eAsianEng="0" eAsianNum="0"/>
        <hh:margin>
          <hc:intent value="0" unit="HWPUNIT"/>
          <hc:left value="${leftMargin}" unit="HWPUNIT"/>
          <hc:right value="0" unit="HWPUNIT"/>
          <hc:prev value="${prevMargin}" unit="HWPUNIT"/>
          <hc:next value="${nextMargin}" unit="HWPUNIT"/>
        </hh:margin>
        <hh:lineSpacing type="PERCENT" value="${lineSpacing}" unit="HWPUNIT"/>
        <hh:border borderFillIDRef="1" offsetLeft="0" offsetRight="0" offsetTop="0" offsetBottom="0" connect="0" ignoreMargin="0"/>
      </hh:paraPr>`;

  const borderFill = (
    id: number,
    borderType: 'NONE' | 'SOLID',
    borderWidth: string,
    borderColor: string,
    fillColor?: string
  ) => `      <hh:borderFill id="${id}" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0">
        <hh:slash type="NONE" Crooked="0" isCounter="0"/>
        <hh:backSlash type="NONE" Crooked="0" isCounter="0"/>
        <hh:leftBorder type="${borderType}" width="${borderWidth}" color="${borderColor}"/>
        <hh:rightBorder type="${borderType}" width="${borderWidth}" color="${borderColor}"/>
        <hh:topBorder type="${borderType}" width="${borderWidth}" color="${borderColor}"/>
        <hh:bottomBorder type="${borderType}" width="${borderWidth}" color="${borderColor}"/>
        <hh:diagonal type="NONE" width="0.1 mm" color="#000000"/>
        ${
          fillColor
            ? `<hc:fillBrush><hc:winBrush faceColor="${fillColor}" hatchColor="#999999" alpha="0"/></hc:fillBrush>`
            : ''
        }
      </hh:borderFill>`;

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>
<hh:head xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hp10="http://www.hancom.co.kr/hwpml/2016/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" xmlns:hhs="http://www.hancom.co.kr/hwpml/2011/history" xmlns:hm="http://www.hancom.co.kr/hwpml/2011/master-page" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf/" xmlns:ooxmlchart="http://www.hancom.co.kr/hwpml/2016/ooxmlchart" xmlns:hwpunitchar="http://www.hancom.co.kr/hwpml/2016/HwpUnitChar" xmlns:epub="http://www.idpf.org/2007/ops" xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0" version="1.4" secCnt="1">
  <hh:beginNum page="1" footnote="1" endnote="1" pic="1" tbl="1" equation="1"/>
  <hh:refList>
    <hh:fontfaces itemCnt="7">
${fontfacesXml}
    </hh:fontfaces>
    <hh:borderFills itemCnt="5">
${borderFill(1, 'NONE', '0.1 mm', '#000000')}
${borderFill(2, 'SOLID', '0.12 mm', '#CBD5E1', '#FFFFFF')}
${borderFill(3, 'SOLID', '0.12 mm', '#94A3B8', '#EFF4FA')}
${borderFill(4, 'SOLID', '0.25 mm', '#1D4ED8', '#EFF6FF')}
${borderFill(5, 'SOLID', '0.25 mm', '#DC2626', '#FEF2F2')}
    </hh:borderFills>
    <hh:charProperties itemCnt="7">
${charPr(0, 1000, 0, '#111827', false)}
${charPr(1, 1600, 1, '#0F172A', true)}
${charPr(2, 1150, 1, '#1E3A8A', true)}
${charPr(3, 950, 1, '#1E293B', true)}
${charPr(4, 900, 0, '#1F2937', false)}
${charPr(5, 950, 1, '#B91C1C', true)}
${charPr(6, 850, 1, '#475569', false)}
    </hh:charProperties>
    <hh:tabProperties itemCnt="1">
      <hh:tabPr id="0" autoTabLeft="0" autoTabRight="0"/>
    </hh:tabProperties>
    <hh:numberings itemCnt="1">
      <hh:numbering id="1" start="0"/>
    </hh:numberings>
    <hh:paraProperties itemCnt="6">
${paraPr(0, 'LEFT', 160, 0, 0, 140)}
${paraPr(1, 'CENTER', 150, 0, 100, 220)}
${paraPr(2, 'LEFT', 150, 0, 500, 180)}
${paraPr(3, 'LEFT', 155, 360, 0, 120)}
${paraPr(4, 'LEFT', 135, 0, 0, 60)}
${paraPr(5, 'CENTER', 130, 0, 0, 40)}
    </hh:paraProperties>
    <hh:styles itemCnt="1">
      <hh:style id="0" type="PARA" name="바탕글" engName="Normal" paraPrIDRef="0" charPrIDRef="0" nextStyleIDRef="0" langID="1042" lockForm="0"/>
    </hh:styles>
  </hh:refList>
</hh:head>`;
}
