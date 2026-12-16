import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

let isReconciledArchiveState: (tableNames: string[], records: Array<{ migration_name: string; finished_at: Date | null; rolled_back_at: Date | null }>) => boolean;

test.beforeAll(async () => {
  ({ isReconciledArchiveState } = await import(
    pathToFileURL(join(__dirname, '..', 'integration', 'verify-target.mjs')).href
  ));
});

const archiveTables = [
  '_RemovedModule_JobOpportunityArchive',
  '_RemovedModule_JobRecommendationArchive',
  '_RemovedModule_JobApplicationArchive',
  '_RemovedModule_NotificationArchive',
];

const legacySourceTables = [
  'JobOpportunity',
  'JobRecommendation',
  'JobApplication',
  'Notification',
];

const applied = (migration_name: string) => ({
  migration_name,
  finished_at: new Date('2026-12-12T05:09:00.000Z'),
  rolled_back_at: null,
});

const reconciledMigrations = [
  applied('20261205120000_remove_unlisted_job_and_notification_modules'),
];

test('accepts all four archive tables when legacy source tables are absent and archive migration is applied', () => {
  expect(isReconciledArchiveState(
    archiveTables,
    reconciledMigrations,
  )).toBe(true);
});

test('allows a clean pre-archive state when the archive migration is not applied', () => {
  expect(isReconciledArchiveState([], [])).toBe(true);
});

test('blocks archive tables without the archive-creating migration', () => {
  expect(isReconciledArchiveState(archiveTables, [])).toBe(false);
});

test('blocks a partial archive set even when migration provenance exists', () => {
  expect(isReconciledArchiveState(
    archiveTables.slice(0, -1),
    reconciledMigrations,
  )).toBe(false);
});

test('blocks an unexpected archive table even when the four known tables are present', () => {
  expect(isReconciledArchiveState(
    [...archiveTables, '_RemovedModule_UnexpectedArchive'],
    reconciledMigrations,
  )).toBe(false);
});

test('blocks when any legacy source table still exists alongside archive tables', () => {
  for (const sourceTable of legacySourceTables) {
    expect(isReconciledArchiveState(
      [...archiveTables, sourceTable],
      reconciledMigrations,
    )).toBe(false);
  }
});

test('blocks missing archive tables when the archive-creating migration is applied', () => {
  expect(isReconciledArchiveState(
    legacySourceTables,
    reconciledMigrations,
  )).toBe(false);
});

test('blocks rolled-back or unfinished archive migrations', () => {
  expect(isReconciledArchiveState(
    archiveTables,
    [
      { ...applied('20261205120000_remove_unlisted_job_and_notification_modules'), rolled_back_at: new Date() },
    ],
  )).toBe(false);

  expect(isReconciledArchiveState(
    archiveTables,
    [
      { migration_name: '20261205120000_remove_unlisted_job_and_notification_modules', finished_at: null, rolled_back_at: null },
    ],
  )).toBe(false);
});
