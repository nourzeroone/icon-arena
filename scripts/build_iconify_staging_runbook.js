#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const IMPORT_MANIFEST_PATH = path.join(ROOT, 'data', 'iconify-staging-import-manifest.json');
const OUTPUT_VALIDATION_SQL_PATH = path.join(ROOT, 'db', 'iconify', 'iconify-staging-validation.sql');
const OUTPUT_RUNBOOK_PATH = path.join(ROOT, 'data', 'iconify-staging-runbook.json');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
}

function stableJson(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function sqlString(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function buildValidationSql(manifest) {
  const packageKeys = manifest.chunkOrder.map((chunkId) => `iconify-${chunkId}`);
  const packageList = packageKeys.map(sqlString).join(', ');

  return `-- Iconify staging validation
-- Run only against a dedicated staging D1 database after the bundle import.

PRAGMA foreign_keys = ON;

-- Staging packages created by the bundle
SELECT key, status, branch
FROM packages
WHERE key IN (${packageList})
ORDER BY key;

-- Icon counts per staging package
SELECT package_key, COUNT(*) AS icon_count
FROM icons
WHERE package_key IN (${packageList})
GROUP BY package_key
ORDER BY package_key;

-- Format counts per staging package
SELECT i.package_key, COUNT(*) AS format_count
FROM icon_formats f
JOIN icons i ON i.id = f.icon_id
WHERE i.package_key IN (${packageList})
GROUP BY i.package_key
ORDER BY i.package_key;

-- Tag counts per staging package
SELECT i.package_key, COUNT(*) AS tag_count
FROM icon_tags t
JOIN icons i ON i.id = t.icon_id
WHERE i.package_key IN (${packageList})
GROUP BY i.package_key
ORDER BY i.package_key;

-- Alias counts per staging package
SELECT i.package_key, COUNT(*) AS alias_count
FROM icon_aliases a
JOIN icons i ON i.id = a.icon_id
WHERE i.package_key IN (${packageList})
GROUP BY i.package_key
ORDER BY i.package_key;

-- Overall staging totals
SELECT
  (SELECT COUNT(*) FROM packages WHERE key IN (${packageList})) AS package_count,
  (SELECT COUNT(*) FROM icons WHERE package_key IN (${packageList})) AS icon_count,
  (
    SELECT COUNT(*)
    FROM icon_formats f
    JOIN icons i ON i.id = f.icon_id
    WHERE i.package_key IN (${packageList})
  ) AS format_count,
  (
    SELECT COUNT(*)
    FROM icon_tags t
    JOIN icons i ON i.id = t.icon_id
    WHERE i.package_key IN (${packageList})
  ) AS tag_count,
  (
    SELECT COUNT(*)
    FROM icon_aliases a
    JOIN icons i ON i.id = a.icon_id
    WHERE i.package_key IN (${packageList})
  ) AS alias_count;
`;
}

function buildRunbook(manifest) {
  const stagingDbPlaceholder = '<STAGING_D1_DB_NAME>';
  const wranglerPrefix = "C:\\Program Files\\nodejs\\npx.cmd wrangler d1 execute";

  return {
    generatedAt: new Date().toISOString(),
    targetDatabase: 'staging-only',
    databaseNamePlaceholder: stagingDbPlaceholder,
    warning: manifest.warning,
    files: {
      preflightSql: manifest.preflightSql,
      licenseSeedSql: manifest.licenseSeedSql,
      cleanupSql: manifest.cleanupSql,
      bundleSql: manifest.bundleSql,
      validationSql: OUTPUT_VALIDATION_SQL_PATH,
    },
    commands: [
      {
        step: 1,
        label: 'Preflight',
        command: `${wranglerPrefix} ${stagingDbPlaceholder} --remote --file=db/iconify/iconify-staging-preflight.sql`,
      },
      {
        step: 2,
        label: 'Seed licenses',
        command: `${wranglerPrefix} ${stagingDbPlaceholder} --remote --file=db/iconify/iconify-staging-license-seed.sql`,
      },
      {
        step: 3,
        label: 'Optional cleanup',
        command: `${wranglerPrefix} ${stagingDbPlaceholder} --remote --file=db/iconify/iconify-staging-cleanup.sql`,
      },
      {
        step: 4,
        label: 'Bundle import',
        command: `${wranglerPrefix} ${stagingDbPlaceholder} --remote --file=db/iconify/iconify-staging-bundle.sql`,
      },
      {
        step: 5,
        label: 'Post-import validation',
        command: `${wranglerPrefix} ${stagingDbPlaceholder} --remote --file=db/iconify/iconify-staging-validation.sql`,
      },
    ],
    expectedTotals: manifest.totals,
    chunkOrder: manifest.chunkOrder,
  };
}

async function main() {
  const manifest = readJson(IMPORT_MANIFEST_PATH);
  const validationSql = buildValidationSql(manifest);
  const runbook = buildRunbook(manifest);

  fs.writeFileSync(OUTPUT_VALIDATION_SQL_PATH, validationSql, 'utf8');
  fs.writeFileSync(OUTPUT_RUNBOOK_PATH, stableJson(runbook), 'utf8');

  console.log(`Validation SQL written to: ${OUTPUT_VALIDATION_SQL_PATH}`);
  console.log(`Runbook written to: ${OUTPUT_RUNBOOK_PATH}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
