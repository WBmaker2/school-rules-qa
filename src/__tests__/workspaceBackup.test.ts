import { describe, expect, it } from 'vitest';
import {
  getRegionalPackById,
  REGIONAL_ONBOARDING_PACKS,
} from '../services/onboardingPack';
import {
  buildWorkspaceBackup,
  createNewSession,
  DEFAULT_SETTINGS,
  parseWorkspaceBackupJson,
  serializeWorkspaceBackup,
} from '../services/storageManager';

describe('regional onboarding packs & workspace backup security', () => {
  it('provides all 17 regional education office packs plus national pack (18 total)', () => {
    expect(REGIONAL_ONBOARDING_PACKS).toHaveLength(18);
    const ids = REGIONAL_ONBOARDING_PACKS.map((p) => p.regionId);
    expect(ids).toContain('gyeongbuk');
    expect(ids).toContain('seoul');
    expect(ids).toContain('gyeonggi');
    expect(ids).toContain('busan');
    expect(ids).toContain('daegu');
    expect(ids).toContain('jeju');
    expect(ids).toContain('national');

    for (const tpl of REGIONAL_ONBOARDING_PACKS) {
      expect(tpl.pack.notices.length).toBeGreaterThanOrEqual(2);
      expect(tpl.pack.presetQuestions.length).toBeGreaterThanOrEqual(4);
    }

    expect(getRegionalPackById('seoul').regionLabel).toContain('서울');
    expect(getRegionalPackById('unknown-region').regionId).toBe('gyeongbuk');
  });

  it('strictly strips apiKey and schoolAccessCode during workspace backup serialization and parsing', () => {
    const payload = buildWorkspaceBackup({
      settings: {
        ...DEFAULT_SETTINGS,
        schoolName: '안동샘플고',
        apiKey: 'AIzaSy-SUPER-SECRET-SHOULD-NEVER-EXPORT',
        schoolAccessCode: 'ADMIN-SECRET-CODE-999',
      },
      notices: [
        {
          id: 'n1',
          url: 'https://www.gbe.kr/test',
          label: '경북교육청 공지',
          status: 'idle',
          selected: true,
          addedAt: '2026-03-01T00:00:00.000Z',
        },
      ],
      documents: [],
      sessions: [createNewSession('학업성적 상담', '학업성적')],
      auditReports: [],
    });

    const { json, fileName } = serializeWorkspaceBackup(payload);
    expect(fileName).toContain('안동샘플고');
    expect(json).not.toContain('AIzaSy-SUPER-SECRET');
    expect(json).not.toContain('ADMIN-SECRET-CODE-999');
    expect(json).not.toContain('"apiKey"');
    expect(json).not.toContain('"schoolAccessCode"');

    // Even if a malicious/edited JSON injects apiKey or schoolAccessCode, parseWorkspaceBackupJson strips it
    const poisoned = JSON.stringify({
      ...JSON.parse(json),
      apiKey: 'LEAKED_ROOT',
      schoolAccessCode: 'LEAKED_CODE',
      settings: {
        ...JSON.parse(json).settings,
        apiKey: 'LEAKED_SETTINGS',
        schoolAccessCode: 'LEAKED_SETTINGS_CODE',
      },
    });
    const restored = parseWorkspaceBackupJson(poisoned);
    expect((restored as unknown as Record<string, unknown>).apiKey).toBeUndefined();
    expect((restored.settings as unknown as Record<string, unknown>).apiKey).toBeUndefined();
    expect((restored.settings as unknown as Record<string, unknown>).schoolAccessCode).toBeUndefined();
    expect(restored.sessions).toHaveLength(1);
    expect(restored.notices).toHaveLength(1);
  });
});
