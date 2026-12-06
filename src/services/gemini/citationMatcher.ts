import type {
  FileCitationItem,
  RegulationDocument,
  SchoolRuleRef,
} from '../../types/rulesQa';

function normalizeDocTitle(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\.(pdf|hwpx|txt|md)$/i, '')
    .replace(/[\s_\-·]+/g, '');
}

function buildBigrams(text: string): Set<string> {
  const cleaned = text.replace(/\s+/g, '').toLowerCase();
  const grams = new Set<string>();
  if (cleaned.length < 2) {
    if (cleaned) grams.add(cleaned);
    return grams;
  }
  for (let i = 0; i < cleaned.length - 1; i += 1) {
    grams.add(cleaned.slice(i, i + 2));
  }
  return grams;
}

function computeTextOverlapScore(a: string, b: string): number {
  if (!a.trim() || !b.trim()) return 0;
  const gramsA = buildBigrams(a);
  const gramsB = buildBigrams(b);
  if (gramsA.size === 0 || gramsB.size === 0) return 0;

  let overlap = 0;
  for (const g of gramsA) {
    if (gramsB.has(g)) overlap += 1;
  }
  return overlap / Math.min(gramsA.size, gramsB.size);
}

/**
 * Matches a structured SchoolRuleRef to the most relevant FileCitationItem
 * using filename similarity, page number match, and quote/source text overlap,
 * replacing fragile array-index matching.
 */
export function matchFileCitationForRuleRef(
  ruleRef: SchoolRuleRef,
  fileCitations: FileCitationItem[]
): FileCitationItem | undefined {
  if (fileCitations.length === 0) return undefined;

  const targetName = normalizeDocTitle(ruleRef.docName);
  let bestCitation: FileCitationItem | undefined;
  let bestScore = -1;

  for (const citation of fileCitations) {
    let score = 0;
    const citeName = normalizeDocTitle(citation.fileName);

    if (targetName && citeName) {
      if (targetName === citeName) {
        score += 50;
      } else if (targetName.includes(citeName) || citeName.includes(targetName)) {
        score += 34;
      } else {
        score += Math.round(computeTextOverlapScore(targetName, citeName) * 20);
      }
    }

    if (ruleRef.pageNumber && citation.pageNumber && ruleRef.pageNumber === citation.pageNumber) {
      score += 25;
    }

    if (citation.source) {
      const quoteOverlap = computeTextOverlapScore(ruleRef.exactQuote, citation.source);
      score += Math.round(quoteOverlap * 40);

      if (ruleRef.articleRef) {
        const mainArticleMatch = ruleRef.articleRef.match(/제\s*\d+\s*조/);
        if (mainArticleMatch && citation.source.includes(mainArticleMatch[0].replace(/\s+/g, ''))) {
          score += 15;
        }
      }
    }

    if (citation.mediaId) {
      score += 2;
    }

    if (score > bestScore) {
      bestScore = score;
      bestCitation = citation;
    }
  }

  // Only return a match if there is meaningful evidence (score >= 12)
  return bestScore >= 12 ? bestCitation : undefined;
}

/**
 * Finds the best matching RegulationDocument in the local vault for a cited document name.
 */
export function findMatchingLocalDocument(
  docName: string,
  documents: RegulationDocument[]
): RegulationDocument | undefined {
  const target = normalizeDocTitle(docName);
  if (!target) return undefined;

  let bestDoc: RegulationDocument | undefined;
  let bestScore = 0;

  for (const doc of documents) {
    const dispNorm = normalizeDocTitle(doc.displayName);
    const origNorm = normalizeDocTitle(doc.originalFileName);

    let score = 0;
    if (dispNorm === target || origNorm === target) {
      score = 100;
    } else if (
      (dispNorm && (target.includes(dispNorm) || dispNorm.includes(target))) ||
      (origNorm && (target.includes(origNorm) || origNorm.includes(target)))
    ) {
      score = 70;
    } else {
      score = Math.round(computeTextOverlapScore(target, dispNorm) * 50);
    }

    // Prefer documents that actually have local PDF or local text cached
    if (score >= 45 && (doc.hasLocalPdf || doc.hasLocalText)) {
      score += 10;
    }

    if (score > bestScore) {
      bestScore = score;
      bestDoc = doc;
    }
  }

  return bestScore >= 45 ? bestDoc : undefined;
}

export interface ArticleContextSnippet {
  found: boolean;
  before: string;
  match: string;
  after: string;
  lineNumber: number;
  matchStartIndex: number;
}

/**
 * Locates a cited quote or Korean article reference (제○조) inside cached HWPX/TXT full text
 * and returns surrounding context for highlighting in the side citation viewer.
 */
export function extractArticleContextSnippet(
  fullText: string,
  articleRef: string,
  exactQuote: string,
  contextWindowChars = 320
): ArticleContextSnippet {
  if (!fullText.trim()) {
    return { found: false, before: '', match: '', after: '', lineNumber: 1, matchStartIndex: -1 };
  }

  let matchIdx = -1;
  let matchLen = 0;

  // 1) Try matching a distinctive slice of exactQuote (first 28 chars, then 16 chars)
  const cleanQuote = exactQuote.trim().replace(/\s+/g, ' ');
  if (cleanQuote.length >= 10) {
    const probeLengths = [32, 20, 12];
    for (const len of probeLengths) {
      const probe = cleanQuote.slice(0, Math.min(len, cleanQuote.length));
      const idx = fullText.indexOf(probe);
      if (idx !== -1) {
        matchIdx = idx;
        matchLen = Math.min(cleanQuote.length, fullText.length - idx);
        break;
      }
    }
  }

  // 2) Fall back to article number pattern (e.g., "제14조 제2항" -> /제\s*14\s*조/)
  if (matchIdx === -1 && articleRef.trim()) {
    const articleNumMatch = articleRef.match(/제\s*(\d+)\s*조/);
    if (articleNumMatch) {
      const regex = new RegExp(`제\\s*${articleNumMatch[1]}\\s*조(?:\\([^)]+\\))?`);
      const found = regex.exec(fullText);
      if (found && found.index !== undefined) {
        matchIdx = found.index;
        // Highlight until end of line for readability
        const lineEnd = fullText.indexOf('\n', matchIdx);
        matchLen =
          lineEnd === -1
            ? Math.min(180, fullText.length - matchIdx)
            : Math.min(lineEnd - matchIdx, 220);
      }
    }
  }

  if (matchIdx === -1) {
    return {
      found: false,
      before: '',
      match: '',
      after: fullText.slice(0, Math.min(700, fullText.length)),
      lineNumber: 1,
      matchStartIndex: -1,
    };
  }

  const startContext = Math.max(0, matchIdx - contextWindowChars);
  const endContext = Math.min(fullText.length, matchIdx + matchLen + contextWindowChars);
  const lineNumber = fullText.slice(0, matchIdx).split('\n').length;

  return {
    found: true,
    before: (startContext > 0 ? '…' : '') + fullText.slice(startContext, matchIdx),
    match: fullText.slice(matchIdx, matchIdx + matchLen),
    after:
      fullText.slice(matchIdx + matchLen, endContext) +
      (endContext < fullText.length ? '…' : ''),
    lineNumber,
    matchStartIndex: matchIdx,
  };
}
