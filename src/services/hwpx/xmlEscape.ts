/**
 * XML 1.0 entity escaping and paragraph line-splitting helpers for OWPML (.hwpx)
 */

// Strip illegal XML 1.0 control characters (keep tab 0x09, LF 0x0A, CR 0x0D)
// eslint-disable-next-line no-control-regex
const ILLEGAL_XML_CHARS = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;

export function escapeXml(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .replace(ILLEGAL_XML_CHARS, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function splitParagraphLines(value: string | null | undefined): string[] {
  if (!value) return [''];
  const normalized = value.replace(ILLEGAL_XML_CHARS, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  return lines.length > 0 ? lines : [''];
}

export function sanitizeFilename(name: string): string {
  return name
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 64) || '업무근거서';
}
