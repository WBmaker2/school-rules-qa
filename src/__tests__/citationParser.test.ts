import { describe, expect, it } from 'vitest';
import {
  extractInteractionOutputText,
  parseInteractionCitations,
} from '../services/gemini/citationParser';

describe('citationParser', () => {
  it('extracts file_citation (with media_id & page_number), url_citation, and url_context_result statuses', () => {
    const mockInteraction = {
      output_text: '{"verdict":"NOTICE_SUPERSEDES"}',
      steps: [
        {
          type: 'url_context_result',
          call_id: 'call-1',
          is_error: false,
          result: [
            { url: 'https://www.sen.go.kr/public-notice', status: 'success' },
            { url: 'https://intranet.sen.go.kr/private-doc', status: 'unsafe' },
            { url: 'https://portal.sen.go.kr/login-only', status: 'paywall' },
          ],
        },
        {
          type: 'model_output',
          content: [
            {
              type: 'text',
              text: '규정과 공지를 대조한 결과입니다.',
              annotations: [
                {
                  type: 'file_citation',
                  file_name: '2026_학업성적관리규정.pdf',
                  source: '제14조 제2항 인정점 산출표',
                  media_id: 'fileSearchStores/abc/media/chunk-99',
                  page_number: 12,
                  start_index: 0,
                  end_index: 10,
                },
                {
                  type: 'url_citation',
                  title: '서울특별시교육청 2026 평가 지침',
                  url: 'https://www.sen.go.kr/public-notice',
                  start_index: 11,
                  end_index: 25,
                },
              ],
            },
          ],
        },
      ],
    };

    expect(extractInteractionOutputText(mockInteraction)).toBe('{"verdict":"NOTICE_SUPERSEDES"}');

    const parsed = parseInteractionCitations(mockInteraction);
    expect(parsed.fileCitations).toHaveLength(1);
    expect(parsed.fileCitations[0]).toMatchObject({
      fileName: '2026_학업성적관리규정.pdf',
      mediaId: 'fileSearchStores/abc/media/chunk-99',
      pageNumber: 12,
    });

    expect(parsed.urlCitations).toHaveLength(1);
    expect(parsed.urlCitations[0]).toMatchObject({
      title: '서울특별시교육청 2026 평가 지침',
      url: 'https://www.sen.go.kr/public-notice',
    });

    expect(parsed.urlContextResults).toHaveLength(3);
    expect(parsed.failedUrls).toHaveLength(2);
    expect(parsed.failedUrls.map((u) => u.status)).toEqual(['unsafe', 'paywall']);
  });
});
