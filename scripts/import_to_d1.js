#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DATA_JS_PATH = path.join(ROOT, 'js', 'data.js');
const PACKAGES_JSON_PATH = path.join(ROOT, 'data', 'packages.json');
const LICENSES_JSON_PATH = path.join(ROOT, 'data', 'licenses.json');
const OUTPUT_DIR = path.join(ROOT, 'db');
const OUTPUT_SQL_PATH = path.join(OUTPUT_DIR, 'import.sql');
const ICON_BATCH_SIZE = 100;
const FTS_BATCH_SIZE = 100;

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

function readIconsData(filePath) {
  const source = fs.readFileSync(filePath, 'utf8');
  const context = {
    window: {},
    globalThis: {},
  };
  vm.createContext(context);
  vm.runInContext(`${source}\n;globalThis.__ICONS_DATA__ = ICONS_DATA;`, context, { filename: filePath });
  const icons = context.globalThis.__ICONS_DATA__;
  if (!Array.isArray(icons)) {
    throw new Error('Failed to load ICONS_DATA from data.js');
  }
  return icons;
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
}

function buildLicenseInsertRows(licenses) {
  return licenses.map((license) => [
    sqlString(license.key),
    sqlString(license.name),
    sqlString(license.spdx || null),
    sqlString(license.url || null),
  ]);
}

function buildPackageInsertRows(packages) {
  return packages.map((pkg) => [
    sqlString(pkg.key),
    sqlString(pkg.name),
    sqlString(pkg.provider),
    sqlString(pkg.resolverKey),
    sqlString(pkg.repository),
    sqlString(pkg.licenseKey),
    sqlString(pkg.status || 'active'),
    sqlString(pkg.branch || null),
    sqlString(pkg.notes || null),
  ]);
}

function buildIconInsertRows(icons) {
  return icons.map((icon) => [
    sqlString(icon.id),
    sqlString(icon.sourcePackageKey),
    sqlString(icon.routeKey),
    sqlString(icon.name),
    sqlString(slugify(icon.name)),
    sqlString(icon.category || null),
    sqlString(icon.style || null),
    sqlString(icon.colorMode || null),
    sqlString(null),
  ]);
}

function buildIconFormatRows(icons) {
  const rows = [];

  for (const icon of icons) {
    const formats = icon.formats || {};
    if (formats.svg) {
      rows.push([
        sqlString(icon.id),
        sqlString('svg'),
        '1',
        '1',
        '1',
        '1',
      ]);
    }
    if (formats.png) {
      rows.push([
        sqlString(icon.id),
        sqlString('png'),
        '1',
        '0',
        '1',
        '1',
      ]);
    }
    if (formats.webp) {
      rows.push([
        sqlString(icon.id),
        sqlString('webp'),
        '1',
        '0',
        '1',
        '1',
      ]);
    }
    if (formats.xml) {
      rows.push([
        sqlString(icon.id),
        sqlString('xml'),
        '1',
        '0',
        '0',
        '0',
      ]);
    }
  }

  return rows;
}

function buildIconTagRows(icons) {
  const rows = [];
  for (const icon of icons) {
    for (const tag of icon.tags || []) {
      rows.push([sqlString(icon.id), sqlString(tag)]);
    }
  }
  return rows;
}

function buildIconAliasRows(icons) {
  const rows = [];
  for (const icon of icons) {
    for (const alias of icon.aliases || []) {
      rows.push([sqlString(icon.id), sqlString(alias)]);
    }
  }
  return rows;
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

function renderFtsRebuildBatches(icons, batchSize) {
  if (!Array.isArray(icons) || icons.length === 0) return '';

  const chunks = [];
  for (let i = 0; i < icons.length; i += batchSize) {
    const slice = icons.slice(i, i + batchSize);
    const iconIdsSql = slice.map((icon) => sqlString(icon.id)).join(', ');
    chunks.push(`-- icon_search rebuild batch ${Math.floor(i / batchSize) + 1}
INSERT INTO icon_search (icon_id, name, tags, aliases, package_name)
SELECT
  i.id,
  i.name,
  COALESCE((SELECT GROUP_CONCAT(tag, ' ') FROM icon_tags WHERE icon_id = i.id), ''),
  COALESCE((SELECT GROUP_CONCAT(alias, ' ') FROM icon_aliases WHERE icon_id = i.id), ''),
  COALESCE((SELECT name FROM packages WHERE key = i.package_key), '')
FROM icons i
WHERE i.id IN (${iconIdsSql});
`);
  }

  return chunks.join('\n');
}

function main() {
  const icons = readIconsData(DATA_JS_PATH);
  const packagesPayload = readJson(PACKAGES_JSON_PATH);
  const licensesPayload = readJson(LICENSES_JSON_PATH);

  const licenseRows = buildLicenseInsertRows(licensesPayload.licenses || []);
  const packageRows = buildPackageInsertRows(packagesPayload.packages || []);
  const iconRows = buildIconInsertRows(icons);
  const iconFormatRows = buildIconFormatRows(icons);
  const iconTagRows = buildIconTagRows(icons);
  const iconAliasRows = buildIconAliasRows(icons);

  const sqlParts = [
    '-- Icon Arena D1 import payload',
    '-- Generated by scripts/import_to_d1.js',
    '',
    'PRAGMA foreign_keys = ON;',
    '',
    '-- licenses',
    renderInsert(
      'licenses',
      ['key', 'name', 'spdx', 'url'],
      licenseRows
    ),
    '-- packages',
    renderInsert(
      'packages',
      ['key', 'name', 'provider_key', 'resolver_key', 'source_url', 'license_key', 'status', 'branch', 'notes'],
      packageRows
    ),
    '-- icons',
    renderBatchedInserts(
      'icons',
      ['id', 'package_key', 'route_key', 'name', 'slug', 'category', 'style', 'color_mode', 'preview_policy'],
      iconRows,
      ICON_BATCH_SIZE,
      'icons'
    ),
    '-- icon_formats',
    renderBatchedInserts(
      'icon_formats',
      ['icon_id', 'format', 'is_available', 'can_copy_markup', 'can_copy_image', 'can_download_file'],
      iconFormatRows,
      ICON_BATCH_SIZE,
      'icon_formats'
    ),
    '-- icon_tags',
    renderBatchedInserts(
      'icon_tags',
      ['icon_id', 'tag'],
      iconTagRows,
      ICON_BATCH_SIZE,
      'icon_tags'
    ),
    '-- icon_aliases',
    renderBatchedInserts(
      'icon_aliases',
      ['icon_id', 'alias'],
      iconAliasRows,
      ICON_BATCH_SIZE,
      'icon_aliases'
    ),
    '-- rebuild icon_search in batches',
    'DELETE FROM icon_search;',
    '-- The batched INSERT statements below rebuild icon_search after tags and aliases are fully loaded.',
    renderFtsRebuildBatches(icons, FTS_BATCH_SIZE),
    '',
  ];

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.writeFileSync(OUTPUT_SQL_PATH, sqlParts.join('\n'), 'utf8');

  process.stdout.write(
    [
      `Generated: ${OUTPUT_SQL_PATH}`,
      `Icons: ${icons.length}`,
      `Packages: ${packageRows.length}`,
      `Licenses: ${licenseRows.length}`,
      `Icon formats: ${iconFormatRows.length}`,
      `Icon tags: ${iconTagRows.length}`,
      `Icon aliases: ${iconAliasRows.length}`,
      `Batch size: ${ICON_BATCH_SIZE}`,
      `FTS batch size: ${FTS_BATCH_SIZE}`,
    ].join('\n') + '\n'
  );
}

main();
