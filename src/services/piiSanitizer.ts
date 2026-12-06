export type PiiCategory = 'rrn' | 'phone' | 'email' | 'person_name';

export interface PiiFinding {
  category: PiiCategory;
  label: string;
  matchedText: string;
  replacement: string;
  index: number;
}

export interface PiiScanResult {
  hasPii: boolean;
  findings: PiiFinding[];
  sanitizedText: string;
}

const RRN_REGEX = /\b\d{6}[-\s]?[1-4]\d{6}\b/g;
const MOBILE_PHONE_REGEX = /\b01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}\b/g;
const LANDLINE_PHONE_REGEX = /\b0(?:2|[3-6]\d)[-\s.]?\d{3,4}[-\s.]?\d{4}\b/g;
const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

// Korean 2~4 syllable personal name followed by school role words (allowing Korean particles after role)
const ROLE_NAME_REGEX =
  /(?<![가-힣])([가-힣]{2,4})\s*(학생|교사|선생님|학부모|담임|교장|교감|주무관|강사)(?=$|[\s.,?!;:'"()[\]/]|(?:이|가|은|는|을|를|의|와|과|도|만|께|께서|에게|한테|님|부터|까지))/g;

// Common non-person words that may precede role words (avoid false positives)
const NON_PERSON_PREFIXES = new Set([
  '신규',
  '저경력',
  '전입',
  '기간제',
  '담당',
  '해당',
  '대상',
  '전체',
  '모든',
  '일반',
  '특수',
  '결시',
  '병결',
  '인정',
  '미인정',
  '방과후',
  '외부',
  '내부',
  '소속',
  '복무',
  '출장',
  '초등',
  '중등',
  '고등',
  '학년',
  '학급',
  '본교',
  '우리',
  '타교',
  '전출',
  '전입생',
  '선배',
  '후배',
  '동료',
  '임시',
  '보조',
  '전담',
  '교과',
  '수석',
  '보건',
  '영양',
  '사서',
  '상담',
  '교무',
  '연구',
  '행정',
]);

function letterLabel(seq: number): string {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  if (seq < letters.length) {
    return letters[seq];
  }
  return `${seq + 1}`;
}

export function scanAndSanitizePii(input: string): PiiScanResult {
  if (!input) {
    return { hasPii: false, findings: [], sanitizedText: '' };
  }

  const findings: PiiFinding[] = [];
  let sanitized = input;

  // 1) Resident Registration Number
  sanitized = sanitized.replace(RRN_REGEX, (match, offset: number) => {
    const replacement = '[주민번호 비식별]';
    findings.push({
      category: 'rrn',
      label: '주민등록번호',
      matchedText: match,
      replacement,
      index: offset,
    });
    return replacement;
  });

  // 2) Mobile phone numbers
  sanitized = sanitized.replace(MOBILE_PHONE_REGEX, (match, offset: number) => {
    const replacement = '[연락처 비식별]';
    findings.push({
      category: 'phone',
      label: '휴대전화번호',
      matchedText: match,
      replacement,
      index: offset,
    });
    return replacement;
  });

  // 3) Landline phone numbers
  sanitized = sanitized.replace(LANDLINE_PHONE_REGEX, (match, offset: number) => {
    const replacement = '[전화번호 비식별]';
    findings.push({
      category: 'phone',
      label: '전화번호',
      matchedText: match,
      replacement,
      index: offset,
    });
    return replacement;
  });

  // 4) Email addresses
  sanitized = sanitized.replace(EMAIL_REGEX, (match, offset: number) => {
    const replacement = '[이메일 비식별]';
    findings.push({
      category: 'email',
      label: '이메일 주소',
      matchedText: match,
      replacement,
      index: offset,
    });
    return replacement;
  });

  // 5) Real names paired with school roles (e.g., "김철수 학생" -> "학생 A")
  const roleCounters = new Map<string, number>();
  const personAliasMap = new Map<string, string>();

  sanitized = sanitized.replace(
    ROLE_NAME_REGEX,
    (fullMatch: string, namePart: string, rolePart: string, offset: number) => {
      if (NON_PERSON_PREFIXES.has(namePart)) {
        return fullMatch;
      }
      // Also ignore common Korean grammatical particles / adjectives ending in 은/는/이/가/의/한/할/된
      if (/[은는이가의한할된적]$/.test(namePart) && namePart.length >= 3) {
        return fullMatch;
      }

      const key = `${rolePart}:${namePart}`;
      let alias = personAliasMap.get(key);
      if (!alias) {
        const count = roleCounters.get(rolePart) ?? 0;
        roleCounters.set(rolePart, count + 1);
        alias = `${rolePart} ${letterLabel(count)}`;
        personAliasMap.set(key, alias);
      }

      findings.push({
        category: 'person_name',
        label: '실명 의심',
        matchedText: fullMatch,
        replacement: alias,
        index: offset,
      });
      return alias;
    }
  );

  return {
    hasPii: findings.length > 0,
    findings,
    sanitizedText: sanitized,
  };
}
