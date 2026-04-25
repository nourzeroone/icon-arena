#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const OUTPUT_ROOT = path.join(ROOT, 'db', 'facets', 'table-batches');
const EXECUTION_ORDER = ['facet_definitions', 'package_facets', 'icon_facets'];

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
}

function parseArgs(argv) {
  const args = { releaseId: argv[2] || 'facet-release-2026-04-22', dbName: 'icon-arena-db' };
  for (let i = 3; i < argv.length; i += 1) {
    if (argv[i] === '--db' && argv[i + 1]) {
      args.dbName = argv[i + 1];
      i += 1;
    }
  }
  return args;
}

function assertExists(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing expected file: ${filePath}`);
  }
}

function main() {
  const { releaseId, dbName } = parseArgs(process.argv);
  const releaseDir = path.join(OUTPUT_ROOT, releaseId);
  const manifestPath = path.join(releaseDir, 'manifest.json');
  assertExists(manifestPath);

  const manifest = readJson(manifestPath);
  const steps = [];
  let sequence = 0;

  const pushStep = (table, filePath, rows, batchIndex = null, kind = 'batch') => {
    assertExists(filePath);
    sequence += 1;
    steps.push({
      sequence,
      table,
      kind,
      batchIndex,
      rows,
      filePath,
      relativePath: path.relative(ROOT, filePath),
      dbName,
    });
  };

  pushStep(
    'facet_definitions',
    manifest.files.facet_definitions.filePath,
    manifest.files.facet_definitions.rows,
    null,
    'refresh_and_insert'
  );

  for (const table of EXECUTION_ORDER.slice(1)) {
    const refreshFilePath = manifest.files[table].refreshFilePath;
    pushStep(table, refreshFilePath, 0, null, 'refresh');

    for (const entry of manifest.files[table].files || []) {
      pushStep(table, entry.filePath, entry.rows, entry.batchIndex, 'batch');
    }
  }

  const summary = {
    releaseId,
    generatedAt: new Date().toISOString(),
    dbName,
    executionOrder: EXECUTION_ORDER,
    counts: manifest.counts,
    totalFiles: steps.length,
    totalRows:
      manifest.counts.facet_definitions +
      manifest.counts.package_facets +
      manifest.counts.icon_facets,
    steps,
  };

  const outputPath = path.join(releaseDir, 'execution-plan.json');
  fs.writeFileSync(outputPath, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');

  console.log(`Facet execution plan generated: ${releaseId}`);
  console.log(`DB target: ${dbName}`);
  console.log(`Total files: ${summary.totalFiles}`);
  console.log(`Order: ${EXECUTION_ORDER.join(' -> ')}`);
  console.log(`Plan written to: ${outputPath}`);
}

main();
