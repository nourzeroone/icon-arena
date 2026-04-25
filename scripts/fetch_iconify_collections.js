#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const TMP_DIR = path.join(ROOT, 'tmp-iconify');
const RAW_OUTPUT_PATH = path.join(TMP_DIR, 'collections-raw.json');
const REGISTRY_OUTPUT_PATH = path.join(ROOT, 'data', 'iconify-collections-registry.json');
const API_URL = 'https://api.iconify.design/collections';

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function stableJson(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function normalizeString(value) {
  if (typeof value !== 'string') return null;
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

function licensePolicyFromSpdx(spdx) {
  const normalized = normalizeString(spdx)?.toUpperCase() ?? null;

  if (!normalized) {
    return {
      licenseClass: 'unknown',
      publishMode: 'review',
      riskLevel: 'review',
    };
  }

  const mirrorSafe = new Set([
    'MIT',
    'APACHE-2.0',
    'ISC',
    'BSD-2-CLAUSE',
    'BSD-3-CLAUSE',
    'BSD-4-CLAUSE',
    'CC0-1.0',
    'UNLICENSE',
  ]);

  const reviewOnly = new Set([
    'MPL-2.0',
    'CC-BY-4.0',
    'CC-BY-3.0',
    'CC-BY-SA-4.0',
    'CC-BY-SA-3.0',
    'OFL-1.1',
    'GPL-2.0-ONLY',
    'GPL-2.0-OR-LATER',
    'GPL-3.0',
    'GPL-3.0-ONLY',
    'GPL-3.0-OR-LATER',
  ]);

  const restricted = new Set([
    'CC-BY-NC-4.0',
    'CC-BY-NC-SA-4.0',
  ]);

  if (mirrorSafe.has(normalized)) {
    return {
      licenseClass: 'mirror-safe',
      publishMode: 'mirror',
      riskLevel: 'low',
    };
  }

  if (restricted.has(normalized)) {
    return {
      licenseClass: 'restricted',
      publishMode: 'metadata_only',
      riskLevel: 'high',
    };
  }

  if (reviewOnly.has(normalized)) {
    return {
      licenseClass: 'review-required',
      publishMode: 'review',
      riskLevel: 'medium',
    };
  }

  return {
    licenseClass: 'unknown',
    publishMode: 'review',
    riskLevel: 'review',
  };
}

function normalizeCollection(prefix, record, snapshotRef) {
  const spdx = normalizeString(record?.license?.spdx);
  const policy = licensePolicyFromSpdx(spdx);

  return {
    prefix,
    name: normalizeString(record?.name) ?? prefix,
    total: Number.isFinite(record?.total) ? record.total : 0,
    version: normalizeString(record?.version),
    authorName: normalizeString(record?.author?.name),
    authorUrl: normalizeString(record?.author?.url),
    licenseTitle: normalizeString(record?.license?.title),
    licenseSpdx: spdx,
    licenseUrl: normalizeString(record?.license?.url),
    categoryLabel: normalizeString(record?.category),
    palette: Boolean(record?.palette),
    sourceKind: 'iconify',
    sourceUrl: `https://icon-sets.iconify.design/${prefix}/`,
    apiCollectionUrl: `https://api.iconify.design/collection?prefix=${encodeURIComponent(prefix)}`,
    snapshotRef,
    publishMode: policy.publishMode,
    licenseClass: policy.licenseClass,
    riskLevel: policy.riskLevel,
    hidden: Boolean(record?.hidden),
    tags: Array.isArray(record?.tags) ? record.tags.filter((value) => typeof value === 'string' && value.trim()) : [],
    samples: Array.isArray(record?.samples) ? record.samples.filter((value) => typeof value === 'string' && value.trim()) : [],
    status: 'candidate',
  };
}

function buildSummary(collections, snapshotRef, fetchedAtUtc) {
  const byPublishMode = Object.create(null);
  const byLicenseClass = Object.create(null);

  for (const collection of collections) {
    byPublishMode[collection.publishMode] = (byPublishMode[collection.publishMode] ?? 0) + 1;
    byLicenseClass[collection.licenseClass] = (byLicenseClass[collection.licenseClass] ?? 0) + 1;
  }

  return {
    generatedAt: fetchedAtUtc,
    source: API_URL,
    snapshotRef,
    collectionCount: collections.length,
    totalIcons: collections.reduce((sum, entry) => sum + (entry.total || 0), 0),
    byPublishMode,
    byLicenseClass,
  };
}

async function main() {
  ensureDir(TMP_DIR);

  const response = await fetch(API_URL, {
    headers: {
      'Accept': 'application/json',
      'User-Agent': 'Icon-Arena-Collector/1.0',
    },
  });

  if (!response.ok) {
    throw new Error(`Iconify collections request failed with ${response.status}`);
  }

  const rawPayload = await response.json();
  const rawJson = stableJson(rawPayload);
  const snapshotRef = sha256(rawJson);
  const fetchedAtUtc = new Date().toISOString();

  fs.writeFileSync(RAW_OUTPUT_PATH, rawJson, 'utf8');

  const collections = Object.entries(rawPayload)
    .map(([prefix, record]) => normalizeCollection(prefix, record, snapshotRef))
    .sort((a, b) => a.prefix.localeCompare(b.prefix));

  const registry = {
    version: fetchedAtUtc.slice(0, 10).replace(/-/g, ''),
    generatedAt: fetchedAtUtc,
    source: API_URL,
    snapshotRef,
    summary: buildSummary(collections, snapshotRef, fetchedAtUtc),
    collections,
  };

  fs.writeFileSync(REGISTRY_OUTPUT_PATH, stableJson(registry), 'utf8');

  console.log(`Iconify collections fetched: ${collections.length}`);
  console.log(`Iconify total icons: ${registry.summary.totalIcons}`);
  console.log(`Snapshot ref: ${snapshotRef}`);
  console.log(`Registry written to: ${REGISTRY_OUTPUT_PATH}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
