import type { CrossCheckVerdict, FaqAnalyticsEvent, QaMode } from '../types/rulesQa';
import { getActiveProxyConfig, isSchoolProxyActive } from './gemini/proxyTransport';
import { scanAndSanitizePii } from './piiSanitizer';

export interface TopFaqItem {
  question: string;
  category: string;
  count: number;
  conflictCount: number;
  lastAskedAt: string;
}

export interface CategoryBreakdownItem {
  category: string;
  count: number;
  percent: number;
}

export interface FaqAnalyticsSummary {
  totalQueries: number;
  conflictRatePercent: number;
  categoryBreakdown: CategoryBreakdownItem[];
  topQuestions: TopFaqItem[];
}

export function inferQuestionCategory(question: string): string {
  if (/성적|인정점|지필|수행평가|결시|병결|이의신청/.test(question)) return '학업성적';
  if (/경조사|휴가|복무|병가|연가|41조|연수|나이스/.test(question)) return '복무';
  if (/출장|여비|관내|관외|예산|회계|품의/.test(question)) return '예산/회계';
  if (/방과후|늘봄|돌봄|학운위|강사/.test(question)) return '방과후/돌봄';
  if (/출결|체험학습|생활|징계|학폭|등교중지/.test(question)) return '생활규정';
  return '기타';
}

export function createAnonymousFaqEvent(params: {
  question: string;
  verdict: CrossCheckVerdict;
  mode: QaMode;
}): FaqAnalyticsEvent {
  // Always run PiiSanitizer before recording analytics so zero PII is ever stored
  const sanitized = scanAndSanitizePii(params.question.trim()).sanitizedText;
  return {
    id: `faq-ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
    category: inferQuestionCategory(sanitized),
    sanitizedQuestion: sanitized,
    verdict: params.verdict,
    mode: params.mode,
  };
}

export function computeFaqAnalyticsSummary(events: FaqAnalyticsEvent[]): FaqAnalyticsSummary {
  const totalQueries = events.length;
  if (totalQueries === 0) {
    return {
      totalQueries: 0,
      conflictRatePercent: 0,
      categoryBreakdown: [],
      topQuestions: [],
    };
  }

  let conflictTotal = 0;
  const catCounts = new Map<string, number>();
  const qMap = new Map<string, TopFaqItem>();

  for (const ev of events) {
    const isConflict =
      ev.verdict === 'CONFLICT_CRITICAL' as unknown ||
      ev.verdict === 'CONFLICT_REVIEW_NEEDED' ||
      ev.verdict === 'NOTICE_SUPERSEDES';
    if (isConflict) conflictTotal += 1;

    catCounts.set(ev.category, (catCounts.get(ev.category) ?? 0) + 1);

    const normalizedKey = ev.sanitizedQuestion.replace(/\s+/g, ' ').trim();
    const existing = qMap.get(normalizedKey);
    if (existing) {
      existing.count += 1;
      if (isConflict) existing.conflictCount += 1;
      if (ev.createdAt > existing.lastAskedAt) existing.lastAskedAt = ev.createdAt;
    } else {
      qMap.set(normalizedKey, {
        question: normalizedKey,
        category: ev.category,
        count: 1,
        conflictCount: isConflict ? 1 : 0,
        lastAskedAt: ev.createdAt,
      });
    }
  }

  const categoryBreakdown: CategoryBreakdownItem[] = Array.from(catCounts.entries())
    .map(([category, count]) => ({
      category,
      count,
      percent: Math.round((count / totalQueries) * 100),
    }))
    .sort((a, b) => b.count - a.count);

  const topQuestions = Array.from(qMap.values())
    .sort((a, b) => b.count - a.count || b.lastAskedAt.localeCompare(a.lastAskedAt))
    .slice(0, 20);

  return {
    totalQueries,
    conflictRatePercent: Math.round((conflictTotal / totalQueries) * 100),
    categoryBreakdown,
    topQuestions,
  };
}

export async function reportFaqEventToSchoolProxy(event: FaqAnalyticsEvent): Promise<void> {
  if (!isSchoolProxyActive()) return;
  const proxy = getActiveProxyConfig();
  try {
    await fetch(`${proxy.proxyUrl}/api/analytics/event`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-School-Code': proxy.accessCode,
      },
      body: JSON.stringify(event),
    });
  } catch {
    // Non-blocking best-effort analytics
  }
}

export async function fetchRemoteSchoolFaqEvents(): Promise<FaqAnalyticsEvent[] | null> {
  if (!isSchoolProxyActive()) return null;
  const proxy = getActiveProxyConfig();
  try {
    const res = await fetch(`${proxy.proxyUrl}/api/analytics/top-faq`, {
      headers: { 'X-School-Code': proxy.accessCode },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { events?: FaqAnalyticsEvent[] };
    return Array.isArray(data.events) ? data.events : null;
  } catch {
    return null;
  }
}
