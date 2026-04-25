#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFacetSnapshot } from './generate_facet_snapshot.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const OUTPUT_DIR = path.join(ROOT, 'data', 'homepage-browse');
const MANIFEST_PATH = path.join(OUTPUT_DIR, 'homepage-browse-manifest.json');
const SUMMARY_PATH = path.join(OUTPUT_DIR, 'homepage-browse-summary.json');

const HERO_QUICK_LINKS = [
  {
    key: 'browse-topics',
    label: 'Browse Topics',
    description: 'Explore common icon use cases',
    target: { type: 'homepage-section', value: 'popularTopics' },
  },
  {
    key: 'browse-styles',
    label: 'Browse Styles',
    description: 'Compare icon looks and visual families',
    target: { type: 'homepage-section', value: 'styles' },
  },
  {
    key: 'browse-collections',
    label: 'Browse Collections',
    description: 'Jump into major icon libraries',
    target: { type: 'homepage-section', value: 'collections' },
  },
  {
    key: 'explore-interface-icons',
    label: 'Explore Interface Icons',
    description: 'Start with the largest icon category',
    target: { type: 'facet', facetKey: 'category', facetValue: 'UI Actions' },
  },
];

const TOPIC_DEFINITIONS = [
  {
    key: 'messaging',
    label: 'Messaging',
    description: 'Chat, mail, notifications, and communication',
    seeds: {
      tag: ['Chat', 'Mail', 'Message', 'Notification', 'Email'],
      collection_category: ['Communicate'],
    },
  },
  {
    key: 'files-and-folders',
    label: 'Files & Folders',
    description: 'Documents, folders, uploads, and storage',
    seeds: {
      tag: ['File', 'Files', 'Folder', 'Folders'],
      collection_category: ['File'],
    },
  },
  {
    key: 'editing',
    label: 'Editing',
    description: 'Edit, crop, draw, and create actions',
    seeds: {
      tag: ['Edit', 'Editing', 'Editor', 'Crop', 'Pencil'],
      collection_category: ['Edit', 'Editing'],
    },
  },
  {
    key: 'arrows-and-navigation',
    label: 'Arrows & Navigation',
    description: 'Direction, movement, and navigation cues',
    seeds: {
      tag: ['Arrow', 'Arrows', 'Navigation'],
      collection_category: ['Arrows', 'Navigation'],
    },
  },
  {
    key: 'people-and-profiles',
    label: 'People & Profiles',
    description: 'Users, profiles, and human-related symbols',
    seeds: {
      tag: ['Person', 'People', 'User', 'Users', 'Profile'],
      collection_category: ['People', 'Person', 'User', 'Users'],
    },
  },
  {
    key: 'security',
    label: 'Security',
    description: 'Locks, shields, privacy, and protection',
    seeds: {
      tag: ['Lock', 'Shield', 'Security', 'Password'],
      collection_category: ['Security'],
    },
  },
  {
    key: 'shopping',
    label: 'Shopping',
    description: 'Carts, stores, and commerce actions',
    seeds: {
      tag: ['Shopping', 'Cart', 'Store', 'Shop'],
      collection_category: ['Shopping'],
    },
  },
  {
    key: 'travel-and-maps',
    label: 'Travel & Maps',
    description: 'Travel, transport, and location browsing',
    seeds: {
      tag: ['Travel', 'Transit', 'Maps', 'Map'],
      collection_category: ['Travel', 'Transit', 'Maps'],
    },
  },
  {
    key: 'weather',
    label: 'Weather',
    description: 'Climate, sky, and forecast-related icons',
    seeds: {
      tag: ['Weather', 'Cloud', 'Sun', 'Rain'],
      collection_category: ['Weather', 'Cloud'],
    },
  },
  {
    key: 'health-and-medical',
    label: 'Health & Medical',
    description: 'Health, medicine, and care-related symbols',
    seeds: {
      tag: ['Health', 'Medical', 'Healthcare', 'Health & Medical'],
      collection_category: ['Health', 'Medical'],
    },
  },
  {
    key: 'business-and-finance',
    label: 'Business & Finance',
    description: 'Business, money, and finance workflows',
    seeds: {
      tag: ['Business', 'Finance', 'Credit', 'Credit Card'],
      collection_category: ['Business', 'Finance'],
    },
  },
  {
    key: 'social',
    label: 'Social',
    description: 'Social channels, networks, and sharing flows',
    seeds: {
      tag: ['Social', 'Social Media'],
      collection_category: ['Social'],
    },
  },
];

const STYLE_ORDER = [
  'Outline',
  'Filled',
  'Multicolor',
  'Duotone',
  'Rounded',
  'Sharp',
  'Rectangular',
];

const FEATURED_COLLECTIONS = [
  'Fluent',
  'Material Symbols',
  'Material Symbols Light',
  'Ph',
  'Hugeicons',
  'Boxicons',
  'Noto',
  'Simple Icons',
  'Carbon',
  'Icon Park',
];

const CORE_CATEGORY_DEFINITIONS = [
  { key: 'interface-icons', label: 'Interface Icons', facetValue: 'UI Actions' },
  { key: 'brand-logos', label: 'Brand Logos', facetValue: 'Brand Logos' },
  { key: 'flags', label: 'Flags', facetValue: 'Flags' },
];

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function buildFacetCountMap(rows = []) {
  const map = new Map();
  for (const row of rows) {
    map.set(`${row.facetKey}::${row.facetValue}`, row.total);
  }
  return map;
}

