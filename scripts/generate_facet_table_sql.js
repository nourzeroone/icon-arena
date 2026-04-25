#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFacetSnapshot } from './generate_facet_snapshot.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const OUTPUT_ROOT = path.join(ROOT, 'db', 'facets', 'table-batches');
const RELEASE_ID = 'facet-release-2026-04-22';
const BATCH_SIZES = {
  facet_definitions: 100,
  package_facets: 250,
  icon_facets: 500,
};

function sqlString(value) {
  if (value === null || value === undefined) return 'NULL';
  return `'${String(value).replace(/'/g, "''")}'`;
}

function sqlInteger(value) {
  return value ? '1' : '0';
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function writeSql(filePath, sql) {
  fs.writeFileSync(filePath, `${sql.trim()}\n`, 'utf8');
}

function renderInsert(tableName, columns, rows) {
  if (rows.length === 0) return '';
  const values = rows.map((row) => `  (${row.join(', ')})`).join(',\n');
  return `INSERT INTO ${tableName} (\n  ${columns.join(',\n  ')}\n)\nVALUES\n${values};`;
}

function chunkRows(rows, batchSize) {
  const chunks = [];
  for (let index = 0; index < rows.length; index += batchSize) {
    chunks.push({
      batchIndex: Math.floor(index / batchSize) + 1,
      rows: rows.slice(index, index + batchSize),
    });
  }
  return chunks;
}

function buildFacetDefinitionRows(definitions) {
  return definitions.map((definition) => [
    sqlString(definition.key),
    sqlString(definition.label),
    sqlString(definition.type),
    sqlString(definition.scope),
    sqlInteger(definition.isFilterable),
    sqlInteger(definition.isSearchable),
    String(definition.sortOrder || 0),
  ]);
}

function buildPackageFacetRows(rows) {
  return rows.map((row) => [
    sqlString(row.packageKey),
    sqlString(row.facetKey),
    sqlString(row.facetValue),
  ]);
}

function buildIconFacetRows(rows) {
  return rows.map((row) => [
    sqlString(row.iconId),
    sqlString(row.facetKey),
    sqlString(row.facetValue),
  ]);
}

function createRefreshSql(tableName) {
  return `DELETE FROM ${tableName};`;
}

function writeBatchGroup({ releaseDir, tableName, columns, rows, batchSize }) {
  if (tableName === 'facet_definitions') {
    const filePath = path.join(releaseDir, 'facet_definitions.sql');
    writeSql(
      filePath,
      [createRefreshSql(tableName), renderInsert(tableName, columns, rows)].join('\n\n')
    );

    return {
      filePath,
      rows: rows.length,
    };
  }

  const tableDir = path.join(releaseDir, tableName);
  ensureDir(tableDir);

  const files = [];
  const batches = chunkRows(rows, batchSize);
  for (const batch of batches) {
    const filePath = path.join(
      tableDir,
      `${tableName}.batch-${String(batch.batchIndex).padStart(4, '0')}.sql`
    );
    writeSql(filePath, renderInsert(tableName, columns, batch.rows));
    files.push({
      batchIndex: batch.batchIndex,
      rows: batch.rows.length,
      filePath,
    });
  }

  const refreshFilePath = path.join(releaseDir, `${tableName}.refresh.sql`);
  writeSql(refreshFilePath, createRefreshSql(tableName));

  return {
    refreshFilePath,
    refreshRows: 0,
    files,
  };
}

function main() {
  const snapshot = buildFacetSnapshot();
  const releaseDir = path.join(OUTPUT_ROOT, RELEASE_ID);
  ensureDir(releaseDir);

  const facetDefinitionRows = buildFacetDefinitionRows(snapshot.facetDefinitions);
  const packageFacetRows = buildPackageFacetRows(snapshot.packageFacetRows);
  const iconFacetRows = buildIconFacetRows(snapshot.iconFacetRows);

  const manifest = {
    releaseId: RELEASE_ID,
    generatedAt: new Date().toISOString(),
    batchSizes: BATCH_SIZES,
    counts: {
      facet_definitions: facetDefinitionRows.length,
      package_facets: packageFacetRows.length,
      icon_facets: iconFacetRows.length,
    },
    files: {},
  };

  manifest.files.facet_definitions = writeBatchGroup({
    releaseDir,
    tableName: 'facet_definitions',
    columns: ['key', 'label', 'type', 'scope', 'is_filterable', 'is_searchable', 'sort_order'],
    rows: facetDefinitionRows,
    batchSize: BATCH_SIZES.facet_definitions,
  });

  manifest.files.package_facets = writeBatchGroup({
    releaseDir,
    tableName: 'package_facets',
    columns: ['package_key', 'facet_key', 'facet_value'],
    rows: packageFacetRows,
    batchSize: BATCH_SIZES.package_facets,
  });

  manifest.files.icon_facets = writeBatchGroup({
    releaseDir,
    tableName: 'icon_facets',
    columns: ['icon_id', 'facet_key', 'facet_value'],
    rows: iconFacetRows,
    batchSize: BATCH_SIZES.icon_facets,
  });

  const manifestPath = path.join(releaseDir, 'manifest.json');
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  process.stdout.write(
    [
      `Facet table batches generated: ${RELEASE_ID}`,
      `Output: ${releaseDir}`,
      `Facet definitions: ${manifest.counts.facet_definitions}`,
      `Package facets: ${manifest.counts.package_facets}`,
      `Icon facets: ${manifest.counts.icon_facets}`,
      `Batch sizes: ${JSON.stringify(BATCH_SIZES)}`,
    ].join('\n') + '\n'
  );
}

main();
