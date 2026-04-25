#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const POLICY_PATH = path.join(ROOT, 'data', 'iconify-collections-policy.json');
const OUTPUT_PATH = path.join(ROOT, 'data', 'iconify-ingest-queue.json');
const METADATA_CHUNKS_DIR = path.join(ROOT, 'data', 'iconify-metadata-chunks');
const CHUNK_SIZE = 25;

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
}

function stableJson(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function getLocalTotalOverrides() {
  const overrides = new Map();

  if (!fs.existsSync(METADATA_CHUNKS_DIR)) {
    return overrides;
  }

  const entries = fs.readdirSync(METADATA_CHUNKS_DIR, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.json')) {
      continue;
    }

    const filePath = path.join(METADATA_CHUNKS_DIR, entry.name);
    const payload = readJson(filePath);
    const collections = Array.isArray(payload?.collections) ? payload.collections : [];

    for (const collection of collections) {
      const prefix = collection?.prefix;
      const apiTotal = collection?.apiTotal;
      if (typeof prefix !== 'string' || !prefix.trim()) continue;
      if (!Number.isFinite(apiTotal)) continue;
      overrides.set(prefix, apiTotal);
    }
  }

  return overrides;
}

function chunk(items, size) {
  const chunks = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function toQueueEntry(collection, localTotalOverrides) {
  const effectiveTotal = localTotalOverrides.get(collection.prefix) ?? collection.total;
  return {
    prefix: collection.prefix,
    name: collection.name,
    total: effectiveTotal,
    aggregateTotal: collection.total,
    localApiTotal: localTotalOverrides.get(collection.prefix) ?? null,
    categoryLabel: collection.categoryLabel,
    palette: collection.palette,
    apiCollectionUrl: collection.apiCollectionUrl,
    sourceUrl: collection.sourceUrl,
    licenseSpdx: collection.licenseSpdx,
    licenseTitle: collection.licenseTitle,
    effectivePublishMode: collection.effectivePublishMode,
    effectiveStatus: collection.effectiveStatus,
    snapshotRef: collection.snapshotRef,
  };
}

function buildChunkRecords(items, chunkSize) {
  return chunk(items, chunkSize).map((entries, index) => ({
    chunkId: `iconify-${String(index + 1).padStart(3, '0')}`,
    count: entries.length,
    totalIcons: entries.reduce((sum, entry) => sum + (entry.total || 0), 0),
    prefixes: entries.map((entry) => entry.prefix),
    entries,
  }));
}

function main() {
  const policy = readJson(POLICY_PATH);
  const collections = Array.isArray(policy?.collections) ? policy.collections : [];
  const localTotalOverrides = getLocalTotalOverrides();

  const mirrorCandidates = collections
    .filter((entry) => entry.effectivePublishMode === 'mirror')
    .map((entry) => toQueueEntry(entry, localTotalOverrides))
    .sort((a, b) => a.prefix.localeCompare(b.prefix));

  const reviewCandidates = collections
    .filter((entry) => entry.effectivePublishMode === 'review')
    .map((entry) => toQueueEntry(entry, localTotalOverrides))
    .sort((a, b) => a.prefix.localeCompare(b.prefix));

  const metadataOnlyCandidates = collections
    .filter((entry) => entry.effectivePublishMode === 'metadata_only')
    .map((entry) => toQueueEntry(entry, localTotalOverrides))
    .sort((a, b) => a.prefix.localeCompare(b.prefix));

  const payload = {
    version: policy.version,
    generatedAt: new Date().toISOString(),
    sourceRegistrySnapshotRef: policy.sourceRegistrySnapshotRef,
    chunkSize: CHUNK_SIZE,
    summary: {
      mirrorCandidates: mirrorCandidates.length,
      reviewCandidates: reviewCandidates.length,
      metadataOnlyCandidates: metadataOnlyCandidates.length,
      mirrorIcons: mirrorCandidates.reduce((sum, entry) => sum + (entry.total || 0), 0),
      reviewIcons: reviewCandidates.reduce((sum, entry) => sum + (entry.total || 0), 0),
      metadataOnlyIcons: metadataOnlyCandidates.reduce((sum, entry) => sum + (entry.total || 0), 0),
    },
    mirrorChunks: buildChunkRecords(mirrorCandidates, CHUNK_SIZE),
    reviewChunks: buildChunkRecords(reviewCandidates, CHUNK_SIZE),
    metadataOnlyCollections: metadataOnlyCandidates,
  };

  fs.writeFileSync(OUTPUT_PATH, stableJson(payload), 'utf8');

  console.log(`Mirror candidates: ${payload.summary.mirrorCandidates}`);
  console.log(`Mirror chunks: ${payload.mirrorChunks.length}`);
  console.log(`Review candidates: ${payload.summary.reviewCandidates}`);
  console.log(`Metadata-only candidates: ${payload.summary.metadataOnlyCandidates}`);
  console.log(`Queue written to: ${OUTPUT_PATH}`);
}

main();
