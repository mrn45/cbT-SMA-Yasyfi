import { collection, doc, getDocs, writeBatch } from 'firebase/firestore';
import { db } from './firebase';

export const BACKUP_COLLECTIONS = [
  'settings',
  'users',
  'guru',
  'siswa',
  'kelas',
  'mapel',
  'ujian',
  'soal',
  'bank_soal',
  'nilai',
  'progres',
  'capaian_pembelajaran',
  'log_aktivitas',
] as const;

export type BackupCollectionName = (typeof BACKUP_COLLECTIONS)[number];

export interface BackupDocumentEntry {
  id: string;
  data: Record<string, any>;
}

export interface BackupFilePayload {
  version: number;
  exportedAt: string;
  app: string;
  totalDocuments: number;
  collections: Record<string, BackupDocumentEntry[]>;
}

export interface RestoreSummary {
  totalRestored: number;
  totalDeleted: number;
  perCollection: Record<string, number>;
  warnings: string[];
}

const BATCH_LIMIT = 400;
const VALID_DOC_ID_REGEX = /^[a-zA-Z0-9_\-.\s]+$/;

export function parseBackupPayload(raw: unknown): Record<string, BackupDocumentEntry[]> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('File backup tidak valid: format JSON harus berupa objek.');
  }

  const obj = raw as Record<string, any>;
  const sourceMap: Record<string, any> =
    obj.collections && typeof obj.collections === 'object' && !Array.isArray(obj.collections)
      ? obj.collections
      : obj;

  const normalized: Record<string, BackupDocumentEntry[]> = {};
  let hasAnyValidCollection = false;

  for (const colName of BACKUP_COLLECTIONS) {
    if (!(colName in sourceMap)) continue;
    const rawList = sourceMap[colName];
    if (!Array.isArray(rawList)) {
      throw new Error(`Format koleksi "${colName}" tidak valid (harus berupa array).`);
    }
    hasAnyValidCollection = true;
    normalized[colName] = rawList.filter((item): item is BackupDocumentEntry => {
      if (!item || typeof item !== 'object') return false;
      const id = (item as any).id;
      const data = (item as any).data;
      return (
        typeof id === 'string' &&
        id.length > 0 &&
        id.length <= 128 &&
        VALID_DOC_ID_REGEX.test(id) &&
        Boolean(data) &&
        typeof data === 'object' &&
        !Array.isArray(data)
      );
    });
  }

  if (!hasAnyValidCollection) {
    throw new Error('File backup tidak memiliki koleksi aplikasi CBT yang dikenali.');
  }

  return normalized;
}

export function countBackupDocuments(collectionsMap: Record<string, BackupDocumentEntry[]>): number {
  return Object.values(collectionsMap).reduce((sum, list) => sum + (Array.isArray(list) ? list.length : 0), 0);
}

export async function createFullBackup(onProgress?: (msg: string) => void): Promise<BackupFilePayload> {
  const collections: Record<string, BackupDocumentEntry[]> = {};
  let totalDocuments = 0;

  for (const colName of BACKUP_COLLECTIONS) {
    onProgress?.(`Membaca koleksi ${colName}...`);
    const snap = await getDocs(collection(db, colName));
    const docs = snap.docs.map((d) => ({
      id: d.id,
      data: d.data() as Record<string, any>,
    }));
    collections[colName] = docs;
    totalDocuments += docs.length;
  }

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    app: 'CBT SMART APP',
    totalDocuments,
    collections,
  };
}

export async function restoreFullBackup(
  rawBackup: unknown,
  options?: { replaceExisting?: boolean; onProgress?: (msg: string) => void }
): Promise<RestoreSummary> {
  const replaceExisting = Boolean(options?.replaceExisting);
  const onProgress = options?.onProgress;

  const collectionsMap = parseBackupPayload(rawBackup);
  const perCollection: Record<string, number> = {};
  const warnings: string[] = [];
  let totalRestored = 0;
  let totalDeleted = 0;

  for (const colName of BACKUP_COLLECTIONS) {
    const entries = collectionsMap[colName];
    if (!entries) continue;

    if (replaceExisting && colName !== 'settings') {
      try {
        onProgress?.(`Membersihkan koleksi ${colName} sebelum restore...`);
        const existingSnap = await getDocs(collection(db, colName));
        const existingDocs = existingSnap.docs;
        for (let i = 0; i < existingDocs.length; i += BATCH_LIMIT) {
          const chunk = existingDocs.slice(i, i + BATCH_LIMIT);
          const delBatch = writeBatch(db);
          for (const d of chunk) {
            delBatch.delete(doc(db, colName, d.id));
          }
          await delBatch.commit();
          totalDeleted += chunk.length;
        }
      } catch (err: any) {
        warnings.push(`Gagal membersihkan ${colName}: ${err?.message || 'error'}`);
      }
    }

    if (entries.length === 0) {
      perCollection[colName] = 0;
      continue;
    }

    onProgress?.(`Memulihkan ${entries.length} dokumen ke ${colName}...`);
    let written = 0;
    for (let i = 0; i < entries.length; i += BATCH_LIMIT) {
      const chunk = entries.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const item of chunk) {
        batch.set(doc(db, colName, item.id), item.data, { merge: !replaceExisting });
      }
      await batch.commit();
      written += chunk.length;
    }

    perCollection[colName] = written;
    totalRestored += written;
  }

  return { totalRestored, totalDeleted, perCollection, warnings };
}
