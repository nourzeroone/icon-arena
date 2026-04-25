#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function emptyDir(dirPath) {
  fs.rmSync(dirPath, { recursive: true, force: true });
  ensureDir(dirPath);
}

function sqlString(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function parseArgs(argv) {
  return {
    chunkId: argv[2] || 'iconify-003',
    batchSize: Number(argv[3] || '200'),
  };
}

function main() {
  const { chunkId, batchSize } = parseArgs(process.argv);
  if (!Number.isFinite(batchSize) || batchSize <= 0) {
    throw new Error(`Invalid batch size: ${batchSize}`);
  }

  const metadataPath = path.join(ROOT, 'data', 'iconify-metadata-chunks', `${chunkId}.json`);
  const outputDir = path.join(ROOT, 'db', 'iconify', 'table-batches', chunkId, 'cleanup-icons');
  const packageKey = `iconify-${chunkId}`;

  if (!fs.existsSync(metadataPath)) {
    throw new Error(`Metadata chunk not found: ${metadataPath}`);
  }

  const chunk = readJson(metadataPath);
  const iconIds = chunk.icons.map((icon) => icon.id);
  emptyDir(outputDir);

  const files = [];
  let index = 0;
  for (let i = 0; i < iconIds.length; i += batchSize) {
    index += 1;
    const slice = iconIds.slice(i, i + batchSize);
    const fileName = `delete-icons.batch-${String(index).padStart(4, '0')}.sql`;
    const filePath = path.join(outputDir, fileName);
    const sql = [
      `-- cleanup icon delete batch ${index} for ${chunkId}`,
      `DELETE FROM icons`,
      `WHERE package_key = ${sqlString(packageKey)}`,
      `  AND id IN (`,
      `    ${slice.map(sqlString).join(',\n    ')}`,
      `  );`,
      '',
    ].join('\n');
    fs.writeFileSync(filePath, sql, 'utf8');
    files.push({
      batchIndex: index,
      fileName,
      filePath,
      rows: slice.length,
    });
  }

  const manifestPath = path.join(outputDir, 'manifest.json');
  fs.writeFileSync(
    manifestPath,
    `${JSON.stringify(
      {
        chunkId,
        packageKey,
        generatedAt: new Date().toISOString(),
        batchSize,
        totalIcons: iconIds.length,
        files,
      },
      null,
      2
    )}\n`,
    'utf8'
  );

  console.log(`Icon delete batches generated: ${chunkId}`);
  console.log(`Batch size: ${batchSize}`);
  console.log(`Files: ${files.length}`);
  console.log(`Manifest: ${manifestPath}`);
}

main();
