import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import type { ChatMessage, RevisionDraft } from '../types/rulesQa';
import {
  buildRevisionComparisonHwpx,
  buildSessionFaqHwpx,
  buildSingleQaHwpx,
} from '../services/hwpx/hwpxExportBuilder';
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

function assertAllTableRowWidthsMatchA4(sectionDoc: Document): number {
  const tables = sectionDoc.getElementsByTagName('hp:tbl');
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
  return tables.length;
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
        noticeTitle: '경상북도교육청 2026 학업성적관리 지침 개정 & 유의사항',
        url: 'https://www.gbe.kr/main/na/ntt/selectNttList.do?mi=3626&bbsId=1887',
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
      title: '경상북도교육청 2026 학업성적관리 지침 개정',
      url: 'https://www.gbe.kr/main/na/ntt/selectNttList.do?mi=3626&bbsId=1887',
    },
  ],
};

const sampleRevisionDraft: RevisionDraft = {
  regulationName: '경북 한빛중학교 학업성적관리규정',
  committeeName: '학업성적관리위원회',
  effectiveDateProposal: '2026년 3월 1일',
  summaryReason: '경상북도교육청 시행지침 개정 사항 반영',
  rows: [
    {
      articleRef: '제14조 제2항',
      currentClause: '질병 결시 시 80% 인정점을 부여한다.',
      proposedClause: '일반 질병 결시 시 80%, 법정감염병 등교중지 시 100% 인정점을 부여한다.',
      revisionReason: '법정감염병 출석인정 결석 100% 인정 기준 명문화',
      basisNotice: '경상북도교육청 2026 학업성적관리 시행지침',
    },
  ],
  generatedAt: '2026-03-15T09:30:00.000Z',
};

describe('hwpxExportBuilder', () => {
  it('builds a valid single Q&A HWPX with uncompressed mimetype, default 3-col approval box, footer page numbers, and A4 table widths', async () => {
    const result = await buildSingleQaHwpx(sampleMessage, '경북 한빛중학교');

    const header = readFirstZipLocalHeader(result.bytes);
    expect(header.fileName).toBe('mimetype');
    expect(header.compressionMethod).toBe(0);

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

    const sectionXml = (await zip.file('Contents/section0.xml')?.async('string'))!;
    expect(sectionXml).toContain('mi=3626&amp;bbsId=1887');
    expect(sectionXml).toContain('&lt;독감 &amp; 감기&gt;');
    // Default 3-col approval box (담당 · 교감 · 교장, no 부장)
    expect(sectionXml).toContain('<hp:t>담당</hp:t>');
    expect(sectionXml).toContain('<hp:t>교감</hp:t>');
    expect(sectionXml).toContain('<hp:t>교장</hp:t>');
    expect(sectionXml).not.toContain('<hp:t>부장</hp:t>');
    // Default footer page number
    expect(sectionXml).toContain('numType="PAGE"');

    const sectionDoc = assertWellFormedXml(sectionXml);
    expect(assertAllTableRowWidthsMatchA4(sectionDoc)).toBeGreaterThanOrEqual(4);
  });

  it('builds a 3-column revision comparison HWPX (신·구조문대비표) with optional 4-col approval box', async () => {
    const result = await buildRevisionComparisonHwpx(sampleRevisionDraft, '경북 한빛중학교', {
      approvalMode: '4col',
      includePageNumbers: true,
    });

    const header = readFirstZipLocalHeader(result.bytes);
    expect(header.fileName).toBe('mimetype');
    expect(header.compressionMethod).toBe(0);

    const zip = await JSZip.loadAsync(result.bytes);
    const sectionXml = (await zip.file('Contents/section0.xml')?.async('string'))!;
    const sectionDoc = assertWellFormedXml(sectionXml);

    expect(sectionXml).toContain('신·구조문대비표');
    expect(sectionXml).toContain('현 행');
    expect(sectionXml).toContain('개 정 (안)');
    expect(sectionXml).toContain('<hp:t>부장</hp:t>');
    expect(sectionXml).toContain('numType="PAGE"');
    expect(assertAllTableRowWidthsMatchA4(sectionDoc)).toBeGreaterThanOrEqual(3);
  });

  it('builds a session FAQ HWPX with TOC and pageBreak="1" between Q&A entries', async () => {
    const secondMessage: ChatMessage = {
      ...sampleMessage,
      id: 'msg-2',
      question: '경조사 휴가 일수는?',
    };
    const result = await buildSessionFaqHwpx([sampleMessage, secondMessage], '경북 한빛중학교', {
      approvalMode: 'none',
      includePageNumbers: false,
    });
    const zip = await JSZip.loadAsync(result.bytes);
    const sectionXml = (await zip.file('Contents/section0.xml')?.async('string'))!;
    assertWellFormedXml(sectionXml);

    expect(sectionXml).toContain('업무 규정 · 교육청 공지 인수인계 FAQ집');
    expect(sectionXml).toContain('pageBreak="1"');
    expect(sectionXml).not.toContain('numType="PAGE"');
  });
});
