#!/usr/bin/env node

export const FACET_DEFINITIONS = [
  { key: 'category', label: 'Category', type: 'core', scope: 'icon', isFilterable: true, isSearchable: true, sortOrder: 10 },
  { key: 'style', label: 'Style', type: 'core', scope: 'icon', isFilterable: true, isSearchable: true, sortOrder: 20 },
  { key: 'color_mode', label: 'Color Mode', type: 'core', scope: 'icon', isFilterable: true, isSearchable: true, sortOrder: 30 },
  { key: 'format', label: 'Format', type: 'core', scope: 'icon', isFilterable: true, isSearchable: true, sortOrder: 40 },
  { key: 'package', label: 'Package', type: 'source', scope: 'icon', isFilterable: true, isSearchable: true, sortOrder: 50 },
  { key: 'provider', label: 'Provider', type: 'source', scope: 'icon', isFilterable: true, isSearchable: true, sortOrder: 60 },
  { key: 'license', label: 'License', type: 'source', scope: 'package', isFilterable: true, isSearchable: true, sortOrder: 70 },
  { key: 'collection', label: 'Collection', type: 'collection', scope: 'icon', isFilterable: true, isSearchable: true, sortOrder: 80 },
  { key: 'collection_category', label: 'Collection Category', type: 'collection', scope: 'icon', isFilterable: false, isSearchable: true, sortOrder: 90 },
  { key: 'tag', label: 'Tag', type: 'semantic', scope: 'icon', isFilterable: false, isSearchable: true, sortOrder: 100 },
  { key: 'alias', label: 'Alias', type: 'semantic', scope: 'icon', isFilterable: false, isSearchable: true, sortOrder: 110 },
];

const TITLE_CASE_OVERRIDES = new Map([
  ['ui', 'UI'],
  ['svg', 'SVG'],
  ['png', 'PNG'],
  ['webp', 'WEBP'],
  ['xml', 'XML'],
  ['api', 'API'],
  ['mdi', 'MDI'],
]);

const VALUE_OVERRIDES = new Map([
  ['brand logos', 'Brand Logos'],
  ['ui actions', 'UI Actions'],
  ['brand color', 'Brand Color'],
  ['monochrome', 'Monochrome'],
  ['multicolor', 'Multicolor'],
  ['duotone', 'Duotone'],
  ['outline', 'Outline'],
  ['filled', 'Filled'],
  ['rounded', 'Rounded'],
  ['sharp', 'Sharp'],
  ['rectangular', 'Rectangular'],
  ['flags', 'Flags'],
]);

function normalizeWhitespace(value) {
  return String(value || '')
    .replace(/[_:]+/g, ' ')
    .replace(/[-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function titleCaseToken(token) {
  const normalized = String(token || '').trim().toLowerCase();
  if (!normalized) return '';
  if (TITLE_CASE_OVERRIDES.has(normalized)) return TITLE_CASE_OVERRIDES.get(normalized);
  if (/^\d+[a-z]$/i.test(token)) {
    return token.slice(0, -1) + token.slice(-1).toUpperCase();
  }
  if (/^\d+$/.test(token)) return token;
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

export function normalizeFacetValue(facetKey, value) {
  const compact = normalizeWhitespace(value);
  if (!compact) return null;

  if (facetKey === 'format') {
    return compact.toLowerCase();
  }

  const overrideKey = compact.toLowerCase();
  if (VALUE_OVERRIDES.has(overrideKey)) {
    return VALUE_OVERRIDES.get(overrideKey);
  }

  return compact
    .split(' ')
    .map(titleCaseToken)
    .filter(Boolean)
    .join(' ');
}

export function buildCollectionValue(icon) {
  const routeKey = String(icon?.routeKey || '').trim();
  if (!routeKey.includes(':')) return null;
  const [prefix] = routeKey.split(':');
  return normalizeFacetValue('collection', prefix);
}

export function uniqueFacetEntries(entries) {
  const seen = new Set();
  const rows = [];

  for (const entry of entries) {
    if (!entry?.facetKey || !entry?.facetValue) continue;
    const key = `${entry.iconId || entry.packageKey || ''}::${entry.facetKey}::${entry.facetValue}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(entry);
  }

  return rows;
}

export function extractIconFacetRows(icon) {
  const rows = [];
  const pushIconFacet = (facetKey, rawValue) => {
    const facetValue = normalizeFacetValue(facetKey, rawValue);
    if (!facetValue) return;
    rows.push({
      iconId: icon.id,
      facetKey,
      facetValue,
    });
  };

  pushIconFacet('category', icon.category);
  pushIconFacet('style', icon.style);
  pushIconFacet('color_mode', icon.colorMode);
  pushIconFacet('package', icon.packageName || icon.sourcePackageKey);
  pushIconFacet('provider', icon.provider);

  Object.entries(icon.formats || {}).forEach(([format, available]) => {
    if (available) pushIconFacet('format', format);
  });

  const collection = buildCollectionValue(icon);
  if (collection) {
    rows.push({
      iconId: icon.id,
      facetKey: 'collection',
      facetValue: collection,
    });
  }

  for (const collectionCategory of icon.collectionCategories || []) {
    const facetValue = normalizeFacetValue('collection_category', collectionCategory);
    if (!facetValue) continue;
    rows.push({
      iconId: icon.id,
      facetKey: 'collection_category',
      facetValue,
    });
  }

  for (const tag of icon.tags || []) {
    const facetValue = normalizeFacetValue('tag', tag);
    if (!facetValue) continue;
    rows.push({
      iconId: icon.id,
      facetKey: 'tag',
      facetValue,
    });
  }

  for (const alias of icon.aliases || []) {
    const facetValue = normalizeFacetValue('alias', alias);
    if (!facetValue) continue;
    rows.push({
      iconId: icon.id,
      facetKey: 'alias',
      facetValue,
    });
  }

  return uniqueFacetEntries(rows);
}

export function extractPackageFacetRows(packages = []) {
  const rows = [];

  for (const pkg of packages) {
    const licenseValue = normalizeFacetValue('license', pkg.licenseKey);
    if (licenseValue) {
      rows.push({
        packageKey: pkg.key,
        facetKey: 'license',
        facetValue: licenseValue,
      });
    }

    const providerValue = normalizeFacetValue('provider', pkg.provider);
    if (providerValue) {
      rows.push({
        packageKey: pkg.key,
        facetKey: 'provider',
        facetValue: providerValue,
      });
    }
  }

  return uniqueFacetEntries(rows);
}
