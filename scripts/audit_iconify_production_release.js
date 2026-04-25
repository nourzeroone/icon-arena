#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const WORKSPACE_ROOT = path.resolve(ROOT, '..', '..');
const RELEASE_MANIFEST_PATH = path.join(ROOT, 'data', 'iconify-production-release-manifest.json');
const REPORT_PATH = path.join(WORKSPACE_ROOT, 'docs', 'nour01ui', 'ICONIFY-PRODUCTION-PREFLIGHT-AUDIT-2026-04-20.md');
const EXPECTED_DB = 'icon-arena-db';
const EXPECTED_TABLE_ORDER = ['packages', 'icons', 'icon_formats', 'icon_tags', 'icon_aliases'];
const EXPECTED_ICONS_BATCH_SIZE = 50;

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
}

function requireFile(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing required file: ${filePath}`);
  }
}

function sum(values) {
  return values.reduce((total, value) => total + value, 0);
}

function auditChunk(chunk) {
  const plan = readJson(chunk.executionPlanPath);
  const manifest = readJson(chunk.manifestPath);
  const errors = [];

  if (chunk.dbName !== EXPECTED_DB || plan.dbName !== EXPECTED_DB) {
    errors.push(`Unexpected db target: manifest=${chunk.dbName} plan=${plan.dbName}`);
  }

  if ((chunk.batchSizes?.icons ?? null) !== EXPECTED_ICONS_BATCH_SIZE) {
    errors.push(`Unexpected icons batch size in release manifest: ${chunk.batchSizes?.icons}`);
  }

  if ((manifest.batchSizes?.icons ?? null) !== EXPECTED_ICONS_BATCH_SIZE) {
    errors.push(`Unexpected icons batch size in chunk manifest: ${manifest.batchSizes?.icons}`);
  }

  const actualTableOrder = [...new Set(plan.steps.map((step) => step.table))];
  if (JSON.stringify(actualTableOrder) !== JSON.stringify(EXPECTED_TABLE_ORDER)) {
    errors.push(`Unexpected table order: ${actualTableOrder.join(' -> ')}`);
  }

  for (let i = 0; i < plan.steps.length; i += 1) {
    const step = plan.steps[i];
    const expectedSequence = i + 1;
    if (step.sequence !== expectedSequence) {
      errors.push(`Sequence gap at index ${i}: expected ${expectedSequence}, got ${step.sequence}`);
      break;
    }
    if (!fs.existsSync(step.filePath)) {
      errors.push(`Missing step file: ${step.filePath}`);
      break;
    }
  }

  const iconSteps = plan.steps.filter((step) => step.table === 'icons');
  const oversizedIconBatches = iconSteps.filter((step) => step.rows > EXPECTED_ICONS_BATCH_SIZE);
  if (oversizedIconBatches.length > 0) {
    errors.push(`Found oversized icon batches: ${oversizedIconBatches.length}`);
  }

  const packageStepCount = plan.steps.filter((step) => step.table === 'packages').length;
  if (packageStepCount !== 1) {
    errors.push(`Expected exactly one packages step, found ${packageStepCount}`);
  }

  const countChecks = {
    icons: plan.counts.icons === chunk.counts.icons && manifest.counts.icons === chunk.counts.icons,
    icon_formats:
      plan.counts.icon_formats === chunk.counts.icon_formats &&
      manifest.counts.icon_formats === chunk.counts.icon_formats,
    icon_tags:
      plan.counts.icon_tags === chunk.counts.icon_tags &&
      manifest.counts.icon_tags === chunk.counts.icon_tags,
    icon_aliases:
      plan.counts.icon_aliases === chunk.counts.icon_aliases &&
      manifest.counts.icon_aliases === chunk.counts.icon_aliases,
  };

  for (const [key, ok] of Object.entries(countChecks)) {
    if (!ok) {
      errors.push(`Count mismatch for ${key}`);
    }
  }

  const computedPlanRows =
    1 + plan.counts.icons + plan.counts.icon_formats + plan.counts.icon_tags + plan.counts.icon_aliases;
  if (computedPlanRows !== plan.totalRows) {
    errors.push(`Plan totalRows mismatch: expected ${computedPlanRows}, got ${plan.totalRows}`);
  }

  return {
    chunkId: chunk.chunkId,
    packageKey: chunk.packageKey,
    totalFiles: plan.totalFiles,
    totalRows: plan.totalRows,
    iconsBatchSize: manifest.batchSizes.icons,
    removedDuplicates: manifest.dedupe?.removedDuplicates ?? 0,
    passed: errors.length === 0,
    errors,
  };
}

function main() {
  requireFile(RELEASE_MANIFEST_PATH);
  const release = readJson(RELEASE_MANIFEST_PATH);
  const chunkResults = release.chunks.map(auditChunk);

  const totals = {
    packages: sum(release.chunks.map((chunk) => 1)),
    icons: sum(release.chunks.map((chunk) => chunk.counts.icons)),
    icon_formats: sum(release.chunks.map((chunk) => chunk.counts.icon_formats)),
    icon_tags: sum(release.chunks.map((chunk) => chunk.counts.icon_tags)),
    icon_aliases: sum(release.chunks.map((chunk) => chunk.counts.icon_aliases)),
    executionFiles: sum(release.chunks.map((chunk) => chunk.totalFiles)),
    executionRows: sum(release.chunks.map((chunk) => chunk.totalRows)),
  };

  const totalsMatch =
    totals.packages === release.totals.packages &&
    totals.icons === release.totals.icons &&
    totals.icon_formats === release.totals.icon_formats &&
    totals.icon_tags === release.totals.icon_tags &&
    totals.icon_aliases === release.totals.icon_aliases &&
    totals.executionFiles === release.totals.executionFiles &&
    totals.executionRows === release.totals.executionRows;

  const failedChunks = chunkResults.filter((result) => !result.passed);
  const lines = [
    '# Iconify Production Preflight Audit',
    '',
    'Date: 2026-04-20  ',
    'Status: Completed local preflight audit  ',
    'Encoding: UTF-8  ',
    'Format: Markdown',
    '',
    '## Purpose',
    '',
    'This document records a local non-mutating audit of the six-chunk Iconify production candidate release assets.',
    '',
    'It verifies:',
    '',
    '- release manifest integrity',
    '- chunk manifest integrity',
    '- execution-plan integrity',
    '- production DB target consistency',
    '- icons batch-size safety',
    '- file existence and sequence continuity',
    '',
    'No D1 mutation was performed in this audit.',
    '',
    '## Release Target',
    '',
    `- target DB: \`${release.targetDb}\``,
    `- expected DB: \`${EXPECTED_DB}\``,
    `- chunks audited: \`${release.chunks.length}\``,
    '',
    '## Aggregated Totals',
    '',
    `- packages = \`${release.totals.packages}\``,
    `- icons = \`${release.totals.icons}\``,
    `- icon_formats = \`${release.totals.icon_formats}\``,
    `- icon_tags = \`${release.totals.icon_tags}\``,
    `- icon_aliases = \`${release.totals.icon_aliases}\``,
    `- execution files = \`${release.totals.executionFiles}\``,
    `- execution rows = \`${release.totals.executionRows}\``,
    '',
    '## Derived Totals Check',
    '',
    totalsMatch ? '- derived totals match the release manifest' : '- derived totals do NOT match the release manifest',
    '',
    '## Chunk Results',
    '',
  ];

  for (const result of chunkResults) {
    lines.push(`### ${result.chunkId}`);
    lines.push('');
    lines.push(`- package = \`${result.packageKey}\``);
    lines.push(`- total files = \`${result.totalFiles}\``);
    lines.push(`- total rows = \`${result.totalRows}\``);
    lines.push(`- icons batch size = \`${result.iconsBatchSize}\``);
    lines.push(`- removed duplicates = \`${result.removedDuplicates}\``);
    lines.push(`- status = \`${result.passed ? 'pass' : 'fail'}\``);
    if (result.errors.length > 0) {
      lines.push('- issues:');
      for (const error of result.errors) {
        lines.push(`  - ${error}`);
      }
    }
    lines.push('');
  }

  lines.push('## Overall Result');
  lines.push('');
  if (failedChunks.length === 0 && totalsMatch) {
    lines.push('- preflight audit passed');
    lines.push('- all six execution plans are locally coherent');
    lines.push(`- all icon batches remain at the proven safe ceiling of \`${EXPECTED_ICONS_BATCH_SIZE}\``);
    lines.push('- the production candidate asset set is internally consistent');
  } else {
    lines.push('- preflight audit failed');
    lines.push(`- failed chunks = \`${failedChunks.length}\``);
  }
  lines.push('');
  lines.push('## Next Boundary');
  lines.push('');
  lines.push('- the next step after this audit is a production replay decision');
  lines.push('- this audit does not authorize or execute production mutation by itself');
  lines.push('');

  fs.writeFileSync(REPORT_PATH, `${lines.join('\n')}\n`, 'utf8');

  console.log(`Preflight audit report written to: ${REPORT_PATH}`);
  console.log(`Chunks audited: ${release.chunks.length}`);
  console.log(`Audit status: ${failedChunks.length === 0 && totalsMatch ? 'pass' : 'fail'}`);
}

main();
