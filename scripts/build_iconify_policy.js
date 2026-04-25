#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const REGISTRY_PATH = path.join(ROOT, 'data', 'iconify-collections-registry.json');
const PACKAGES_PATH = path.join(ROOT, 'data', 'packages.json');
const OUTPUT_PATH = path.join(ROOT, 'data', 'iconify-collections-policy.json');

const DIRECT_UPSTREAM_PREFIX_OWNERS = {
  feather: 'feather-main',
  flag: 'flag-icons-main',
  bi: 'bootstrap-icons-main',
  tabler: 'tabler-icons-main',
  mdi: 'material-design-svg-main',
  ic: 'google-material-icons',
};

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
}

function stableJson(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function getPackageMap() {
  const packagesPayload = readJson(PACKAGES_PATH);
  const packages = Array.isArray(packagesPayload?.packages) ? packagesPayload.packages : [];
  return new Map(packages.map((entry) => [entry.key, entry]));
}

function applyOverrides(collection, packageMap) {
  const ownerPackageKey = DIRECT_UPSTREAM_PREFIX_OWNERS[collection.prefix] ?? null;

  if (ownerPackageKey) {
    return {
      ...collection,
      effectivePublishMode: 'blocked',
      effectiveStatus: 'duplicate-upstream',
      policyReason: 'canonical-direct-upstream-already-integrated',
      ownerPackageKey,
      ownerPackageName: packageMap.get(ownerPackageKey)?.name ?? ownerPackageKey,
    };
  }

  return {
    ...collection,
    effectivePublishMode: collection.publishMode,
    effectiveStatus: 'candidate',
    policyReason: 'default-from-license-policy',
    ownerPackageKey: null,
    ownerPackageName: null,
  };
}

function summarize(collections) {
  const byEffectivePublishMode = Object.create(null);
  const byEffectiveStatus = Object.create(null);

  for (const collection of collections) {
    byEffectivePublishMode[collection.effectivePublishMode] =
      (byEffectivePublishMode[collection.effectivePublishMode] ?? 0) + 1;
    byEffectiveStatus[collection.effectiveStatus] =
      (byEffectiveStatus[collection.effectiveStatus] ?? 0) + 1;
  }

  return {
    collectionCount: collections.length,
    totalIcons: collections.reduce((sum, entry) => sum + (entry.total || 0), 0),
    byEffectivePublishMode,
    byEffectiveStatus,
    mirrorCandidates: collections
      .filter((entry) => entry.effectivePublishMode === 'mirror')
      .map((entry) => entry.prefix),
  };
}

function main() {
  const registry = readJson(REGISTRY_PATH);
  const packageMap = getPackageMap();
  const collections = Array.isArray(registry?.collections) ? registry.collections : [];

  const policyCollections = collections
    .map((collection) => applyOverrides(collection, packageMap))
    .sort((a, b) => a.prefix.localeCompare(b.prefix));

  const payload = {
    version: registry.version,
    generatedAt: new Date().toISOString(),
    sourceRegistrySnapshotRef: registry.snapshotRef,
    directUpstreamPrefixOwners: DIRECT_UPSTREAM_PREFIX_OWNERS,
    summary: summarize(policyCollections),
    collections: policyCollections,
  };

  fs.writeFileSync(OUTPUT_PATH, stableJson(payload), 'utf8');

  console.log(`Iconify policy collections: ${policyCollections.length}`);
  console.log(`Mirror candidates: ${payload.summary.byEffectivePublishMode.mirror ?? 0}`);
  console.log(`Blocked duplicates: ${payload.summary.byEffectiveStatus['duplicate-upstream'] ?? 0}`);
  console.log(`Policy written to: ${OUTPUT_PATH}`);
}

main();
