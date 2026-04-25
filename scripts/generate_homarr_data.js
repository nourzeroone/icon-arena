#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const TMP_DIR = path.join(ROOT, 'tmp-upstream');
const METADATA_PATH = path.join(TMP_DIR, 'metadata.json');
const TREE_PATH = path.join(TMP_DIR, 'tree.json');
const OUTPUT_PATH = path.join(ROOT, 'js', 'data.js');
const PUBLIC_OUTPUT_PATH = path.join(ROOT, 'public', 'js', 'data.js');
const EXCLUDED_ROUTE_KEYS = new Set([
  '1337x',
  'deluge',
  'pirate-proxy',
  'qbittorrent',
  'rutorrent',
  'the-pirate-bay',
  'the-proxy-bay',
  'transmission',
  'vuetorrent',
]);

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
}

function uniqueStrings(values) {
  return [...new Set(values.filter(Boolean).map((value) => String(value).trim()).filter(Boolean))];
}

function normalizeTag(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function titleToken(token) {
  if (!token) return '';
  if (/^\d+[a-z]$/i.test(token)) {
    return token.slice(0, -1) + token.slice(-1).toUpperCase();
  }
  if (/^\d+$/.test(token)) return token;
  if (/^[a-z]{1,3}$/i.test(token) && token === token.toLowerCase()) {
    return token.toUpperCase();
  }
  return token.charAt(0).toUpperCase() + token.slice(1);
}

function humanizeRouteKey(routeKey) {
  const normalized = String(routeKey || '').replace(/[_]+/g, '-').trim();
  if (!normalized) return '';
  return normalized
    .split('-')
    .filter(Boolean)
    .map(titleToken)
    .join(' ');
}

function buildRouteIndex(tree) {
  const routeIndex = new Map();

  ['svg', 'png', 'webp'].forEach((format) => {
    const entries = Array.isArray(tree[format]) ? tree[format] : [];
    for (const fileName of entries) {
      const suffix = `.${format}`;
      if (!String(fileName).toLowerCase().endsWith(suffix)) continue;
      const routeKey = String(fileName).slice(0, -suffix.length);
      const record = routeIndex.get(routeKey) || { svg: false, png: false, webp: false };
      record[format] = true;
      routeIndex.set(routeKey, record);
    }
  });

  return routeIndex;
}

function buildIconRecord(routeKey, availability, metadataEntry) {
  const aliases = uniqueStrings(metadataEntry?.aliases || []);
  const categories = uniqueStrings(metadataEntry?.categories || []);
  const routeTags = routeKey
    .split(/[-_]+/)
    .map(normalizeTag)
    .filter(Boolean);
  const aliasTags = aliases.map(normalizeTag);
  const categoryTags = categories.map(normalizeTag);
  const tags = uniqueStrings([...routeTags, ...aliasTags, ...categoryTags, normalizeTag(routeKey)]);

  return {
    id: `db-${routeKey}`,
    name: humanizeRouteKey(routeKey),
    category: 'Brand Logos',
    style: 'Multicolor',
    sourceSet: 'dashboard-icons-main',
    sourcePackageKey: 'dashboard-icons-main',
    provider: 'db',
    resolverKey: 'dashboard-icons-gh-main',
    licenseKey: 'apache-2.0',
    routeKey,
    colorMode: 'Brand Color',
    format: [
      ...(availability.svg ? ['SVG'] : []),
      ...(availability.png ? ['PNG'] : []),
      ...(availability.webp ? ['WEBP'] : []),
    ],
    formats: {
      svg: availability.svg,
      png: availability.png,
      webp: availability.webp,
      xml: false,
    },
    aliases,
    tags,
  };
}

function main() {
  const metadata = readJson(METADATA_PATH);
  const tree = readJson(TREE_PATH);
  const routeIndex = buildRouteIndex(tree);

  const icons = [...routeIndex.entries()]
    .filter(([, availability]) => availability.svg || availability.png)
    .filter(([routeKey]) => !EXCLUDED_ROUTE_KEYS.has(routeKey))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([routeKey, availability]) => buildIconRecord(routeKey, availability, metadata[routeKey]));

  const payload = `const ICONS_DATA = ${JSON.stringify(icons, null, 2)};\n`;
  fs.writeFileSync(OUTPUT_PATH, payload, 'utf8');
  fs.writeFileSync(PUBLIC_OUTPUT_PATH, payload, 'utf8');

  process.stdout.write(
    [
      `Generated: ${OUTPUT_PATH}`,
      `Generated: ${PUBLIC_OUTPUT_PATH}`,
      `Icons: ${icons.length}`,
      `SVG available: ${icons.filter((icon) => icon.formats.svg).length}`,
      `PNG available: ${icons.filter((icon) => icon.formats.png).length}`,
    ].join('\n') + '\n'
  );
}

main();