function buildFacetIconIndex(rows = []) {
  const byFacet = new Map();

  for (const row of rows) {
    if (!byFacet.has(row.facetKey)) {
      byFacet.set(row.facetKey, new Map());
    }

    const facetMap = byFacet.get(row.facetKey);
    if (!facetMap.has(row.facetValue)) {
      facetMap.set(row.facetValue, new Set());
    }

    facetMap.get(row.facetValue).add(row.iconId);
  }

  return byFacet;
}

function getFacetIconIds(index, facetKey, facetValue) {
  return index.get(facetKey)?.get(facetValue) || new Set();
}

function getFacetCount(countMap, facetKey, facetValue) {
  return countMap.get(`${facetKey}::${facetValue}`) || 0;
}

function selectPreviewIconIds(iconIds) {
  return Array.from(iconIds).sort((left, right) => left.localeCompare(right)).slice(0, 4);
}

function buildTopicCard(index, definition) {
  const iconIds = new Set();
  const sourceSignals = [];

  for (const [facetKey, seedValues] of Object.entries(definition.seeds)) {
    const matchedSeedValues = [];
    for (const seedValue of seedValues) {
      const facetIconIds = getFacetIconIds(index, facetKey, seedValue);
      if (!facetIconIds.size) continue;
      matchedSeedValues.push(seedValue);
      for (const iconId of facetIconIds) {
        iconIds.add(iconId);
      }
    }

    if (matchedSeedValues.length) {
      sourceSignals.push({
        facetKey,
        seedValues: matchedSeedValues,
      });
    }
  }

  return {
    key: definition.key,
    label: definition.label,
    description: definition.description,
    iconCount: iconIds.size,
    previewIconIds: selectPreviewIconIds(iconIds),
    routing: {
      type: 'topic',
      value: definition.key,
    },
    sourceSignals,
  };
}

function buildFacetCard(index, countMap, facetKey, facetValue, key, label) {
  const iconIds = getFacetIconIds(index, facetKey, facetValue);

  return {
    key,
    label,
    iconCount: getFacetCount(countMap, facetKey, facetValue),
    previewIconIds: selectPreviewIconIds(iconIds),
    routing: {
      type: 'facet',
      facetKey,
      facetValue,
    },
  };
}

function buildHomepageBrowseManifest() {
  const snapshot = buildFacetSnapshot();
  const facetCountMap = buildFacetCountMap(snapshot.summary.iconFacetCounts);
  const facetIconIndex = buildFacetIconIndex(snapshot.iconFacetRows);

  const popularTopics = TOPIC_DEFINITIONS
    .map((definition) => buildTopicCard(facetIconIndex, definition))
    .filter((topic) => topic.iconCount > 0)
    .sort((left, right) => right.iconCount - left.iconCount || left.label.localeCompare(right.label));

  const styles = STYLE_ORDER
    .map((style) => buildFacetCard(facetIconIndex, facetCountMap, 'style', style, style.toLowerCase(), style))
    .filter((style) => style.iconCount > 0);

  const collections = FEATURED_COLLECTIONS
    .map((collection) => buildFacetCard(facetIconIndex, facetCountMap, 'collection', collection, collection.toLowerCase().replace(/\s+/g, '-'), collection))
    .filter((collection) => collection.iconCount > 0)
    .sort((left, right) => right.iconCount - left.iconCount || left.label.localeCompare(right.label));

  const coreCategories = CORE_CATEGORY_DEFINITIONS
    .map((definition) => buildFacetCard(facetIconIndex, facetCountMap, 'category', definition.facetValue, definition.key, definition.label))
    .filter((category) => category.iconCount > 0);

  const manifest = {
    version: '2026-04-23',
    generatedAt: new Date().toISOString(),
    source: {
      icons: snapshot.summary.icons,
      facetDefinitions: snapshot.summary.facetDefinitions,
      iconFacets: snapshot.summary.iconFacetRows,
      mode: 'precomputed',
    },
    heroQuickLinks: HERO_QUICK_LINKS,
    popularTopics,
    styles,
    collections,
    coreCategories,
  };

  const summary = {
    generatedAt: manifest.generatedAt,
    source: manifest.source,
    sections: {
      heroQuickLinks: manifest.heroQuickLinks.length,
      popularTopics: manifest.popularTopics.map(({ key, label, iconCount }) => ({ key, label, iconCount })),
      styles: manifest.styles.map(({ key, label, iconCount }) => ({ key, label, iconCount })),
      collections: manifest.collections.map(({ key, label, iconCount }) => ({ key, label, iconCount })),
      coreCategories: manifest.coreCategories.map(({ key, label, iconCount }) => ({ key, label, iconCount })),
    },
  };

  return { manifest, summary };
}

function writeOutputs({ manifest, summary }) {
  ensureDir(OUTPUT_DIR);
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));
  fs.writeFileSync(SUMMARY_PATH, JSON.stringify(summary, null, 2));
}

function main() {
  const payload = buildHomepageBrowseManifest();
  writeOutputs(payload);

  process.stdout.write(
    [
      `Generated homepage browse manifest in: ${OUTPUT_DIR}`,
      `Topics: ${payload.manifest.popularTopics.length}`,
      `Styles: ${payload.manifest.styles.length}`,
      `Collections: ${payload.manifest.collections.length}`,
      `Core categories: ${payload.manifest.coreCategories.length}`,
    ].join('\n') + '\n'
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main();
}

export { buildHomepageBrowseManifest };
