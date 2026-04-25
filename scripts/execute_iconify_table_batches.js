#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const OUTPUT_ROOT = path.join(ROOT, 'db', 'iconify', 'table-batches');
const EXECUTION_ORDER = ['packages', 'icons', 'icon_formats', 'icon_tags', 'icon_aliases'];

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
}

function parseArgs(argv) {
  const args = { chunkId: argv[2] || 'iconify-003', dbName: 'icon-arena-staging' };
  for (let i = 3; i < argv.length; i += 1) {
    const value = argv[i];
    if (value === '--db' && argv[i + 1]) {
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
  const { chunkId, dbName } = parseArgs(process.argv);
  const chunkDir = path.join(OUTPUT_ROOT, chunkId);
  const manifestPath = path.join(chunkDir, 'manifest.json');
  assertExists(manifestPath);

  const manifest = readJson(manifestPath);
  const steps = [];
  let sequence = 0;

  const pushStep = (table, filePath, rows, batchIndex = null) => {
    assertExists(filePath);
    sequence += 1;
    steps.push({
      sequence,
      table,
      batchIndex,
      rows,
      filePath,
      relativePath: path.relative(ROOT, filePath),
      dbName,
    });
  };

  pushStep('packages', manifest.files.packages.filePath, manifest.files.packages.rows, null);

  for (const table of EXECUTION_ORDER.slice(1)) {
    const entries = manifest.files[table] || [];
    for (const entry of entries) {
      pushStep(table, entry.filePath, entry.rows, entry.batchIndex);
    }
  }

  const summary = {
    chunkId,
    generatedAt: new Date().toISOString(),
    dbName,
    executionOrder: EXECUTION_ORDER,
    counts: manifest.counts,
    totalFiles: steps.length,
    totalRows:
      manifest.counts.icons +
      manifest.counts.icon_formats +
      manifest.counts.icon_tags +
      manifest.counts.icon_aliases +
      1,
    steps,
  };

  const outputPath = path.join(chunkDir, 'execution-plan.json');
  fs.writeFileSync(outputPath, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');

  console.log(`Execution plan generated: ${chunkId}`);
  console.log(`DB target: ${dbName}`);
  console.log(`Total files: ${summary.totalFiles}`);
  console.log(`Order: ${EXECUTION_ORDER.join(' -> ')}`);
  console.log(`Plan written to: ${outputPath}`);
}

main();
