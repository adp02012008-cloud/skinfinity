export interface StorageUsageReport {
  totalBytes: number;
  limitBytes: number;
  usagePercent: number;
  level: 'OK' | 'INFO' | 'HIGH' | 'CRITICAL';
}

export function evaluateStorageThreshold(
  totalBytes: number,
  limitBytes: number,
  thresholds = { infoPct: 60, highPct: 80, criticalPct: 90 },
): StorageUsageReport {
  if (limitBytes <= 0) {
    throw new Error('limitBytes must be greater than zero');
  }
  const usagePercent = Math.round((totalBytes / limitBytes) * 10_000) / 100;
  let level: StorageUsageReport['level'] = 'OK';
  if (usagePercent >= thresholds.criticalPct) {
    level = 'CRITICAL';
  } else if (usagePercent >= thresholds.highPct) {
    level = 'HIGH';
  } else if (usagePercent >= thresholds.infoPct) {
    level = 'INFO';
  }
  return { totalBytes, limitBytes, usagePercent, level };
}

/**
 * Storage provider abstraction so GridFS can later be replaced with
 * external object storage (e.g. Amazon S3) without changing business schemas.
 */
export interface StorageProvider {
  readonly providerName: 'GRIDFS' | 'EXTERNAL_OBJECT_STORAGE';
  deleteFile(storageFileId: string): Promise<void>;
  fileExists(storageFileId: string): Promise<boolean>;
}
