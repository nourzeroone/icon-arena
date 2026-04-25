#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const METADATA_DIR = path.join(ROOT, 'data', 'iconify-metadata-chunks');
const SQL_DIR = path.join(ROOT, 'db', 'iconify');
const OUTPUT_MANIFEST_PATH = path.join(ROOT, 'data', 'iconify-staging-gate.json');
const OUTPUT_SQL_BUNDLE_PATH = path.join(SQL_DIR, 'iconify-staging-bundle.sql');

const CHUNK_IDS = [
  'iconify-001',
  'iconify-002',
  'iconify-003',
  'iconify-004',
  'iconify-005',
  'iconify-006',
];

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
}

function stableJson(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function extractInsertStats(sqlSource) {
  const iconMatches = sqlSource.match(/INSERT INTO icons \(/g) || [];
  const formatMatches = sqlSource.match(/INSERT INTO icon_formats \(/g) || [];
  const tagMatches = sqlSource.match(/INSERT INTO icon_tags \(/g) || [];
  const aliasMatches = sqlSource.match(/INSERT INTO icon_aliases \(/g) || [];
  return {
    iconInsertStatements: iconMatches.length,
    formatInsertStatements: formatMatches.length,
    tagInsertStatements: tagMatches.length,
    aliasInsertStatements: aliasMatches.length,
  };
}

async function main() {
  const chunks = [];
  const bundleParts = [
    '-- Iconify staging import bundle',
    '-- Review-only bundle. Do not execute without explicit approval.',
    '',
    'PRAGMA foreign_keys = ON;',
    '',
  ];

  for (const chunkId of CHUNK_IDS) {
    const metadataPath = path.join(METADATA_DIR, `${chunkId}.json`);
    const sqlPath = path.join(SQL_DIR, `${chunkId}-metadata.sql`);

    if (!fs.existsSync(metadataPath)) {
      throw new Error(`Missing metadata chunk: ${metadataPath}`);
    }

    if (!fs.existsSync(sqlPath)) {
      throw new Error(`Missing SQL chunk: ${sqlPath}`);
    }

    const metadata = readJson(metadataPath);
    const sqlSource = fs.readFileSync(sqlPath, 'utf8');
    const stats = extractInsertStats(sqlSource);

    chunks.push({
      chunkId,
      metadataPath,
      sqlPath,
      collectionCount: metadata.collectionCount,
      extractedIconCount: metadata.extractedIconCount,
      insertStats: stats,
    });

    bundleParts.push(`-- ===== ${chunkId} =====`);
    bundleParts.push(sqlSource.trimEnd());
    bundleParts.push('');
  }

  const manifest = {
    generatedAt: new Date().toISOString(),
    chunkCount: chunks.length,
    totalCollections: chunks.reduce((sum, chunk) => sum + chunk.collectionCount, 0),
    totalIcons: chunks.reduce((sum, chunk) => sum + chunk.extractedIconCount, 0),
    executionOrder: CHUNK_IDS,
    chunks,
  };

  fs.writeFileSync(OUTPUT_MANIFEST_PATH, stableJson(manifest), 'utf8');
  fs.writeFileSync(OUTPUT_SQL_BUNDLE_PATH, `${bundleParts.join('\n')}\n`, 'utf8');

  console.log(`Staging gate chunks: ${manifest.chunkCount}`);
  console.log(`Staging gate collections: ${manifest.totalCollections}`);
  console.log(`Staging gate icons: ${manifest.totalIcons}`);
  console.log(`Manifest written to: ${OUTPUT_MANIFEST_PATH}`);
  console.log(`SQL bundle written to: ${OUTPUT_SQL_BUNDLE_PATH}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
