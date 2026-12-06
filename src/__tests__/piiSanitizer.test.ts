import { describe, expect, it } from 'vitest';
import { scanAndSanitizePii } from '../services/piiSanitizer';

describe('piiSanitizer', () => {
  it('detects and masks Korean mobile numbers, RRNs, and emails', () => {
    const input =
      '연락처 010-1234-5678, 주민번호 980101-1234567, 이메일 teacher@school.go.kr로 회신 바랍니다.';
    const result = scanAndSanitizePii(input);

    expect(result.hasPii).toBe(true);
    expect(result.findings.map((f) => f.category)).toEqual(
      expect.arrayContaining(['phone', 'rrn', 'email'])
    );
    expect(result.sanitizedText).not.toContain('010-1234-5678');
    expect(result.sanitizedText).not.toContain('980101-1234567');
    expect(result.sanitizedText).not.toContain('teacher@school.go.kr');
    expect(result.sanitizedText).toContain('[연락처 비식별]');
    expect(result.sanitizedText).toContain('[주민번호 비식별]');
    expect(result.sanitizedText).toContain('[이메일 비식별]');
  });

  it('detects real names paired with school roles and assigns consistent aliases', () => {
    const input = '김철수 학생이 지필평가에 결시했고, 김철수 학생의 보호자와 박영희 교사가 상담함.';
    const result = scanAndSanitizePii(input);

    expect(result.hasPii).toBe(true);
    expect(result.sanitizedText).toBe(
      '학생 A이 지필평가에 결시했고, 학생 A의 보호자와 교사 A가 상담함.'
    );
  });

  it('does not trigger false positives on generic school administrative role phrases', () => {
    const input =
      '지필평가 당일 병결 학생의 인정점 산출 기준과 신규 교사 및 담당 교사의 결재 절차를 알려주세요.';
    const result = scanAndSanitizePii(input);

    expect(result.hasPii).toBe(false);
    expect(result.findings).toHaveLength(0);
    expect(result.sanitizedText).toBe(input);
  });
});
