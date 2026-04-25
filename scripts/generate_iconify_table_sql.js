#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const INPUT_DIR = path.join(ROOT, 'data', 'iconify-metadata-chunks');
const OUTPUT_ROOT = path.join(ROOT, 'db', 'iconify', 'table-batches');
const BATCH_SIZES = {
  icons: 50,
  icon_formats: 500,
  icon_tags: 1000,
  icon_aliases: 500,
};

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function emptyDir(dirPath) {
  try {
    fs.rmSync(dirPath, { recursive: true, force: true });
  } catch {
    // If Windows keeps files open, keep the directory and overwrite regenerated assets in place.
  }
  ensureDir(dirPath);
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
}

function dedupeIcons(icons) {
  const seen = new Set();
  const unique = [];
  for (const icon of icons || []) {
    if (!icon?.id || seen.has(icon.id)) continue;
    seen.add(icon.id);
    unique.push(icon);
  }
  return unique;
}

function sqlString(value) {
  if (value === null || value === undefined) return 'NULL';
  return `'${String(value).replace(/'/g, "''")}'`;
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

function writeBatchedTableFiles({
  outputDir,
  tableName,
  columns,
  rows,
  batchSize,
}) {
  ensureDir(outputDir);
  const files = [];
  let batchIndex = 0;
  for (let i = 0; i < rows.length; i += batchSize) {
    batchIndex += 1;
    const slice = rows.slice(i, i + batchSize);
    const fileName = `${tableName}.batch-${String(batchIndex).padStart(4, '0')}.sql`;
    const filePath = path.join(outputDir, fileName);
    const content = [
      `-- ${tableName} batch ${batchIndex}`,
      renderInsert(tableName, columns, slice).trimEnd(),
      '',
    ].join('\n');
    fs.writeFileSync(filePath, content, 'utf8');
    files.push({
      table: tableName,
      fileName,
      filePath,
      rows: slice.length,
      batchIndex,
    });
  }
  return files;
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
  return chunk.icons.map((icon) => [
    sqlString(icon.id),
    sqlString('svg'),
    '1',
    '0',
    '0',
    '0',
  ]);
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
  const chunkId = process.argv[2] || 'iconify-003';
  const inputPath = path.join(INPUT_DIR, `${chunkId}.json`);
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Metadata chunk not found: ${inputPath}`);
  }

  const chunk = readJson(inputPath);
  const uniqueIcons = dedupeIcons(chunk.icons);
  const packageRow = buildChunkPackageRow(chunk);
  const packageKey = packageRow.key;
  const normalizedChunk = {
    ...chunk,
    icons: uniqueIcons,
  };
  const iconRows = buildIconRows(normalizedChunk, packageKey);
  const formatRows = buildFormatRows(normalizedChunk);
  const tagRows = buildTagRows(normalizedChunk);
  const aliasRows = buildAliasRows(normalizedChunk);

  const chunkOutputDir = path.join(OUTPUT_ROOT, chunkId);
  emptyDir(chunkOutputDir);

  const packageFilePath = path.join(chunkOutputDir, 'packages.sql');
  const packageSql = [
    `-- package seed for ${chunkId}`,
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
    ).trimEnd(),
    '',
  ].join('\n');
  fs.writeFileSync(packageFilePath, packageSql, 'utf8');

  const iconsFiles = writeBatchedTableFiles({
    outputDir: path.join(chunkOutputDir, 'icons'),
    tableName: 'icons',
    columns: ['id', 'package_key', 'route_key', 'name', 'slug', 'category', 'style', 'color_mode', 'preview_policy'],
    rows: iconRows,
    batchSize: BATCH_SIZES.icons,
  });

  const formatFiles = writeBatchedTableFiles({
    outputDir: path.join(chunkOutputDir, 'icon_formats'),
    tableName: 'icon_formats',
    columns: ['icon_id', 'format', 'is_available', 'can_copy_markup', 'can_copy_image', 'can_download_file'],
    rows: formatRows,
    batchSize: BATCH_SIZES.icon_formats,
  });

  const tagFiles = writeBatchedTableFiles({
    outputDir: path.join(chunkOutputDir, 'icon_tags'),
    tableName: 'icon_tags',
    columns: ['icon_id', 'tag'],
    rows: tagRows,
    batchSize: BATCH_SIZES.icon_tags,
  });

  const aliasFiles = writeBatchedTableFiles({
    outputDir: path.join(chunkOutputDir, 'icon_aliases'),
    tableName: 'icon_aliases',
    columns: ['icon_id', 'alias'],
    rows: aliasRows,
    batchSize: BATCH_SIZES.icon_aliases,
  });

  const manifest = {
    chunkId,
    sourceFile: inputPath,
    generatedAt: new Date().toISOString(),
    packageKey,
    batchSizes: BATCH_SIZES,
    dedupe: {
      inputIcons: chunk.icons.length,
      uniqueIcons: uniqueIcons.length,
      removedDuplicates: chunk.icons.length - uniqueIcons.length,
    },
    counts: {
      icons: iconRows.length,
      icon_formats: formatRows.length,
      icon_tags: tagRows.length,
      icon_aliases: aliasRows.length,
    },
    files: {
      packages: {
        fileName: 'packages.sql',
        filePath: packageFilePath,
        rows: 1,
      },
      icons: iconsFiles,
      icon_formats: formatFiles,
      icon_tags: tagFiles,
      icon_aliases: aliasFiles,
    },
  };

  const manifestPath = path.join(chunkOutputDir, 'manifest.json');
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  console.log(`Table-separated SQL generated: ${chunkId}`);
  console.log(`Output directory: ${chunkOutputDir}`);
  console.log(`Package seed files: 1`);
  console.log(`Icons: ${iconRows.length} rows across ${iconsFiles.length} files`);
  console.log(`Formats: ${formatRows.length} rows across ${formatFiles.length} files`);
  console.log(`Tags: ${tagRows.length} rows across ${tagFiles.length} files`);
  console.log(`Aliases: ${aliasRows.length} rows across ${aliasFiles.length} files`);
  console.log(`Manifest written to: ${manifestPath}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
