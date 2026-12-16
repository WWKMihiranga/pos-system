import { defineConfig } from '@playwright/test';

/**
 * Concurrency / data-integrity tests (docs/security/DATA-INTEGRITY.md §3).
 * They WRITE data, so they run only against a throwaway database whose name contains
 * "integrity_tmp" — never the working database. See the doc for the setup commands.
 */
export default defineConfig({
  testDir: './tests/integrity',
  outputDir: './tests/visual/.results',
  timeout: 120_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
});
