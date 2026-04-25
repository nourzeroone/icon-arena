#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';

function usage() {
  console.error('Usage: node .\\scripts\\split_staging_sql.js <input.sql> <output-dir> [statements-per-part]');
  process.exit(1);
}

function normalizeStatements(raw) {
  return raw
    .split(/;\s*(?:\r?\n|$)/g)
    .map((statement) => statement.trim())
    .filter(Boolean)
    .map((statement) => `${statement};`);
}

function ensurePragma(statements) {
  if (statements.length === 0) {
    return ['PRAGMA foreign_keys = ON;'];
  }

  const first = statements[0].replace(/\s+/g, ' ').trim().toUpperCase();
  if (first === 'PRAGMA FOREIGN_KEYS = ON;') {
    return statements;
  }

  return ['PRAGMA foreign_keys = ON;', ...statements];
}

function main() {
  const [, , inputArg, outputDirArg, partSizeArg] = process.argv;
  if (!inputArg || !outputDirArg) usage();

  const inputPath = path.resolve(inputArg);
  const outputDir = path.resolve(outputDirArg);
  const statementsPerPart = Number.parseInt(partSizeArg ?? '300', 10);

  if (!Number.isFinite(statementsPerPart) || statementsPerPart <= 0) {
    throw new Error(`Invalid statements-per-part value: ${partSizeArg}`);
  }

  const sql = fs.readFileSync(inputPath, 'utf8').replace(/^\uFEFF/, '');
  const baseName = path.basename(inputPath, path.extname(inputPath));
  const statements = ensurePragma(normalizeStatements(sql));

  fs.mkdirSync(outputDir, { recursive: true });

  const parts = [];
  for (let i = 0; i < statements.length; i += statementsPerPart) {
    const slice = statements.slice(i, i + statementsPerPart);
    const partIndex = String(parts.length + 1).padStart(3, '0');
    const partName = `${baseName}.part-${partIndex}.sql`;
    const partPath = path.join(outputDir, partName);
    const partStatements = [
      '-- Split staging SQL part',
      `-- Source: ${baseName}`,
      `-- Part: ${partIndex}`,
      '',
      ...ensurePragma(slice),
      '',
    ].join('\n');
    fs.writeFileSync(partPath, partStatements, 'utf8');
    parts.push({
      partIndex: parts.length + 1,
      file: partPath,
      statements: slice.length,
    });
  }

  const manifestPath = path.join(outputDir, `${baseName}.parts.json`);
  fs.writeFileSync(
    manifestPath,
    `${JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        source: inputPath,
        statementsPerPart,
        totalStatements: statements.length,
        partCount: parts.length,
        parts,
      },
      null,
      2
    )}\n`,
    'utf8'
  );

  console.log(`Source: ${inputPath}`);
  console.log(`Total statements: ${statements.length}`);
  console.log(`Parts written: ${parts.length}`);
  console.log(`Manifest: ${manifestPath}`);
}

main();
