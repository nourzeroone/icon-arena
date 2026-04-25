#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const TMP_HOMARR_DIR = path.join(ROOT, 'tmp-upstream');
const HOMARR_METADATA_PATH = path.join(TMP_HOMARR_DIR, 'metadata.json');
const HOMARR_TREE_PATH = path.join(TMP_HOMARR_DIR, 'tree.json');

const TMP_FEATHER_DIR = path.join(ROOT, 'tmp-feather');
const FEATHER_ICONS_API_PATH = path.join(TMP_FEATHER_DIR, 'icons-api.json');
const FEATHER_TAGS_PATH = path.join(TMP_FEATHER_DIR, 'tags.json');

const TMP_FLAG_ICONS_DIR = path.join(ROOT, 'tmp-flag-icons');
const FLAG_ICONS_COUNTRY_PATH = path.join(TMP_FLAG_ICONS_DIR, 'country.json');
const FLAG_ICONS_4X3_API_PATH = path.join(TMP_FLAG_ICONS_DIR, 'flags-4x3-api.json');

const TMP_BOOTSTRAP_ICONS_DIR = path.join(ROOT, 'tmp-bootstrap-icons');
const BOOTSTRAP_ICONS_TREE_PATH = path.join(TMP_BOOTSTRAP_ICONS_DIR, 'tree-main.json');

const TMP_TABLER_ICONS_DIR = path.join(ROOT, 'tmp-tabler-icons');
const TABLER_TREE_PATH = path.join(TMP_TABLER_ICONS_DIR, 'tree-main.json');
const TABLER_ALIASES_PATH = path.join(TMP_TABLER_ICONS_DIR, 'aliases.json');

const TMP_MATERIAL_DESIGN_SVG_DIR = path.join(ROOT, 'tmp-material-design-svg');
const MATERIAL_DESIGN_TREE_PATH = path.join(TMP_MATERIAL_DESIGN_SVG_DIR, 'tree-master.json');
const MATERIAL_DESIGN_META_PATH = path.join(TMP_MATERIAL_DESIGN_SVG_DIR, 'meta.json');

const TMP_GOOGLE_MATERIAL_ICONS_DIR = path.join(ROOT, 'tmp-material-design-icons');
const GOOGLE_MATERIAL_ICONS_SRC_DIR = path.join(TMP_GOOGLE_MATERIAL_ICONS_DIR, 'src');

const OUTPUT_PATH = path.join(ROOT, 'js', 'data.js');
const PUBLIC_OUTPUT_PATH = path.join(ROOT, 'public', 'js', 'data.js');

