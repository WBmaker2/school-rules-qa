import JSZip from 'jszip';
import type { ChatMessage } from '../../types/rulesQa';
import {
  HWPX_MIMETYPE,
  buildContainerXml,
  buildManifestXml,
  buildSettingsXml,
  buildVersionXml,
} from './templates/containerXml';
import { buildContentHpf } from './templates/contentHpf';
import { buildHeaderXml } from './templates/headerXml';
import {
  buildSessionFaqSectionXml,
  buildSingleQaSectionXml,
  getModeKoreanLabel,
  getVerdictKoreanLabel,
} from './templates/qaSectionXml';
import { sanitizeFilename } from './xmlEscape';

export interface HwpxExportResult {
  blob: Blob;
  bytes: Uint8Array;
  fileName: string;
}

async function packageHwpxArchive(params: {
  title: string;
  section0Xml: string;
  previewText: string;
  fileName: string;
}): Promise<HwpxExportResult> {
  const zip = new JSZip();

  // KS X 6101 / OCF strict rule: mimetype MUST be first entry with STORE (no compression)
  zip.file('mimetype', HWPX_MIMETYPE, { compression: 'STORE' });
  zip.file('version.xml', buildVersionXml(), { compression: 'DEFLATE' });
  zip.file('settings.xml', buildSettingsXml(), { compression: 'DEFLATE' });
  zip.file('META-INF/container.xml', buildContainerXml(), { compression: 'DEFLATE' });
  zip.file('META-INF/manifest.xml', buildManifestXml(), { compression: 'DEFLATE' });
  zip.file('Contents/content.hpf', buildContentHpf(params.title), { compression: 'DEFLATE' });
  zip.file('Contents/header.xml', buildHeaderXml(), { compression: 'DEFLATE' });
  zip.file('Contents/section0.xml', params.section0Xml, { compression: 'DEFLATE' });
  zip.file('Preview/PrvText.txt', params.previewText, { compression: 'DEFLATE' });

  const bytes = await zip.generateAsync({
    type: 'uint8array',
    mimeType: HWPX_MIMETYPE,
    compression: 'DEFLATE',
  });

  // Create a clean ArrayBuffer copy for Blob compatibility
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: HWPX_MIMETYPE });

  return {
    blob,
    bytes,
    fileName: params.fileName,
  };
}

export async function buildSingleQaHwpx(
  message: ChatMessage,
  schoolName: string
): Promise<HwpxExportResult> {
  const shortTopic = sanitizeFilename(message.question.slice(0, 28));
  const fileName = `업무규정_교차검증_근거서_${shortTopic}.hwpx`;
  const title = `${schoolName} 업무 규정 근거 확인서 - ${message.question.slice(0, 40)}`;
  const section0Xml = buildSingleQaSectionXml(message, schoolName);
  const previewText = [
    `[${schoolName}] 업무 규정 근거 확인서`,
    `질의: ${message.question}`,
    `판정: ${message.answer ? getVerdictKoreanLabel(message.answer.verdict) : '미확인'}`,
    `결론: ${message.answer?.summaryAnswer ?? ''}`,
  ].join('\n');

  return packageHwpxArchive({ title, section0Xml, previewText, fileName });
}

export async function buildSessionFaqHwpx(
  messages: ChatMessage[],
  schoolName: string
): Promise<HwpxExportResult> {
  const qaMessages = messages.filter((m) => m.role === 'assistant' && m.answer);
  if (qaMessages.length === 0) {
    throw new Error('내보낼 Q&A 답변 내역이 없습니다.');
  }

  const today = new Date().toISOString().slice(0, 10);
  const fileName = `${sanitizeFilename(schoolName)}_업무인수인계_FAQ집_${today}.hwpx`;
  const title = `${schoolName} 업무 규정 인수인계 FAQ집 (${qaMessages.length}건)`;
  const section0Xml = buildSessionFaqSectionXml(qaMessages, schoolName);
  const previewText = [
    `[${schoolName}] 업무 규정 · 교육청 공지 인수인계 FAQ집`,
    `총 ${qaMessages.length}건 수록`,
    ...qaMessages.map((m, idx) => `${idx + 1}. ${m.question}`),
  ].join('\n');

  return packageHwpxArchive({ title, section0Xml, previewText, fileName });
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function buildMarkdownReport(messages: ChatMessage[], schoolName: string): string {
  const qaMessages = messages.filter((m) => m.role === 'assistant' && m.answer);
  if (qaMessages.length === 0) return '';

  const lines: string[] = [
    `# ${schoolName} 학교 규정 · 교육청 공지 Q&A 검토 보고서`,
    '',
    `> 작성일: ${new Date().toLocaleString('ko-KR')}`,
    '',
  ];

  qaMessages.forEach((msg, idx) => {
    const ans = msg.answer!;
    lines.push(`## ${idx + 1}. ${msg.question}`);
    lines.push(`- **검증 모드**: ${getModeKoreanLabel(msg.mode)}`);
    lines.push(`- **교차 검증 판정**: ${getVerdictKoreanLabel(ans.verdict)}`);
    lines.push('');
    lines.push('### 핵심 결론');
    lines.push(ans.summaryAnswer);
    lines.push('');

    if (ans.conflictDetail) {
      lines.push(`> **⚠️ 규정·공지 상충 주의**: ${ans.conflictDetail}`);
      lines.push('');
    }

    if (ans.schoolRuleRefs.length > 0) {
      lines.push('### 우리 학교 규정 근거');
      lines.push('| 문서명 | 조항 | 원문 발췌 | 실무 해석 |');
      lines.push('| :--- | :--- | :--- | :--- |');
      ans.schoolRuleRefs.forEach((r) => {
        lines.push(
          `| ${r.docName} | ${r.articleRef} | "${r.exactQuote.replace(/\|/g, '\\|')}" | ${r.interpretation.replace(/\|/g, '\\|')} |`
        );
      });
      lines.push('');
    }

    if (ans.officeNoticeRefs.length > 0) {
      lines.push('### 교육청 최신 공지 근거');
      lines.push('| 공지명 | 시행일 | 핵심 지침 | 출처 |');
      lines.push('| :--- | :--- | :--- | :--- |');
      ans.officeNoticeRefs.forEach((n) => {
        lines.push(
          `| ${n.noticeTitle.replace(/\|/g, '\\|')} | ${n.effectiveDate || '-'} | ${n.keyChange.replace(/\|/g, '\\|')} | ${n.url || '첨부 본문'} |`
        );
      });
      lines.push('');
    }

    if (ans.actionChecklist.length > 0) {
      lines.push('### 실무 처리 체크리스트');
      ans.actionChecklist.forEach((item) => {
        const extra = [
          item.requiredForm ? `서식: ${item.requiredForm}` : '',
          item.warningNote ? `유의: ${item.warningNote}` : '',
        ]
          .filter(Boolean)
          .join(' / ');
        lines.push(`- [ ] **${item.stepOrder}단계**: ${item.task}${extra ? ` (${extra})` : ''}`);
      });
      lines.push('');
    }
  });

  return lines.join('\n');
}
