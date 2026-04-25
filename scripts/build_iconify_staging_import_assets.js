#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const STAGING_GATE_PATH = path.join(ROOT, 'data', 'iconify-staging-gate.json');
const LICENSES_PATH = path.join(ROOT, 'data', 'licenses.json');
const OUTPUT_DIR = path.join(ROOT, 'db', 'iconify');
const PREFLIGHT_PATH = path.join(OUTPUT_DIR, 'iconify-staging-preflight.sql');
const LICENSE_SEED_PATH = path.join(OUTPUT_DIR, 'iconify-staging-license-seed.sql');
const CLEANUP_PATH = path.join(OUTPUT_DIR, 'iconify-staging-cleanup.sql');
const EXECUTION_MANIFEST_PATH = path.join(ROOT, 'data', 'iconify-staging-import-manifest.json');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
}

function stableJson(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function sqlString(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function buildPreflightSql(manifest) {
  const packageKeys = manifest.chunks.map((chunk) => `iconify-${chunk.chunkId}`);
  const packageList = packageKeys.map(sqlString).join(', ');

  return `-- Iconify staging import preflight
-- Run only against a dedicated staging D1 database.

PRAGMA foreign_keys = ON;

-- Existing package collisions
SELECT key, status, branch
FROM packages
WHERE key IN (${packageList})
ORDER BY key;

-- Existing icon rows for intended staging packages
SELECT package_key, COUNT(*) AS icon_count
FROM icons
WHERE package_key IN (${packageList})
GROUP BY package_key
ORDER BY package_key;

-- Existing format rows linked to intended staging packages
SELECT i.package_key, COUNT(*) AS format_count
FROM icon_formats f
JOIN icons i ON i.id = f.icon_id
WHERE i.package_key IN (${packageList})
GROUP BY i.package_key
ORDER BY i.package_key;

-- Existing tag rows linked to intended staging packages
SELECT i.package_key, COUNT(*) AS tag_count
FROM icon_tags t
JOIN icons i ON i.id = t.icon_id
WHERE i.package_key IN (${packageList})
GROUP BY i.package_key
ORDER BY i.package_key;

-- Existing alias rows linked to intended staging packages
SELECT i.package_key, COUNT(*) AS alias_count
FROM icon_aliases a
JOIN icons i ON i.id = a.icon_id
WHERE i.package_key IN (${packageList})
GROUP BY i.package_key
ORDER BY i.package_key;
`;
}

function buildCleanupSql(manifest) {
  const packageKeys = manifest.chunks.map((chunk) => `iconify-${chunk.chunkId}`);
  const packageList = packageKeys.map(sqlString).join(', ');

  return `-- Iconify staging cleanup
-- Run only against a dedicated staging D1 database.

PRAGMA foreign_keys = ON;

DELETE FROM packages
WHERE key IN (${packageList});
`;
}

function buildLicenseSeedSql(licensesPayload) {
  const licenses = Array.isArray(licensesPayload.licenses) ? licensesPayload.licenses : [];
  const values = licenses
    .map((license) => {
      return `  (${[
        sqlString(license.key),
        sqlString(license.name),
        sqlString(license.spdx),
        sqlString(license.url),
      ].join(', ')})`;
    })
    .join(',\n');

  return `-- Iconify staging license seed
-- Run only against a dedicated staging D1 database.

PRAGMA foreign_keys = ON;

INSERT OR REPLACE INTO licenses (
  key,
  name,
  spdx,
  url
)
VALUES
${values};
`;
}

function buildExecutionManifest(manifest) {
  return {
    generatedAt: new Date().toISOString(),
    targetDatabase: 'staging-only',
    warning: 'Do not execute against the production runtime D1 database. The live Worker does not currently exclude status=staging rows.',
    stagingGateManifest: STAGING_GATE_PATH,
    preflightSql: PREFLIGHT_PATH,
    licenseSeedSql: LICENSE_SEED_PATH,
    cleanupSql: CLEANUP_PATH,
    bundleSql: path.join(OUTPUT_DIR, 'iconify-staging-bundle.sql'),
    executionOrder: [
      'Run preflight SQL against staging D1',
      'Review collisions and existing row counts',
      'Seed baseline licenses into staging D1',
      'Run cleanup SQL against staging D1 if reimport is needed',
      'Execute iconify-staging-bundle.sql against staging D1',
      'Run validation queries before any Worker wiring',
    ],
    chunkOrder: manifest.executionOrder,
    totals: {
      chunkCount: manifest.chunkCount,
      totalCollections: manifest.totalCollections,
      totalIcons: manifest.totalIcons,
    },
  };
}

async function main() {
  const manifest = readJson(STAGING_GATE_PATH);
  const licensesPayload = readJson(LICENSES_PATH);

  fs.writeFileSync(PREFLIGHT_PATH, buildPreflightSql(manifest), 'utf8');
  fs.writeFileSync(LICENSE_SEED_PATH, buildLicenseSeedSql(licensesPayload), 'utf8');
  fs.writeFileSync(CLEANUP_PATH, buildCleanupSql(manifest), 'utf8');
  fs.writeFileSync(EXECUTION_MANIFEST_PATH, stableJson(buildExecutionManifest(manifest)), 'utf8');

  console.log(`Preflight SQL written to: ${PREFLIGHT_PATH}`);
  console.log(`License seed SQL written to: ${LICENSE_SEED_PATH}`);
  console.log(`Cleanup SQL written to: ${CLEANUP_PATH}`);
  console.log(`Execution manifest written to: ${EXECUTION_MANIFEST_PATH}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
