import type {
  FileCitationItem,
  NoticeFetchStatus,
  UrlCitationItem,
  UrlContextCheckResult,
} from '../../types/rulesQa';

export interface ParsedInteractionCitations {
  fileCitations: FileCitationItem[];
  urlCitations: UrlCitationItem[];
  urlContextResults: UrlContextCheckResult[];
  failedUrls: UrlContextCheckResult[];
}

interface RawAnnotation {
  type?: string;
  file_name?: string;
  source?: string;
  document_uri?: string;
  media_id?: string;
  page_number?: number;
  start_index?: number;
  end_index?: number;
  custom_metadata?: Record<string, unknown>;
  title?: string;
  url?: string;
}

interface RawContentBlock {
  type?: string;
  text?: string;
  annotations?: RawAnnotation[];
}

interface RawUrlContextResult {
  url?: string;
  status?: string;
}

interface RawInteractionStep {
  type?: string;
  content?: RawContentBlock[];
  result?: RawUrlContextResult[];
  is_error?: boolean;
}

interface RawInteraction {
  output_text?: string | null;
  steps?: RawInteractionStep[];
}

function normalizeUrlStatus(status?: string, stepIsError?: boolean): NoticeFetchStatus {
  if (!status) {
    return stepIsError ? 'error' : 'idle';
  }
  const lower = status.toLowerCase();
  if (lower === 'success' || lower === 'url_retrieval_status_success') {
    return 'success';
  }
  if (lower === 'unsafe' || lower === 'url_retrieval_status_unsafe') {
    return 'unsafe';
  }
  if (lower === 'paywall' || lower === 'url_retrieval_status_paywall') {
    return 'paywall';
  }
  return 'error';
}

export function extractInteractionOutputText(interaction: unknown): string {
  const raw = interaction as RawInteraction | null | undefined;
  if (!raw) return '';
  if (typeof raw.output_text === 'string' && raw.output_text.trim().length > 0) {
    return raw.output_text;
  }

  const steps = Array.isArray(raw.steps) ? raw.steps : [];
  const textParts: string[] = [];
  for (const step of steps) {
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block?.type === 'text' && typeof block.text === 'string') {
          textParts.push(block.text);
        }
      }
    }
  }
  return textParts.join('\n').trim();
}

export function parseInteractionCitations(interaction: unknown): ParsedInteractionCitations {
  const raw = interaction as RawInteraction | null | undefined;
  const steps = Array.isArray(raw?.steps) ? raw.steps : [];

  const fileCitations: FileCitationItem[] = [];
  const urlCitations: UrlCitationItem[] = [];
  const urlContextResults: UrlContextCheckResult[] = [];

  const seenFileKeys = new Set<string>();
  const seenUrlKeys = new Set<string>();
  const seenUrlCheckKeys = new Set<string>();

  for (const step of steps) {
    if (!step) continue;

    if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block?.type !== 'text' || !Array.isArray(block.annotations)) continue;

        for (const annotation of block.annotations) {
          if (!annotation?.type) continue;

          if (annotation.type === 'file_citation') {
            const fileName = annotation.file_name || '학교 규정집';
            const source = annotation.source || '';
            const dedupeKey = `${fileName}|${annotation.page_number ?? ''}|${annotation.media_id ?? ''}|${source.slice(0, 80)}`;
            if (!seenFileKeys.has(dedupeKey)) {
              seenFileKeys.add(dedupeKey);
              fileCitations.push({
                id: `fc-${fileCitations.length + 1}`,
                fileName,
                source,
                documentUri: annotation.document_uri,
                mediaId: annotation.media_id,
                pageNumber: annotation.page_number,
                startIndex: annotation.start_index,
                endIndex: annotation.end_index,
                customMetadata: annotation.custom_metadata,
              });
            }
          } else if (annotation.type === 'url_citation') {
            const url = annotation.url || '';
            const title = annotation.title || url || '교육청 공지';
            const dedupeKey = `${url}|${title}`;
            if (url && !seenUrlKeys.has(dedupeKey)) {
              seenUrlKeys.add(dedupeKey);
              urlCitations.push({
                id: `uc-${urlCitations.length + 1}`,
                title,
                url,
                startIndex: annotation.start_index,
                endIndex: annotation.end_index,
              });
            }
          }
        }
      }
    }

    if (step.type === 'url_context_result' && Array.isArray(step.result)) {
      for (const item of step.result) {
        if (!item?.url) continue;
        const normalizedStatus = normalizeUrlStatus(item.status, step.is_error);
        const isError = normalizedStatus !== 'success';
        const dedupeKey = `${item.url}|${normalizedStatus}`;
        if (!seenUrlCheckKeys.has(dedupeKey)) {
          seenUrlCheckKeys.add(dedupeKey);
          urlContextResults.push({
            url: item.url,
            status: normalizedStatus,
            isError,
          });
        }
      }
    }
  }

  const failedUrls = urlContextResults.filter((item) => item.isError);

  return {
    fileCitations,
    urlCitations,
    urlContextResults,
    failedUrls,
  };
}
