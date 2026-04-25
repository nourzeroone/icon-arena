#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const TABLE_BATCH_ROOT = path.join(ROOT, 'db', 'iconify', 'table-batches');
const OUTPUT_PATH = path.join(ROOT, 'data', 'iconify-production-release-manifest.json');
const RELEASE_CHUNKS = [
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

function requireFile(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing required file: ${filePath}`);
  }
}

function main() {
  const release = {
    generatedAt: new Date().toISOString(),
    releaseType: 'iconify-mirror-production-candidate',
    targetDb: 'icon-arena-db',
    chunks: [],
    totals: {
      packages: 0,
      icons: 0,
      icon_formats: 0,
      icon_tags: 0,
      icon_aliases: 0,
      executionFiles: 0,
      executionRows: 0,
    },
    executionOrder: [],
  };

  for (const chunkId of RELEASE_CHUNKS) {
    const chunkDir = path.join(TABLE_BATCH_ROOT, chunkId);
    const manifestPath = path.join(chunkDir, 'manifest.json');
    const planPath = path.join(chunkDir, 'execution-plan.json');

    requireFile(manifestPath);
    requireFile(planPath);

    const manifest = readJson(manifestPath);
    const plan = readJson(planPath);

    const chunkSummary = {
      chunkId,
      packageKey: manifest.packageKey,
      dbName: plan.dbName,
      batchSizes: manifest.batchSizes,
      dedupe: manifest.dedupe,
      counts: manifest.counts,
      totalFiles: plan.totalFiles,
      totalRows: plan.totalRows,
      executionPlanPath: planPath,
      manifestPath,
    };

    release.chunks.push(chunkSummary);
    release.executionOrder.push({
      chunkId,
      packageKey: manifest.packageKey,
      executionPlanPath: planPath,
    });

    release.totals.packages += 1;
    release.totals.icons += manifest.counts.icons;
    release.totals.icon_formats += manifest.counts.icon_formats;
    release.totals.icon_tags += manifest.counts.icon_tags;
    release.totals.icon_aliases += manifest.counts.icon_aliases;
    release.totals.executionFiles += plan.totalFiles;
    release.totals.executionRows += plan.totalRows;
  }

  fs.writeFileSync(OUTPUT_PATH, `${JSON.stringify(release, null, 2)}\n`, 'utf8');

  console.log(`Production release manifest written to: ${OUTPUT_PATH}`);
  console.log(`Chunks: ${release.chunks.length}`);
  console.log(`Packages: ${release.totals.packages}`);
  console.log(`Icons: ${release.totals.icons}`);
  console.log(`Formats: ${release.totals.icon_formats}`);
  console.log(`Tags: ${release.totals.icon_tags}`);
  console.log(`Aliases: ${release.totals.icon_aliases}`);
  console.log(`Execution files: ${release.totals.executionFiles}`);
  console.log(`Execution rows: ${release.totals.executionRows}`);
}

main();
