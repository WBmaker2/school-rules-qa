import type { AppSettings, ConnectionMode, UserRole } from '../../types/rulesQa';

export interface ActiveProxyConfig {
  mode: ConnectionMode;
  proxyUrl: string;
  accessCode: string;
  role: UserRole;
}

export interface SchoolProxySessionInfo {
  ok: boolean;
  schoolName?: string;
  role?: UserRole;
  defaultStoreName?: string | null;
  lawApiEnabled?: boolean;
  message: string;
}

let activeProxyConfig: ActiveProxyConfig = {
  mode: 'byok',
  proxyUrl: '',
  accessCode: '',
  role: 'admin',
};

export function normalizeProxyBaseUrl(rawUrl: string): string {
  return rawUrl.trim().replace(/\/+$/, '');
}

export function setActiveProxyConfigFromSettings(settings: Pick<
  AppSettings,
  'connectionMode' | 'schoolProxyUrl' | 'schoolAccessCode' | 'userRole'
>): void {
  activeProxyConfig = {
    mode: settings.connectionMode,
    proxyUrl: normalizeProxyBaseUrl(settings.schoolProxyUrl),
    accessCode: settings.schoolAccessCode.trim(),
    role: settings.userRole,
  };
}

export function getActiveProxyConfig(): ActiveProxyConfig {
  return activeProxyConfig;
}

export function isSchoolProxyActive(
  settings?: Pick<AppSettings, 'connectionMode' | 'schoolProxyUrl' | 'schoolAccessCode'>
): boolean {
  if (settings) {
    return (
      settings.connectionMode === 'school_proxy' &&
      Boolean(settings.schoolProxyUrl.trim()) &&
      Boolean(settings.schoolAccessCode.trim())
    );
  }
  return (
    activeProxyConfig.mode === 'school_proxy' &&
    Boolean(activeProxyConfig.proxyUrl) &&
    Boolean(activeProxyConfig.accessCode)
  );
}

export function hasActiveAiCredential(
  settings: Pick<AppSettings, 'apiKey' | 'connectionMode' | 'schoolProxyUrl' | 'schoolAccessCode'>
): boolean {
  return Boolean(settings.apiKey.trim()) || isSchoolProxyActive(settings);
}

export function canManageVaultDocuments(
  settings: Pick<AppSettings, 'connectionMode' | 'userRole'>
): boolean {
  if (settings.connectionMode === 'byok') return true;
  return settings.userRole === 'admin';
}

export async function verifySchoolProxyConnection(
  proxyUrl: string,
  accessCode: string
): Promise<SchoolProxySessionInfo> {
  const base = normalizeProxyBaseUrl(proxyUrl);
  const code = accessCode.trim();
  if (!base || !/^https?:\/\//i.test(base)) {
    return { ok: false, message: '올바른 학교 프록시 URL(https://...)을 입력해 주세요.' };
  }
  if (!code) {
    return { ok: false, message: '학교 초대 코드(또는 관리자 코드)를 입력해 주세요.' };
  }

  try {
    const res = await fetch(`${base}/api/session/verify`, {
      method: 'GET',
      headers: {
        'X-School-Code': code,
      },
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      schoolName?: string;
      role?: UserRole;
      defaultStoreName?: string | null;
      lawApiEnabled?: boolean;
      error?: string;
    };

    if (!res.ok || !data.ok) {
      return {
        ok: false,
        message: data.error || `학교 프록시 인증 실패 (HTTP ${res.status})`,
      };
    }

    const roleLabel = data.role === 'admin' ? '관리자(서고 편집 가능)' : '일반 교사(읽기·질의 전용)';
    return {
      ok: true,
      schoolName: data.schoolName,
      role: data.role ?? 'teacher',
      defaultStoreName: data.defaultStoreName ?? null,
      lawApiEnabled: Boolean(data.lawApiEnabled),
      message: `연결 성공 · ${data.schoolName || '학교 공동 서버'} (${roleLabel})${data.lawApiEnabled ? ' · 국가법령 API 활성' : ''}`,
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? `프록시 서버 연결 오류: ${error.message}`
          : '학교 프록시 서버에 연결할 수 없습니다.',
    };
  }
}
