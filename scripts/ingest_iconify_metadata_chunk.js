#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const QUEUE_PATH = path.join(ROOT, 'data', 'iconify-ingest-queue.json');
const TMP_CHUNKS_DIR = path.join(ROOT, 'tmp-iconify', 'chunks');
const OUTPUT_DIR = path.join(ROOT, 'data', 'iconify-metadata-chunks');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function stableJson(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function normalizeString(value) {
  if (typeof value !== 'string') return null;
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

function titleToken(token) {
  if (!token) return '';
  const lower = token.toLowerCase();
  const knownAcronyms = new Set([
    'api',
    'css',
    'csv',
    'dns',
    'gpu',
    'html',
    'http',
    'https',
    'id',
    'ios',
    'ip',
    'json',
    'md',
    'os',
    'pdf',
    'php',
    'png',
    'rss',
    'sdk',
    'sms',
    'sql',
    'svg',
    'tv',
    'ui',
    'url',
    'usb',
    'ux',
    'xml',
  ]);
  if (/^\d+[a-z]$/i.test(token)) {
    return token.slice(0, -1) + token.slice(-1).toUpperCase();
  }
  if (/^\d+$/.test(token)) return token;
  if (knownAcronyms.has(lower)) {
    return lower.toUpperCase();
  }
  return token.charAt(0).toUpperCase() + token.slice(1);
}

function humanizeIconName(name) {
  return String(name || '')
    .split(/[-_]+/)
    .filter(Boolean)
    .map(titleToken)
    .join(' ');
}

function normalizeTag(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function uniqueStrings(values) {
  return [...new Set(values.filter(Boolean).map((value) => String(value).trim()).filter(Boolean))];
}

function inferArenaCategory(collection) {
  const label = `${collection.categoryLabel || ''}`.toLowerCase();
  if (label.includes('flags')) return 'Flags';
  if (label.includes('logos')) return 'Brand Logos';
  return 'UI Actions';
}

function inferColorMode(collection) {
  return collection.palette ? 'Multicolor' : 'Monochrome';
}

function inferStyle(collection) {
  const arenaCategory = inferArenaCategory(collection);
  if (arenaCategory === 'Flags') return 'Rectangular';
  if (arenaCategory === 'Brand Logos') return collection.palette ? 'Multicolor' : 'Outline';
  return collection.palette ? 'Multicolor' : 'Outline';
}

function buildIconEntries(collection, payload) {
  const uncategorized = Array.isArray(payload?.uncategorized) ? payload.uncategorized : [];
  const categoriesObject = payload && typeof payload.categories === 'object' && payload.categories ? payload.categories : {};
  const hidden = new Set(Array.isArray(payload?.hidden) ? payload.hidden : []);
  const aliasesObject = payload && typeof payload.aliases === 'object' && payload.aliases ? payload.aliases : {};
  const aliasPairs = Object.entries(aliasesObject)
    .filter(([alias, canonical]) => normalizeString(alias) && normalizeString(canonical));

  const aliasMap = new Map();
  for (const [alias, canonical] of aliasPairs) {
    const list = aliasMap.get(canonical) || [];
    list.push(alias);
    aliasMap.set(canonical, list);
  }

  const categoryMap = new Map();
  for (const [categoryName, iconNames] of Object.entries(categoriesObject)) {
    if (!Array.isArray(iconNames)) continue;
    for (const iconName of iconNames) {
      const list = categoryMap.get(iconName) || [];
      list.push(categoryName);
      categoryMap.set(iconName, list);
    }
  }

  const allIconNames = uniqueStrings([
    ...uncategorized,
    ...Array.from(categoryMap.keys()),
  ]);

  return allIconNames.map((iconName) => {
    const aliases = uniqueStrings(aliasMap.get(iconName) || []);
    const collectionCategories = uniqueStrings(categoryMap.get(iconName) || []);
    const routeTags = iconName.split(/[-_]+/).map(normalizeTag).filter(Boolean);
    const tags = uniqueStrings([
      ...routeTags,
      ...aliases.map(normalizeTag),
      ...collectionCategories.map(normalizeTag),
      normalizeTag(collection.prefix),
      normalizeTag(collection.name),
      normalizeTag(collection.categoryLabel),
    ]);

    return {
      id: `iconify-${collection.prefix}-${iconName}`,
      prefix: collection.prefix,
      collectionName: collection.name,
      iconName,
      displayName: humanizeIconName(iconName),
      aliases,
      collectionCategories,
      hidden: hidden.has(iconName),
      licenseSpdx: collection.licenseSpdx,
      palette: collection.palette,
      sourceUrl: collection.sourceUrl,
      apiCollectionUrl: collection.apiCollectionUrl,
      suggestedArenaCategory: inferArenaCategory(collection),
      suggestedStyle: inferStyle(collection),
      suggestedColorMode: inferColorMode(collection),
      formats: {
        svg: true,
        png: false,
        webp: false,
        xml: false,
      },
      tags,
    };
  });
}

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: {
      'Accept': 'application/json',
      'User-Agent': 'Icon-Arena-Collector/1.0',
    },
  });

  if (!response.ok) {
    throw new Error(`Request failed for ${url} with ${response.status}`);
  }

  return response.json();
}

async function main() {
  const requestedChunkId = process.argv[2] || 'iconify-001';
  const queue = readJson(QUEUE_PATH);
  const chunk = (Array.isArray(queue?.mirrorChunks) ? queue.mirrorChunks : []).find((entry) => entry.chunkId === requestedChunkId);

  if (!chunk) {
    throw new Error(`Mirror chunk not found: ${requestedChunkId}`);
  }

  const chunkTmpDir = path.join(TMP_CHUNKS_DIR, requestedChunkId, 'raw');
  ensureDir(chunkTmpDir);
  ensureDir(OUTPUT_DIR);

  const collections = [];
  const icons = [];

  for (const entry of chunk.entries) {
    const payload = await fetchJson(entry.apiCollectionUrl);
    const rawPath = path.join(chunkTmpDir, `${entry.prefix}.json`);
    fs.writeFileSync(rawPath, stableJson(payload), 'utf8');

    collections.push({
      ...entry,
      apiTotal: Number.isFinite(payload?.total) ? payload.total : null,
      apiTitle: normalizeString(payload?.title),
      apiPrefix: normalizeString(payload?.prefix),
      categoryBucketCount: payload?.categories && typeof payload.categories === 'object' ? Object.keys(payload.categories).length : 0,
      uncategorizedCount: Array.isArray(payload?.uncategorized) ? payload.uncategorized.length : 0,
      hiddenCount: Array.isArray(payload?.hidden) ? payload.hidden.length : 0,
      aliasCount: payload?.aliases && typeof payload.aliases === 'object' ? Object.keys(payload.aliases).length : 0,
      rawPath,
    });

    icons.push(...buildIconEntries(entry, payload));
  }

  const output = {
    version: queue.version,
    generatedAt: new Date().toISOString(),
    sourceRegistrySnapshotRef: queue.sourceRegistrySnapshotRef,
    chunkId: requestedChunkId,
    collectionCount: collections.length,
    totalIconsFromQueue: chunk.totalIcons,
    extractedIconCount: icons.length,
    collections,
    icons,
  };

  const outputPath = path.join(OUTPUT_DIR, `${requestedChunkId}.json`);
  fs.writeFileSync(outputPath, stableJson(output), 'utf8');

  console.log(`Chunk processed: ${requestedChunkId}`);
  console.log(`Collections fetched: ${collections.length}`);
  console.log(`Icons extracted: ${icons.length}`);
  console.log(`Output written to: ${outputPath}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
