import { describe, expect, it } from 'vitest';
import {
  calculateQuotaStatus,
  checkUploadQuota,
  EMBEDDING_EXPANSION_FACTOR,
  FREE_TIER_STORE_LIMIT_BYTES,
} from '../services/quotaEstimator';

const MB = 1024 * 1024;

describe('quotaEstimator', () => {
  it('computes 3x estimated store usage and flags 900 MB warning threshold', () => {
    const okStatus = calculateQuotaStatus([50 * MB, 50 * MB]); // 100 MB raw -> 300 MB est
    expect(okStatus.rawTotalBytes).toBe(100 * MB);
    expect(okStatus.estimatedStoreBytes).toBe(100 * MB * EMBEDDING_EXPANSION_FACTOR);
    expect(okStatus.level).toBe('ok');

    const warnStatus = calculateQuotaStatus([310 * MB]); // 310 MB raw -> 930 MB est (> 900 MB)
    expect(warnStatus.level).toBe('warning');
    expect(warnStatus.estimatedStoreBytes).toBe(930 * MB);

    const exceededStatus = calculateQuotaStatus([350 * MB]); // 350 MB raw -> 1050 MB est (> 1 GB)
    expect(exceededStatus.level).toBe('exceeded');
    expect(exceededStatus.estimatedStoreBytes).toBeGreaterThan(FREE_TIER_STORE_LIMIT_BYTES);
  });

  it('blocks single files > 100 MB and projected totals > 1 GB, while warning > 900 MB', () => {
    const tooLargeSingle = checkUploadQuota(0, 105 * MB);
    expect(tooLargeSingle.allowed).toBe(false);
    expect(tooLargeSingle.reason).toContain('100 MB');

    const warningUpload = checkUploadQuota(280 * MB, 30 * MB); // 310*3 = 930 MB
    expect(warningUpload.allowed).toBe(true);
    expect(warningUpload.warning).toBe(true);
    expect(warningUpload.reason).toContain('900 MB');

    const overflowUpload = checkUploadQuota(320 * MB, 30 * MB); // 350*3 = 1050 MB > 1024 MB
    expect(overflowUpload.allowed).toBe(false);
    expect(overflowUpload.reason).toContain('1 GB');
  });
});