const EXCLUDED_HOMARR_ROUTE_KEYS = new Set([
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

const BLOCKED_FLAG_CODES = new Set([
  'af', 'ai', 'aq', 'as', 'aw', 'ax', 'bl', 'bm', 'bq', 'bv', 'cc',
  'ck', 'cp', 'cw', 'cx', 'dg', 'eh', 'eu', 'fk', 'fo', 'gf', 'gg',
  'gi', 'gl', 'gp', 'gs', 'gu', 'hk', 'hm', 'ic', 'il', 'im', 'io',
  'ir', 'je', 'kp', 'ky', 'mf', 'mo', 'mp', 'mq', 'ms', 'nc', 'nf',
  'nu', 'pf', 'pm', 'pn', 'pr', 're', 'sh', 'sj', 'sx', 'tc', 'tf',
  'tk', 'tw', 'um', 'un', 'va', 'vg', 'vi', 'wf', 'xk', 'yt',
]);

const EXCLUDED_TABLER_ROUTE_KEYS = new Set([
  'zodiac-virgo',
  'zodiac-capricorn',
  'xxx',
  'zodiac-scorpio',
  'pray',
  'rating-12-plus',
  'rating-14-plus',
  'rating-16-plus',
  'rating-18-plus',
  'rating-21-plus',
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

function buildHomarrIcons() {
  const metadata = readJson(HOMARR_METADATA_PATH);
  const tree = readJson(HOMARR_TREE_PATH);
  const routeIndex = buildRouteIndex(tree);

  return [...routeIndex.entries()]
    .filter(([, availability]) => availability.svg || availability.png || availability.webp)
    .filter(([routeKey]) => !EXCLUDED_HOMARR_ROUTE_KEYS.has(routeKey))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([routeKey, availability]) => {
      const metadataEntry = metadata[routeKey];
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
    });
}

function normalizeFeatherIconsApi(payload) {
  if (Array.isArray(payload)) return payload;
  if (payload && Array.isArray(payload.value)) return payload.value;
  return [];
}

function buildFeatherIcons() {
  const iconsApiPayload = readJson(FEATHER_ICONS_API_PATH);
  const tagsPayload = readJson(FEATHER_TAGS_PATH);
  const iconFiles = normalizeFeatherIconsApi(iconsApiPayload);

  return iconFiles
    .filter((entry) => entry?.type === 'file' && String(entry.name || '').toLowerCase().endsWith('.svg'))
    .map((entry) => String(entry.name).replace(/\.svg$/i, ''))
    .sort((a, b) => a.localeCompare(b))
    .map((routeKey) => {
      const officialTags = uniqueStrings(tagsPayload?.[routeKey] || []);
      const routeTags = routeKey.split(/[-_]+/).map(normalizeTag).filter(Boolean);
      const tags = uniqueStrings([...routeTags, ...officialTags.map(normalizeTag), normalizeTag(routeKey)]);

      return {
        id: `feather-${routeKey}`,
        name: humanizeRouteKey(routeKey),
        category: 'UI Actions',
        style: 'Outline',
        sourceSet: 'feather-main',
        sourcePackageKey: 'feather-main',
        provider: 'feather',
        resolverKey: 'feather-gh-main',
        licenseKey: 'mit',
        routeKey,
        colorMode: 'Monochrome',
        format: ['SVG'],
        formats: {
          svg: true,
          png: false,
          webp: false,
          xml: false,
        },
        aliases: [],
        tags,
      };
    });
}

function normalizeFlagIconsApi(payload) {
  if (Array.isArray(payload)) return payload;
  if (payload && Array.isArray(payload.value)) return payload.value;
  return [];
}

function buildFlagIcons() {
  const countriesPayload = readJson(FLAG_ICONS_COUNTRY_PATH);
  const flagsApiPayload = readJson(FLAG_ICONS_4X3_API_PATH);
  const countryEntries = Array.isArray(countriesPayload) ? countriesPayload : [];
  const flagFiles = normalizeFlagIconsApi(flagsApiPayload);
  const availableRouteKeys = new Set(
    flagFiles
      .filter((entry) => entry?.type === 'file' && String(entry.name || '').toLowerCase().endsWith('.svg'))
      .map((entry) => String(entry.name).replace(/\.svg$/i, '').trim().toLowerCase())
      .filter(Boolean)
  );

  return countryEntries
    .filter((entry) => entry && typeof entry === 'object')
    .map((entry) => ({
      code: String(entry.code || '').trim().toLowerCase(),
      name: String(entry.name || '').trim(),
      continent: String(entry.continent || '').trim(),
      capital: String(entry.capital || '').trim(),
      iso: entry.iso !== false,
    }))
    .filter((entry) => entry.code && entry.name)
    .filter((entry) => !BLOCKED_FLAG_CODES.has(entry.code))
    .filter((entry) => availableRouteKeys.has(entry.code))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((entry) => {
      const tags = uniqueStrings([
        normalizeTag(entry.name),
        normalizeTag(entry.code),
        normalizeTag(entry.continent),
        normalizeTag(entry.capital),
        'flag',
        'country flag',
        '4x3',
      ]);

      return {
        id: `flag-${entry.code}`,
        name: entry.name,
        category: 'Flags',
        style: 'Rectangular',
        sourceSet: 'flag-icons-main',
        sourcePackageKey: 'flag-icons-main',
        provider: 'flags',
        resolverKey: 'flag-icons-gh-main',
        licenseKey: 'mit',
        routeKey: entry.code,
        colorMode: 'Multicolor',
        format: ['SVG'],
        formats: {
          svg: true,
          png: false,
          webp: false,
          xml: false,
        },
        aliases: [entry.code.toUpperCase()],
        tags,
      };
    });
}

function normalizeBootstrapIconsTree(payload) {
  if (payload && Array.isArray(payload.tree)) return payload.tree;
  return [];
}

function buildBootstrapIcons() {
  const treePayload = readJson(BOOTSTRAP_ICONS_TREE_PATH);
  const entries = normalizeBootstrapIconsTree(treePayload);

  return entries
    .filter((entry) => entry?.type === 'blob' && /^icons\/.*\.svg$/i.test(String(entry.path || '')))
    .map((entry) => String(entry.path).replace(/^icons\//i, '').replace(/\.svg$/i, ''))
    .sort((a, b) => a.localeCompare(b))
    .map((routeKey) => {
      const routeTags = routeKey.split(/[-_]+/).map(normalizeTag).filter(Boolean);
      const tags = uniqueStrings([...routeTags, normalizeTag(routeKey), 'bootstrap', 'icon']);

      return {
        id: `bootstrap-${routeKey}`,
        name: humanizeRouteKey(routeKey),
        category: 'UI Actions',
        style: 'Outline',
        sourceSet: 'bootstrap-icons-main',
        sourcePackageKey: 'bootstrap-icons-main',
        provider: 'bootstrap-icons',
        resolverKey: 'bootstrap-icons-gh-main',
        licenseKey: 'mit',
        routeKey,
        colorMode: 'Monochrome',
        format: ['SVG'],
        formats: {
          svg: true,
          png: false,
          webp: false,
          xml: false,
        },
        aliases: [],
        tags,
      };
    });
}

function buildTablerIcons() {
  const aliasesPayload = fs.existsSync(TABLER_ALIASES_PATH) ? readJson(TABLER_ALIASES_PATH) : {};
  const treePayload = readJson(TABLER_TREE_PATH);
  const treeEntries = Array.isArray(treePayload?.tree) ? treePayload.tree : [];
  const outlineAliases = aliasesPayload?.outline && typeof aliasesPayload.outline === 'object' ? aliasesPayload.outline : {};
  const filledAliases = aliasesPayload?.filled && typeof aliasesPayload.filled === 'object' ? aliasesPayload.filled : {};

  return ['outline', 'filled'].flatMap((styleKey) => {
    const aliasesMap = styleKey === 'filled' ? filledAliases : outlineAliases;
    const styleLabel = styleKey === 'filled' ? 'Filled' : 'Outline';
    const routeKeys = treeEntries
      .filter((entry) => entry?.type === 'blob' && new RegExp(`^icons/${styleKey}/.*\\.svg$`, 'i').test(String(entry.path || '')))
      .map((entry) => String(entry.path).replace(new RegExp(`^icons/${styleKey}/`, 'i'), '').replace(/\.svg$/i, ''));

    return routeKeys
      .filter((routeKey) => !EXCLUDED_TABLER_ROUTE_KEYS.has(routeKey))
      .sort((a, b) => a.localeCompare(b))
      .map((routeKey) => {
        const routeTags = routeKey.split(/[-_]+/).map(normalizeTag).filter(Boolean);
        const aliasTarget = aliasesMap?.[routeKey];
        const aliases = uniqueStrings(aliasTarget ? [String(aliasTarget)] : []);
        const tags = uniqueStrings([
          ...routeTags,
          ...aliases.map(normalizeTag),
          normalizeTag(routeKey),
          'tabler',
          'icon',
        ]);

        return {
          id: `tabler-${styleKey}-${routeKey}`,
          name: humanizeRouteKey(routeKey),
          category: 'UI Actions',
          style: styleLabel,
          sourceSet: 'tabler-icons-main',
          sourcePackageKey: 'tabler-icons-main',
          provider: 'tabler-icons',
          resolverKey: 'tabler-icons-gh-main',
          licenseKey: 'mit',
          routeKey: `${styleKey}/${routeKey}`,
          colorMode: 'Monochrome',
          format: ['SVG'],
          formats: {
            svg: true,
            png: false,
            webp: false,
            xml: false,
          },
          aliases,
          tags,
        };
      });
  });
}

function buildMaterialDesignIcons() {
  const treePayload = readJson(MATERIAL_DESIGN_TREE_PATH);
  const metaPayload = readJson(MATERIAL_DESIGN_META_PATH);
  const treeEntries = Array.isArray(treePayload?.tree) ? treePayload.tree : [];
  const metaEntries = Array.isArray(metaPayload) ? metaPayload : [];
  const availableRouteKeys = new Set(
    treeEntries
      .filter((entry) => entry?.type === 'blob' && /^svg\/.*\.svg$/i.test(String(entry.path || '')))
      .map((entry) => String(entry.path).replace(/^svg\//i, '').replace(/\.svg$/i, ''))
  );

  return metaEntries
    .filter((entry) => entry && typeof entry === 'object')
    .filter((entry) => {
      const routeKey = String(entry.name || '').trim();
      return routeKey && availableRouteKeys.has(routeKey);
    })
    .sort((a, b) => String(a.name).localeCompare(String(b.name)))
    .map((entry) => {
      const routeKey = String(entry.name).trim();
      const aliases = uniqueStrings(Array.isArray(entry.aliases) ? entry.aliases : []);
      const tagValues = Array.isArray(entry.tags) ? entry.tags : [];
      const routeTags = routeKey.split(/[-_]+/).map(normalizeTag).filter(Boolean);
      const metaTags = tagValues
        .flatMap((tag) => String(tag || '').split('/'))
        .map(normalizeTag)
        .filter(Boolean);
      const tags = uniqueStrings([
        ...routeTags,
        ...metaTags,
        ...aliases.map(normalizeTag),
        normalizeTag(routeKey),
        'material design',
        'mdi',
        'icon',
      ]);

      return {
        id: `mdi-${routeKey}`,
        name: humanizeRouteKey(routeKey),
        category: 'UI Actions',
        style: 'Filled',
        sourceSet: 'material-design-svg-main',
        sourcePackageKey: 'material-design-svg-main',
        provider: 'mdi',
        resolverKey: 'material-design-svg-gh-master',
        licenseKey: 'apache-2.0',
        routeKey,
        colorMode: 'Monochrome',
        format: ['SVG'],
        formats: {
          svg: true,
          png: false,
          webp: false,
          xml: false,
        },
        aliases,
        tags,
      };
    });
}

function mapGoogleMaterialStyle(styleFamily) {
  switch (styleFamily) {
    case 'materialicons':
      return 'Filled';
    case 'materialiconsoutlined':
      return 'Outline';
    case 'materialiconsround':
      return 'Rounded';
    case 'materialiconssharp':
      return 'Sharp';
    case 'materialiconstwotone':
      return 'Duotone';
    default:
      return null;
  }
}

function buildGoogleMaterialIcons() {
  if (!fs.existsSync(GOOGLE_MATERIAL_ICONS_SRC_DIR)) {
    return [];
  }

  const categoryEntries = fs
    .readdirSync(GOOGLE_MATERIAL_ICONS_SRC_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  const icons = [];

  for (const categoryDir of categoryEntries) {
    const categoryPath = path.join(GOOGLE_MATERIAL_ICONS_SRC_DIR, categoryDir);
    const iconEntries = fs
      .readdirSync(categoryPath, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b));

    for (const iconDir of iconEntries) {
      const iconPath = path.join(categoryPath, iconDir);
      const styleEntries = fs
        .readdirSync(iconPath, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort((a, b) => a.localeCompare(b));

      for (const styleDir of styleEntries) {
        const styleLabel = mapGoogleMaterialStyle(styleDir);
        if (!styleLabel) continue;

        const svgPath = path.join(iconPath, styleDir, '24px.svg');
        if (!fs.existsSync(svgPath)) continue;

        const routeKey = `${categoryDir}/${iconDir}/${styleDir}/24px`;
        const routeTags = iconDir.split(/[-_]+/).map(normalizeTag).filter(Boolean);
        const categoryTags = categoryDir.split(/[-_]+/).map(normalizeTag).filter(Boolean);
        const styleTags = [normalizeTag(styleLabel), normalizeTag(styleDir)];
        const tags = uniqueStrings([
          ...routeTags,
          ...categoryTags,
          ...styleTags,
          normalizeTag(iconDir),
          'material design',
          'google',
          'icon',
        ]);

        icons.push({
          id: `gmi-${categoryDir}-${iconDir}-${styleDir}`,
          name: humanizeRouteKey(iconDir),
          category: 'UI Actions',
          style: styleLabel,
          sourceSet: 'google-material-icons',
          sourcePackageKey: 'google-material-icons',
          provider: 'google-material-icons',
          resolverKey: 'google-material-icons-gh-4.0.0',
          licenseKey: 'apache-2.0',
          routeKey,
          colorMode: 'Monochrome',
          format: ['SVG'],
          formats: {
            svg: true,
            png: false,
            webp: false,
            xml: false,
          },
          aliases: [],
          tags,
        });
      }
    }
  }

  return icons;
}

function main() {
  const icons = [
    ...buildHomarrIcons(),
    ...buildFeatherIcons(),
    ...buildFlagIcons(),
    ...buildBootstrapIcons(),
    ...buildTablerIcons(),
    ...buildMaterialDesignIcons(),
    ...buildGoogleMaterialIcons(),
  ];
  const payload = `const ICONS_DATA = ${JSON.stringify(icons, null, 2)};\n`;
  fs.writeFileSync(OUTPUT_PATH, payload, 'utf8');
  fs.writeFileSync(PUBLIC_OUTPUT_PATH, payload, 'utf8');

  const homarrCount = icons.filter((icon) => icon.sourcePackageKey === 'dashboard-icons-main').length;
  const featherCount = icons.filter((icon) => icon.sourcePackageKey === 'feather-main').length;
  const flagIconsCount = icons.filter((icon) => icon.sourcePackageKey === 'flag-icons-main').length;
  const bootstrapIconsCount = icons.filter((icon) => icon.sourcePackageKey === 'bootstrap-icons-main').length;
  const tablerIconsCount = icons.filter((icon) => icon.sourcePackageKey === 'tabler-icons-main').length;
  const materialDesignIconsCount = icons.filter((icon) => icon.sourcePackageKey === 'material-design-svg-main').length;
  const googleMaterialIconsCount = icons.filter((icon) => icon.sourcePackageKey === 'google-material-icons').length;

  process.stdout.write(
    [
      `Generated: ${OUTPUT_PATH}`,
      `Generated: ${PUBLIC_OUTPUT_PATH}`,
      `Icons: ${icons.length}`,
      `Homarr icons: ${homarrCount}`,
      `Feather icons: ${featherCount}`,
      `Flag icons: ${flagIconsCount}`,
      `Bootstrap icons: ${bootstrapIconsCount}`,
      `Tabler icons: ${tablerIconsCount}`,
      `Material Design icons: ${materialDesignIconsCount}`,
      `Google Material icons: ${googleMaterialIconsCount}`,
    ].join('\n') + '\n'
  );
}

main();
