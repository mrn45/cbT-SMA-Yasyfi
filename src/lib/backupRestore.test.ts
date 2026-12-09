import assert from 'node:assert/strict';
import test from 'node:test';
import { countBackupDocuments, parseBackupPayload } from './backupRestore';

test('parseBackupPayload accepts wrapped versioned backup format', () => {
  const payload = {
    version: 1,
    exportedAt: '2026-12-09T00:00:00.000Z',
    app: 'CBT SMART APP',
    totalDocuments: 2,
    collections: {
      settings: [{ id: 'global', data: { appName: 'CBT SMART APP', namaSekolah: 'SMA Yasyfi' } }],
      kelas: [{ id: 'K1', data: { nama: 'XII IPA 1' } }],
    },
  };

  const parsed = parseBackupPayload(payload);
  assert.equal(parsed.settings.length, 1);
  assert.equal(parsed.kelas.length, 1);
  assert.equal(countBackupDocuments(parsed), 2);
});

test('parseBackupPayload accepts flat collection map and filters invalid IDs', () => {
  const payload = {
    siswa: [
      { id: 'S1', data: { nama: 'Budi', username: 'budi' } },
      { id: 'bad/id', data: { nama: 'Invalid' } },
      { id: '', data: { nama: 'Empty' } },
    ],
  };

  const parsed = parseBackupPayload(payload);
  assert.equal(parsed.siswa.length, 1);
  assert.equal(parsed.siswa[0].id, 'S1');
});

test('parseBackupPayload rejects malformed JSON payloads', () => {
  assert.throws(() => parseBackupPayload(null));
  assert.throws(() => parseBackupPayload({ unknown_col: [] }));
  assert.throws(() => parseBackupPayload({ collections: { users: 'not-an-array' } }));
});
