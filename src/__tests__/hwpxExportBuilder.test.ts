import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import type { ChatMessage } from '../types/rulesQa';
import { buildSessionFaqHwpx, buildSingleQaHwpx } from '../services/hwpx/hwpxExportBuilder';
import { A4_CONTENT_WIDTH } from '../services/hwpx/templates/qaSectionXml';

function readFirstZipLocalHeader(bytes: Uint8Array): {
  compressionMethod: number;
  fileName: string;
} {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const signature = view.getUint32(0, true);
  expect(signature).toBe(0x04034b50); // PK\x03\x04
  const compressionMethod = view.getUint16(8, true);
  const nameLen = view.getUint16(26, true);
  const fileName = new TextDecoder().decode(bytes.subarray(30, 30 + nameLen));
  return { compressionMethod, fileName };
}

function assertWellFormedXml(xmlString: string): Document {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlString, 'application/xml');
  const errors = doc.getElementsByTagName('parsererror');
  expect(errors.length).toBe(0);
  return doc;
}

const sampleMessage: ChatMessage = {
  id: 'msg-1',
  role: 'assistant',
  createdAt: '2026-03-15T09:30:00.000Z',
  question: '지필평가 당일 병결 <독감 & 감기> 학생 인정점은?',
  mode: 'cross_check',
  thinkingLevel: 'high',
  answer: {
    verdict: 'NOTICE_SUPERSEDES',
    confidenceLevel: 'HIGH_GROUNDED',
    summaryAnswer: '일반 병결은 80% [규정1], 법정감염병 등교중지는 100%입니다 [공지1].',
    schoolRuleRefs: [
      {
        docName: '2026_학업성적관리규정.pdf',
        articleRef: '제14조 제2항',
        exactQuote: '질병 결시 시 80% 인정점 부여 (<5일 이내 진단서 제출>)',
        interpretation: '일반 질병 결시 기준',
        pageNumber: 12,
      },
    ],
    officeNoticeRefs: [
      {
        noticeTitle: '2026 학업성적관리 지침 개정 & 유의사항',
        url: 'https://www.sen.go.kr/board/view.do?boardId=notice&seq=2026&mode=read',
        effectiveDate: '2026-03-01',
        exactQuote: '법정감염병 등교중지는 출석인정 결석(100%)으로 처리한다.',
        keyChange: '독감 등 법정감염병 100% 인정',
      },
    ],
    conflictDetail: '학교 규정에 법정감염병 100% 예외 조항 보완 필요',
    actionChecklist: [
      {
        stepOrder: 1,
        task: '의사 진단서 확인 & 나이스 출결 입력',
        requiredForm: '인정점 산출 신청서',
        warningNote: '결시일로부터 5일 이내',
      },
    ],
    followUpQuestions: ['약봉투도 인정되나요?'],
  },
  fileCitations: [
    {
      id: 'fc-1',
      fileName: '2026_학업성적관리규정.pdf',
      source: '제14조 제2항 원문',
      pageNumber: 12,
    },
  ],
  urlCitations: [
    {
      id: 'uc-1',
      title: '2026 학업성적관리 지침 개정',
      url: 'https://www.sen.go.kr/board/view.do?boardId=notice&seq=2026&mode=read',
    },
  ],
};

describe('hwpxExportBuilder', () => {
  it('builds a valid single Q&A HWPX with uncompressed first mimetype entry, escaped XML, and A4 table widths', async () => {
    const result = await buildSingleQaHwpx(sampleMessage, '한빛중학교');

    // 1) Raw ZIP check: first entry is mimetype with STORE (method 0)
    const header = readFirstZipLocalHeader(result.bytes);
    expect(header.fileName).toBe('mimetype');
    expect(header.compressionMethod).toBe(0);

    // 2) Reopen with JSZip and validate all required OWPML XML files
    const zip = await JSZip.loadAsync(result.bytes);
    expect(await zip.file('mimetype')?.async('string')).toBe('application/hwp+zip');
    expect(zip.file('Preview/PrvText.txt')).toBeTruthy();

    const xmlFiles = [
      'version.xml',
      'settings.xml',
      'META-INF/container.xml',
      'META-INF/manifest.xml',
      'Contents/content.hpf',
      'Contents/header.xml',
      'Contents/section0.xml',
    ];

    for (const path of xmlFiles) {
      const content = await zip.file(path)?.async('string');
      expect(content).toBeTruthy();
      assertWellFormedXml(content!);
    }

    // 3) Verify URL ampersands and angle brackets were properly XML-escaped
    const sectionXml = (await zip.file('Contents/section0.xml')?.async('string'))!;
    expect(sectionXml).toContain('boardId=notice&amp;seq=2026&amp;mode=read');
    expect(sectionXml).toContain('&lt;독감 &amp; 감기&gt;');

    // 4) Verify every table row's cell widths sum to A4_CONTENT_WIDTH (48190)
    const sectionDoc = assertWellFormedXml(sectionXml);
    const tables = sectionDoc.getElementsByTagName('hp:tbl');
    expect(tables.length).toBeGreaterThanOrEqual(3);

    for (let t = 0; t < tables.length; t += 1) {
      const rows = tables[t].getElementsByTagName('hp:tr');
      for (let r = 0; r < rows.length; r += 1) {
        const cellSzs = rows[r].getElementsByTagName('hp:cellSz');
        let sum = 0;
        for (let c = 0; c < cellSzs.length; c += 1) {
          sum += Number(cellSzs[c].getAttribute('width'));
        }
        expect(sum).toBe(A4_CONTENT_WIDTH);
      }
    }
  });

  it('builds a session FAQ HWPX with TOC and pageBreak="1" between Q&A entries', async () => {
    const secondMessage: ChatMessage = {
      ...sampleMessage,
      id: 'msg-2',
      question: '경조사 휴가 일수는?',
    };
    const result = await buildSessionFaqHwpx([sampleMessage, secondMessage], '한빛중학교');
    const zip = await JSZip.loadAsync(result.bytes);
    const sectionXml = (await zip.file('Contents/section0.xml')?.async('string'))!;
    assertWellFormedXml(sectionXml);

    expect(sectionXml).toContain('업무 규정 · 교육청 공지 인수인계 FAQ집');
    expect(sectionXml).toContain('pageBreak="1"');
    expect(sectionXml).toContain('[질의 1]');
    expect(sectionXml).toContain('[질의 2]');
  });
});
