#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const INPUT_DIR = path.join(ROOT, 'data', 'iconify-metadata-chunks');
const OUTPUT_DIR = path.join(ROOT, 'db', 'iconify');
const BATCH_SIZE = 100;

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
}

function sqlString(value) {
  if (value === null || value === undefined) return 'NULL';
  return `'${String(value).replace(/'/g, "''")}'`;
}

function sqlInteger(value) {
  return value ? '1' : '0';
}

function slugify(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function renderInsert(tableName, columns, rows) {
  if (rows.length === 0) return '';
  const values = rows.map((row) => `  (${row.join(', ')})`).join(',\n');
  return `INSERT INTO ${tableName} (\n  ${columns.join(',\n  ')}\n)\nVALUES\n${values};\n`;
}

function renderBatchedInserts(tableName, columns, rows, batchSize, label) {
  if (rows.length === 0) return '';
  const chunks = [];
  for (let i = 0; i < rows.length; i += batchSize) {
    const slice = rows.slice(i, i + batchSize);
    chunks.push(`-- ${label} batch ${Math.floor(i / batchSize) + 1}\n${renderInsert(tableName, columns, slice)}`);
  }
  return chunks.join('\n');
}

function buildChunkPackageRow(chunk) {
  const packageKey = `iconify-${chunk.chunkId}`;
  return {
    key: packageKey,
    name: `Iconify Metadata ${chunk.chunkId.toUpperCase()}`,
    providerKey: 'iconify',
    resolverKey: 'iconify-metadata-staging',
    sourceUrl: 'https://api.iconify.design/collections',
    licenseKey: 'apache-2.0',
    status: 'staging',
    branch: chunk.sourceRegistrySnapshotRef,
    notes: `Metadata-only staging package for ${chunk.chunkId}. Built from Iconify snapshot ${chunk.sourceRegistrySnapshotRef}.`,
  };
}

function buildIconRows(chunk, packageKey) {
  return chunk.icons.map((icon) => [
    sqlString(icon.id),
    sqlString(packageKey),
    sqlString(`${icon.prefix}:${icon.iconName}`),
    sqlString(icon.displayName),
    sqlString(slugify(icon.displayName)),
    sqlString(icon.suggestedArenaCategory || null),
    sqlString(icon.suggestedStyle || null),
    sqlString(icon.suggestedColorMode || null),
    sqlString('iconify-metadata-only'),
  ]);
}

function buildFormatRows(chunk) {
  const rows = [];
  for (const icon of chunk.icons) {
    rows.push([
      sqlString(icon.id),
      sqlString('svg'),
      '1',
      '0',
      '0',
      '0',
    ]);
  }
  return rows;
}

function buildTagRows(chunk) {
  const rows = [];
  for (const icon of chunk.icons) {
    for (const tag of icon.tags || []) {
      rows.push([sqlString(icon.id), sqlString(tag)]);
    }
  }
  return rows;
}

function buildAliasRows(chunk) {
  const rows = [];
  for (const icon of chunk.icons) {
    for (const alias of icon.aliases || []) {
      rows.push([sqlString(icon.id), sqlString(alias)]);
    }
  }
  return rows;
}

async function main() {
  const chunkId = process.argv[2] || 'iconify-001';
  const inputPath = path.join(INPUT_DIR, `${chunkId}.json`);

  if (!fs.existsSync(inputPath)) {
    throw new Error(`Metadata chunk not found: ${inputPath}`);
  }

  ensureDir(OUTPUT_DIR);

  const chunk = readJson(inputPath);
  const packageRow = buildChunkPackageRow(chunk);
  const packageKey = packageRow.key;
  const iconRows = buildIconRows(chunk, packageKey);
  const formatRows = buildFormatRows(chunk);
  const tagRows = buildTagRows(chunk);
  const aliasRows = buildAliasRows(chunk);

  const sqlParts = [
    `-- Iconify metadata-only SQL payload for ${chunkId}`,
    `-- Generated from ${path.basename(inputPath)}`,
    '',
    'PRAGMA foreign_keys = ON;',
    '',
    '-- staging package',
    renderInsert(
      'packages',
      ['key', 'name', 'provider_key', 'resolver_key', 'source_url', 'license_key', 'status', 'branch', 'notes'],
      [[
        sqlString(packageRow.key),
        sqlString(packageRow.name),
        sqlString(packageRow.providerKey),
        sqlString(packageRow.resolverKey),
        sqlString(packageRow.sourceUrl),
        sqlString(packageRow.licenseKey),
        sqlString(packageRow.status),
        sqlString(packageRow.branch),
        sqlString(packageRow.notes),
      ]]
    ),
    '-- icons',
    renderBatchedInserts(
      'icons',
      ['id', 'package_key', 'route_key', 'name', 'slug', 'category', 'style', 'color_mode', 'preview_policy'],
      iconRows,
      BATCH_SIZE,
      'icons'
    ),
    '-- icon_formats',
    renderBatchedInserts(
      'icon_formats',
      ['icon_id', 'format', 'is_available', 'can_copy_markup', 'can_copy_image', 'can_download_file'],
      formatRows,
      BATCH_SIZE,
      'icon_formats'
    ),
    '-- icon_tags',
    renderBatchedInserts(
      'icon_tags',
      ['icon_id', 'tag'],
      tagRows,
      BATCH_SIZE,
      'icon_tags'
    ),
    '-- icon_aliases',
    renderBatchedInserts(
      'icon_aliases',
      ['icon_id', 'alias'],
      aliasRows,
      BATCH_SIZE,
      'icon_aliases'
    ),
  ];

  const outputPath = path.join(OUTPUT_DIR, `${chunkId}-metadata.sql`);
  fs.writeFileSync(outputPath, `${sqlParts.filter(Boolean).join('\n')}\n`, 'utf8');

  console.log(`Chunk SQL generated: ${chunkId}`);
  console.log(`Icons: ${chunk.icons.length}`);
  console.log(`Formats: ${formatRows.length}`);
  console.log(`Tags: ${tagRows.length}`);
  console.log(`Aliases: ${aliasRows.length}`);
  console.log(`Output written to: ${outputPath}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
