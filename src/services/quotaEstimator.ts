export const FREE_TIER_STORE_LIMIT_BYTES = 1024 * 1024 * 1024; // 1 GB
export const WARNING_THRESHOLD_BYTES = 900 * 1024 * 1024; // 900 MB
export const SINGLE_FILE_MAX_BYTES = 100 * 1024 * 1024; // 100 MB
export const EMBEDDING_EXPANSION_FACTOR = 3; // Raw file + embeddings (~3x)

export interface QuotaStatus {
  rawTotalBytes: number;
  estimatedStoreBytes: number;
  limitBytes: number;
  warningThresholdBytes: number;
  usagePercent: number;
  level: 'ok' | 'warning' | 'exceeded';
  remainingEstimatedBytes: number;
}

export interface UploadQuotaCheck {
  allowed: boolean;
  warning: boolean;
  reason?: string;
  projectedEstimatedBytes: number;
  projectedUsagePercent: number;
}

export function calculateQuotaStatus(fileSizesBytes: number[]): QuotaStatus {
  const rawTotalBytes = fileSizesBytes.reduce((sum, size) => sum + Math.max(0, size), 0);
  const estimatedStoreBytes = rawTotalBytes * EMBEDDING_EXPANSION_FACTOR;
  const usagePercent = Math.min(
    100,
    Number(((estimatedStoreBytes / FREE_TIER_STORE_LIMIT_BYTES) * 100).toFixed(1))
  );
  const remainingEstimatedBytes = Math.max(0, FREE_TIER_STORE_LIMIT_BYTES - estimatedStoreBytes);

  let level: QuotaStatus['level'] = 'ok';
  if (estimatedStoreBytes > FREE_TIER_STORE_LIMIT_BYTES) {
    level = 'exceeded';
  } else if (estimatedStoreBytes >= WARNING_THRESHOLD_BYTES) {
    level = 'warning';
  }

  return {
    rawTotalBytes,
    estimatedStoreBytes,
    limitBytes: FREE_TIER_STORE_LIMIT_BYTES,
    warningThresholdBytes: WARNING_THRESHOLD_BYTES,
    usagePercent,
    level,
    remainingEstimatedBytes,
  };
}

export function checkUploadQuota(
  currentRawTotalBytes: number,
  newFileSizeBytes: number
): UploadQuotaCheck {
  if (newFileSizeBytes > SINGLE_FILE_MAX_BYTES) {
    return {
      allowed: false,
      warning: true,
      reason: `단일 파일 크기(${formatBytes(newFileSizeBytes)})가 File Search 무료 한도(100 MB)를 초과합니다.`,
      projectedEstimatedBytes:
        (currentRawTotalBytes + newFileSizeBytes) * EMBEDDING_EXPANSION_FACTOR,
      projectedUsagePercent: 100,
    };
  }

  const projectedEstimatedBytes =
    (currentRawTotalBytes + newFileSizeBytes) * EMBEDDING_EXPANSION_FACTOR;
  const projectedUsagePercent = Number(
    ((projectedEstimatedBytes / FREE_TIER_STORE_LIMIT_BYTES) * 100).toFixed(1)
  );

  if (projectedEstimatedBytes > FREE_TIER_STORE_LIMIT_BYTES) {
    return {
      allowed: false,
      warning: true,
      reason: `업로드 시 추정 저장소 사용량(${formatBytes(projectedEstimatedBytes)})이 무료 한도(1 GB)를 초과합니다. 불필요한 규정집을 먼저 삭제해 주세요.`,
      projectedEstimatedBytes,
      projectedUsagePercent,
    };
  }

  if (projectedEstimatedBytes > WARNING_THRESHOLD_BYTES) {
    return {
      allowed: true,
      warning: true,
      reason: `업로드 시 추정 저장소 사용량이 ${formatBytes(projectedEstimatedBytes)}로 안전 임계치(900 MB)를 초과합니다.`,
      projectedEstimatedBytes,
      projectedUsagePercent,
    };
  }

  return {
    allowed: true,
    warning: false,
    projectedEstimatedBytes,
    projectedUsagePercent,
  };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, idx);
  return `${value >= 100 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}
