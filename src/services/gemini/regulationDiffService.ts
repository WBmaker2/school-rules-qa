import {
  parseRegulationVersionDiff,
  regulationVersionDiffJsonSchema,
} from '../../schemas/qaSchemas';
import type {
  RegulationDiffItem,
  RegulationDocument,
  RegulationVersionDiffReport,
  RevisionDraft,
} from '../../types/rulesQa';
import { extractInteractionOutputText } from './citationParser';
import { createGeminiClient, delayMs, GEMINI_MODEL, withRateLimitRetry } from './geminiClient';
import { hasActiveAiCredential } from './proxyTransport';
import { loadLocalTextDocument } from '../storageManager';

interface ParsedArticle {
  key: string; // e.g. "제14조"
  header: string;
  body: string;
}

function splitIntoArticles(fullText: string): Map<string, ParsedArticle> {
  const map = new Map<string, ParsedArticle>();
  const lines = fullText.split('\n');
  let currentKey: string | null = null;
  let currentHeader = '';
  let buffer: string[] = [];

  const flush = () => {
    if (currentKey) {
      map.set(currentKey, {
        key: currentKey,
        header: currentHeader,
        body: buffer.join('\n').trim(),
      });
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const match = line.match(/^(제\s*\d+\s*조(?:\s*의\s*\d+)?)/);
    if (match) {
      flush();
      currentKey = match[1].replace(/\s+/g, '');
      currentHeader = line;
      buffer = [line];
    } else if (currentKey && line) {
      buffer.push(line);
    }
  }
  flush();
  return map;
}

/**
 * Computes a deterministic article-level diff (ADDED / MODIFIED / REMOVED)
 * directly from two local extracted regulation texts.
 */
export function computeLocalArticleDiff(params: {
  oldText: string;
  newText: string;
  oldDocName: string;
  newDocName: string;
  schoolName: string;
}): RegulationVersionDiffReport {
  const oldMap = splitIntoArticles(params.oldText);
  const newMap = splitIntoArticles(params.newText);
  const items: RegulationDiffItem[] = [];

  const allKeys = Array.from(new Set([...oldMap.keys(), ...newMap.keys()])).sort((a, b) => {
    const na = Number(a.match(/\d+/)?.[0] ?? 0);
    const nb = Number(b.match(/\d+/)?.[0] ?? 0);
    return na - nb;
  });

  for (const key of allKeys) {
    const oldArt = oldMap.get(key);
    const newArt = newMap.get(key);

    if (!oldArt && newArt) {
      items.push({
        id: `diff-add-${key}`,
        changeType: 'ADDED',
        articleRef: newArt.header.slice(0, 40),
        oldClause: '<신 설>',
        newClause: newArt.body,
        changeSummary: `${key} 조항이 신설되었습니다.`,
        impactNote: '전입·담당 교사는 신설된 기준 및 절차를 새 학년도 업무에 반영해야 합니다.',
      });
    } else if (oldArt && !newArt) {
      items.push({
        id: `diff-rem-${key}`,
        changeType: 'REMOVED',
        articleRef: oldArt.header.slice(0, 40),
        oldClause: oldArt.body,
        newClause: '<삭 제>',
        changeSummary: `${key} 조항이 삭제되었습니다.`,
        impactNote: '기존 조항을 근거로 행정 처리하지 않도록 주의하세요.',
      });
    } else if (oldArt && newArt) {
      const normOld = oldArt.body.replace(/\s+/g, ' ').trim();
      const normNew = newArt.body.replace(/\s+/g, ' ').trim();
      if (normOld !== normNew) {
        items.push({
          id: `diff-mod-${key}`,
          changeType: 'MODIFIED',
          articleRef: newArt.header.slice(0, 40),
          oldClause: oldArt.body,
          newClause: newArt.body,
          changeSummary: `${key} 내용이 전년도 대비 개정되었습니다.`,
          impactNote: '변경된 수치·기한·단서 조항을 신·구 원문으로 확인하세요.',
        });
      }
    }
  }

  const added = items.filter((i) => i.changeType === 'ADDED').length;
  const modified = items.filter((i) => i.changeType === 'MODIFIED').length;
  const removed = items.filter((i) => i.changeType === 'REMOVED').length;

  return {
    id: `diff-local-${Date.now()}`,
    schoolName: params.schoolName,
    oldDocName: params.oldDocName,
    newDocName: params.newDocName,
    createdAt: new Date().toISOString(),
    overallSummary:
      items.length > 0
        ? `"${params.oldDocName}" 대비 "${params.newDocName}"에서 신설 ${added}건 · 개정 ${modified}건 · 삭제 ${removed}건(총 ${items.length}건)의 조항 변화가 확인되었습니다.`
        : '두 문서의 조항 원문이 동일하거나 조항(제○조) 패턴을 찾지 못했습니다.',
    items,
    isDemo: false,
  };
}

export async function runDemoRegulationVersionDiff(params: {
  schoolName: string;
  oldDocName?: string;
  newDocName?: string;
}): Promise<RegulationVersionDiffReport> {
  await delayMs(260);
  return {
    id: `diff-demo-${Date.now()}`,
    schoolName: params.schoolName || '우리 학교',
    oldDocName: params.oldDocName || '2025_우리학교_학업성적관리규정.hwpx',
    newDocName: params.newDocName || '2026_우리학교_학업성적관리규정.pdf',
    createdAt: new Date().toISOString(),
    overallSummary:
      '2025학년도 대비 2026학년도 학업성적관리규정에서는 법정감염병 등교중지 100% 인정점 단서가 신설되고, 수행평가 이의신청 기한이 3일에서 5일로 확대되었으며, 종이 성적통지표 출력 의무 조항이 삭제되었습니다.',
    items: [
      {
        id: 'demo-diff-1',
        changeType: 'MODIFIED',
        articleRef: '제14조 제2항 (결시생 인정점)',
        oldClause: '질병으로 인한 지필평가 결시는 진단서 제출 시 일괄 80% 인정점을 부여한다.',
        newClause:
          '① 일반 질병 결시는 80% 인정점을 부여한다.\n② 다만, 법정감염병으로 학교장이 등교중지를 명한 출석인정 결석은 100% 인정점을 부여한다.',
        changeSummary: '법정감염병 등교중지 결시생 100% 인정점 예외 단서 추가',
        impactNote: '독감·코로나 등 법정감염병 결시 학생은 나이스 출석인정 결석 및 100% 산출 필수',
      },
      {
        id: 'demo-diff-2',
        changeType: 'ADDED',
        articleRef: '제18조의2 (AI 활용 수행평가 유의사항)',
        oldClause: '<신 설>',
        newClause:
          '수행평가에서 생성형 AI 도구를 활용할 경우 평가계획서에 허용 범위와 출처 표기 기준을 사전 고지하여야 한다.',
        changeSummary: '생성형 AI 활용 수행평가 사전 고지 및 출처 표기 조항 신설',
        impactNote: '학기 초 교과별 평가계획서 및 학부모 안내문에 AI 허용 기준 명시 필요',
      },
      {
        id: 'demo-diff-3',
        changeType: 'REMOVED',
        articleRef: '제22조 제3항 (종이 성적표 일괄 배부)',
        oldClause: '학기말 성적통지표는 전교생에게 종이 출력물로 일괄 배부하고 학부모 서명을 회수한다.',
        newClause: '<삭 제>',
        changeSummary: '나이스 학부모서비스 온라인 열람 정착에 따른 종이 성적표 일괄 배부 의무 삭제',
        impactNote: '희망 가정에 한해 개별 출력 제공, 기본은 나이스 학부모서비스 온라인 안내',
      },
    ],
    isDemo: true,
  };
}

export async function executeRegulationVersionDiff(params: {
  apiKey: string;
  hasActiveCredential: boolean;
  schoolName: string;
  fileSearchStoreName: string | null;
  oldDoc: RegulationDocument;
  newDoc: RegulationDocument;
}): Promise<RegulationVersionDiffReport> {
  const [oldLocalText, newLocalText] = await Promise.all([
    loadLocalTextDocument(params.oldDoc.id),
    loadLocalTextDocument(params.newDoc.id),
  ]);

  // If both local texts exist and no live API key/proxy, run deterministic local diff
  if (!params.hasActiveCredential && !hasActiveAiCredential({ apiKey: params.apiKey, connectionMode: 'byok', schoolProxyUrl: '', schoolAccessCode: '' })) {
    if (oldLocalText && newLocalText && params.oldDoc.id !== params.newDoc.id) {
      const localDiff = computeLocalArticleDiff({
        oldText: oldLocalText,
        newText: newLocalText,
        oldDocName: params.oldDoc.displayName,
        newDocName: params.newDoc.displayName,
        schoolName: params.schoolName,
      });
      if (localDiff.items.length > 0) return localDiff;
    }
    return runDemoRegulationVersionDiff({
      schoolName: params.schoolName,
      oldDocName: params.oldDoc.displayName,
      newDocName: params.newDoc.displayName,
    });
  }

  const ai = createGeminiClient(params.apiKey);

  // If local texts are available, send them directly for ultra-accurate semantic diff; otherwise use File Search Store
  const hasBothTexts = Boolean(oldLocalText && newLocalText);
  const prompt = hasBothTexts
    ? `당신은 "${params.schoolName}"의 규정 변경 분석 전문가입니다.
전입·복직 교사가 한눈에 파악할 수 있도록 [구버전 규정]과 [신버전 규정]의 신설(ADDED)·개정(MODIFIED)·삭제(REMOVED) 조항을 JSON 스키마로 정리해 주세요.

[구버전: ${params.oldDoc.displayName}]
${oldLocalText!.slice(0, 18000)}

[신버전: ${params.newDoc.displayName}]
${newLocalText!.slice(0, 18000)}`
    : `당신은 "${params.schoolName}"의 규정 변경 분석 전문가입니다.
업로드된 규정집 서고(File Search)에서 구버전 "${params.oldDoc.displayName}"과 신버전 "${params.newDoc.displayName}"을 비교하여 신설(ADDED)·개정(MODIFIED)·삭제(REMOVED)된 핵심 조항을 JSON 스키마로 정리해 주세요.`;

  const { result: interaction } = await withRateLimitRetry(() =>
    ai.interactions.create({
      model: GEMINI_MODEL,
      store: false,
      input: prompt,
      tools:
        !hasBothTexts && params.fileSearchStoreName
          ? [{ type: 'file_search', file_search_store_names: [params.fileSearchStoreName] }]
          : undefined,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: regulationVersionDiffJsonSchema as unknown as Record<string, unknown>,
      },
      generation_config: { thinking_level: 'medium' },
    })
  );

  const report = parseRegulationVersionDiff({
    rawText: extractInteractionOutputText(interaction),
    schoolName: params.schoolName,
    oldDocName: params.oldDoc.displayName,
    newDocName: params.newDoc.displayName,
    isDemo: false,
  });

  if (report.items.length === 0 && oldLocalText && newLocalText) {
    return computeLocalArticleDiff({
      oldText: oldLocalText,
      newText: newLocalText,
      oldDocName: params.oldDoc.displayName,
      newDocName: params.newDoc.displayName,
      schoolName: params.schoolName,
    });
  }

  return report;
}

export function convertDiffReportToRevisionDraft(
  report: RegulationVersionDiffReport
): RevisionDraft {
  return {
    regulationName: `${report.schoolName} ${report.newDocName.replace(/\.(pdf|hwpx|docx|xlsx|txt)$/i, '')}`,
    committeeName: '전입·교직원 전달연수 / 위원회 참고',
    effectiveDateProposal: '신학년도 적용 기준',
    summaryReason: report.overallSummary,
    rows: report.items.map((item, idx) => ({
      id: `diff-rev-${idx}`,
      articleRef: item.articleRef,
      currentClause: item.oldClause || '<신 설>',
      proposedClause: item.newClause || '<삭 제>',
      revisionReason: `${item.changeSummary} (${item.impactNote})`,
      basisNotice: `${report.oldDocName} → ${report.newDocName} 학년도 개정 비교`,
    })),
    generatedAt: new Date().toISOString(),
    isDemo: report.isDemo,
  };
}
