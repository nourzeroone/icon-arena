#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import {
  FACET_DEFINITIONS,
  extractIconFacetRows,
  extractPackageFacetRows,
} from './facet-model.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const DATA_JS_PATH = path.join(ROOT, 'js', 'data.js');
const PACKAGES_JSON_PATH = path.join(ROOT, 'data', 'packages.json');
const ICONIFY_RELEASE_MANIFEST_PATH = path.join(ROOT, 'data', 'iconify-production-release-manifest.json');
const ICONIFY_METADATA_CHUNKS_DIR = path.join(ROOT, 'data', 'iconify-metadata-chunks');
const OUTPUT_DIR = path.join(ROOT, 'data', 'facets');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
}

function readIconsData(filePath) {
  const source = fs.readFileSync(filePath, 'utf8');
  const context = {
    window: {},
    globalThis: {},
  };
  vm.createContext(context);
  vm.runInContext(`${source}\n;globalThis.__ICONS_DATA__ = ICONS_DATA;`, context, { filename: filePath });
  const icons = context.globalThis.__ICONS_DATA__;
  if (!Array.isArray(icons)) {
    throw new Error('Failed to load ICONS_DATA from data.js');
  }
  return icons;
}

function readIconifyChunkData(filePath, packageKey) {
  const payload = readJson(filePath);
  const icons = Array.isArray(payload.icons) ? payload.icons : [];

  return icons.map((icon) => ({
    id: icon.id,
    name: icon.displayName,
    category: icon.suggestedArenaCategory || null,
    style: icon.suggestedStyle || null,
    colorMode: icon.suggestedColorMode || null,
    sourcePackageKey: packageKey,
    packageName: null,
    provider: 'iconify',
    routeKey: `${icon.prefix}:${icon.iconName}`,
    formats: icon.formats || {},
    tags: Array.isArray(icon.tags) ? icon.tags : [],
    aliases: Array.isArray(icon.aliases) ? icon.aliases : [],
    collectionCategories: Array.isArray(icon.collectionCategories) ? icon.collectionCategories : [],
  }));
}

function buildIconifyPackages() {
  const manifest = readJson(ICONIFY_RELEASE_MANIFEST_PATH);
  const chunks = Array.isArray(manifest.chunks) ? manifest.chunks : [];

  return chunks.map((chunk) => ({
    key: chunk.packageKey,
    name: `Iconify Metadata ${String(chunk.chunkId || '').toUpperCase()}`,
    provider: 'iconify',
    licenseKey: 'apache-2.0',
  }));
}

function loadIconifyIcons() {
  const manifest = readJson(ICONIFY_RELEASE_MANIFEST_PATH);
  const chunks = Array.isArray(manifest.chunks) ? manifest.chunks : [];
  const allIcons = [];

  for (const chunk of chunks) {
    const chunkPath = path.join(ICONIFY_METADATA_CHUNKS_DIR, `${chunk.chunkId}.json`);
    allIcons.push(...readIconifyChunkData(chunkPath, chunk.packageKey));
  }

  return allIcons;
}

function groupCounts(rows, keyField) {
  const map = new Map();
  for (const row of rows) {
    const key = `${row.facetKey}::${row[keyField]}`;
    map.set(key, (map.get(key) || 0) + 1);
  }

  return Array.from(map.entries())
    .map(([compositeKey, total]) => {
      const [facetKey, facetValue] = compositeKey.split('::');
      return { facetKey, facetValue, total };
    })
    .sort((left, right) => {
      if (left.facetKey !== right.facetKey) return left.facetKey.localeCompare(right.facetKey);
      return left.facetValue.localeCompare(right.facetValue);
    });
}

function uniqueIconsById(icons) {
  const seen = new Set();
  const rows = [];

  for (const icon of icons) {
    if (!icon?.id || seen.has(icon.id)) continue;
    seen.add(icon.id);
    rows.push(icon);
  }

  return rows;
}

export function buildFacetSnapshot() {
  const baseIcons = readIconsData(DATA_JS_PATH);
  const packagesPayload = readJson(PACKAGES_JSON_PATH);
  const basePackages = packagesPayload.packages || [];
  const iconifyIcons = loadIconifyIcons();
  const iconifyPackages = buildIconifyPackages();

  const icons = uniqueIconsById([...baseIcons, ...iconifyIcons]);
  const packages = [...basePackages, ...iconifyPackages];
  const packageNameByKey = new Map(packages.map((pkg) => [pkg.key, pkg.name]));
  const enrichedIcons = icons.map((icon) => ({
    ...icon,
    packageName: icon.packageName || packageNameByKey.get(icon.sourcePackageKey) || null,
  }));

  const iconFacetRows = enrichedIcons.flatMap((icon) => extractIconFacetRows(icon));
  const packageFacetRows = extractPackageFacetRows(packages);

  const summary = {
    icons: enrichedIcons.length,
    packages: packages.length,
    facetDefinitions: FACET_DEFINITIONS.length,
    iconFacetRows: iconFacetRows.length,
    packageFacetRows: packageFacetRows.length,
    iconFacetCounts: groupCounts(iconFacetRows, 'facetValue'),
    packageFacetCounts: groupCounts(packageFacetRows, 'facetValue'),
  };

  return {
    facetDefinitions: FACET_DEFINITIONS,
    iconFacetRows,
    packageFacetRows,
    summary,
  };
}

function writeFacetSnapshot(snapshot) {
  const {
    facetDefinitions,
    iconFacetRows,
    packageFacetRows,
    summary,
  } = snapshot;

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUTPUT_DIR, 'facet-definitions.json'), JSON.stringify(facetDefinitions, null, 2));
  fs.writeFileSync(path.join(OUTPUT_DIR, 'icon-facets.json'), JSON.stringify(iconFacetRows, null, 2));
  fs.writeFileSync(path.join(OUTPUT_DIR, 'package-facets.json'), JSON.stringify(packageFacetRows, null, 2));
  fs.writeFileSync(path.join(OUTPUT_DIR, 'facet-summary.json'), JSON.stringify(summary, null, 2));
}

function main() {
  const snapshot = buildFacetSnapshot();
  writeFacetSnapshot(snapshot);
  const { summary } = snapshot;

  process.stdout.write(
    [
      `Generated facet snapshot in: ${OUTPUT_DIR}`,
      `Icons: ${summary.icons}`,
      `Packages: ${summary.packages}`,
      `Facet definitions: ${summary.facetDefinitions}`,
      `Icon facet rows: ${summary.iconFacetRows}`,
      `Package facet rows: ${summary.packageFacetRows}`,
    ].join('\n') + '\n'
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main();
}
