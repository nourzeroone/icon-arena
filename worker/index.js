const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'geolocation=(), microphone=(), camera=()',
};

const BOOTSTRAP_CACHE_TTL = 60 * 60;
const SEARCH_CACHE_TTL = 60 * 60 * 24;
const PAGE_SIZE = 50;
const BOOTSTRAP_CACHE_VERSION = '2026-04-22-bootstrap-sources-1';
const SEARCH_CACHE_VERSION = '2026-04-23-collection-filter-1';

function buildAssetRequest(url, request) {
  return new Request(url.toString(), request);
}

function resolveCacheControl(pathname) {
  if (pathname === '/' || pathname === '/index.html' || pathname === '/404.html') {
    return 'public, max-age=0, must-revalidate';
  }

  if (
    pathname.startsWith('/css/') ||
    pathname.startsWith('/js/') ||
    pathname.startsWith('/i18n/') ||
    pathname.startsWith('/assets/')
  ) {
    return 'public, max-age=31536000, immutable';
  }

  if (pathname.startsWith('/data/')) {
    return 'public, max-age=0, must-revalidate';
  }

  return 'public, max-age=0, must-revalidate';
}

function withBaseHeaders(headers, pathname, cacheControl) {
  const nextHeaders = new Headers(headers);

  Object.entries(SECURITY_HEADERS).forEach(([key, value]) => {
    nextHeaders.set(key, value);
  });

  nextHeaders.set('Cache-Control', cacheControl ?? resolveCacheControl(pathname));
  return nextHeaders;
}

function applyHeaders(response, pathname, statusOverride) {
  return new Response(response.body, {
    status: statusOverride ?? response.status,
    statusText: response.statusText,
    headers: withBaseHeaders(response.headers, pathname),
  });
}

function jsonResponse(payload, { status = 200, cacheControl = 'public, max-age=0, must-revalidate' } = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: withBaseHeaders(
      {
        'Content-Type': 'application/json; charset=utf-8',
      },
      '/api',
      cacheControl
    ),
  });
}

function errorResponse(code, message, status = 400) {
  return jsonResponse(
    {
      error: {
        code,
        message,
      },
    },
    { status, cacheControl: 'public, max-age=0, must-revalidate' }
  );
}

async function readCachedJson(request) {
  const cache = caches.default;
  const cached = await cache.match(request);
  if (!cached) return null;
  return cached;
}

function cacheJsonResponse(ctx, request, response) {
  const cache = caches.default;
  ctx.waitUntil(cache.put(request, response.clone()));
}

function normalizeString(value) {
  if (typeof value !== 'string') return null;
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

function normalizePage(value) {
  const parsed = Number.parseInt(value ?? '1', 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return parsed;
}

function normalizeCsvList(value) {
  const normalized = normalizeString(value);
  if (!normalized) return [];
  return normalized
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

function getFormatList(csv) {
  if (!csv) return [];
  return String(csv)
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

function buildPublicSources(packages) {
  const directSources = [];
  const iconifyPackages = [];

  (packages || []).forEach((pkg) => {
    if (pkg?.providerKey === 'iconify') {
      iconifyPackages.push(pkg);
      return;
    }
    directSources.push(pkg);
  });

  if (iconifyPackages.length > 0) {
    const firstPackage = iconifyPackages[0];
    directSources.push({
      key: 'iconify-runtime-unified',
      name: 'Iconify (Mirror-safe collections)',
      providerKey: 'iconify',
      resolverKey: firstPackage.resolverKey,
      sourceUrl: firstPackage.sourceUrl,
      licenseKey: firstPackage.licenseKey,
      status: firstPackage.status || 'active',
      branch: firstPackage.branch,
      notes: `Unified runtime exposure of ${iconifyPackages.length} approved Iconify release chunks.`,
    });
  }

  return directSources.sort((left, right) => String(left?.name || '').localeCompare(String(right?.name || '')));
}

function mapFacetRowsToGroups(definitions, iconFacetCounts, packageFacetCounts) {
  const iconCountMap = new Map(
    (iconFacetCounts || []).map((row) => [`${row.facetKey}::${row.facetValue}`, Number(row.total || 0)])
  );
  const packageCountMap = new Map(
    (packageFacetCounts || []).map((row) => [`${row.facetKey}::${row.facetValue}`, Number(row.total || 0)])
  );

  return (definitions || [])
    .filter((definition) => Number(definition.isFilterable || 0) === 1)
    .map((definition) => {
      const sourceMap = definition.scope === 'package' ? packageCountMap : iconCountMap;
      const values = [];

      for (const [compositeKey, total] of sourceMap.entries()) {
        const [facetKey, facetValue] = compositeKey.split('::');
        if (facetKey !== definition.key) continue;
        values.push({
          value: facetValue,
          total,
        });
      }

      values.sort((left, right) => {
        if (right.total !== left.total) return right.total - left.total;
        return String(left.value).localeCompare(String(right.value));
      });

      return {
        key: definition.key,
        label: definition.label,
        type: definition.type,
        scope: definition.scope,
        isFilterable: Boolean(definition.isFilterable),
        isSearchable: Boolean(definition.isSearchable),
        sortOrder: Number(definition.sortOrder || 0),
        values,
      };
    })
    .sort((left, right) => left.sortOrder - right.sortOrder);
}

async function loadFacetsBootstrapFromFacetTables(env) {
  const definitionsStmt = env.DB.prepare(`
    SELECT
      key,
      label,
      type,
      scope,
      is_filterable AS isFilterable,
      is_searchable AS isSearchable,
      sort_order AS sortOrder
    FROM facet_definitions
    ORDER BY sort_order ASC, label COLLATE NOCASE ASC
  `);

  const iconCountsStmt = env.DB.prepare(`
    SELECT
      facet_key AS facetKey,
      facet_value AS facetValue,
      COUNT(*) AS total
    FROM icon_facets
    GROUP BY facet_key, facet_value
  `);

  const packageCountsStmt = env.DB.prepare(`
    SELECT
      facet_key AS facetKey,
      facet_value AS facetValue,
      COUNT(*) AS total
    FROM package_facets
    GROUP BY facet_key, facet_value
  `);

  const [definitionsResult, iconCountsResult, packageCountsResult] = await env.DB.batch([
    definitionsStmt,
    iconCountsStmt,
    packageCountsStmt,
  ]);

  const definitions = definitionsResult.results ?? [];
  if (definitions.length === 0) {
    return null;
  }

  return {
    mode: 'facet_tables',
    definitions,
    groups: mapFacetRowsToGroups(
      definitions,
      iconCountsResult.results ?? [],
      packageCountsResult.results ?? []
    ),
  };
}

async function loadFacetsBootstrapLegacy(env) {
  const categoryStmt = env.DB.prepare(`
    SELECT category AS value, COUNT(*) AS total
    FROM icons
    WHERE category IS NOT NULL AND TRIM(category) <> ''
    GROUP BY category
  `);
  const styleStmt = env.DB.prepare(`
    SELECT style AS value, COUNT(*) AS total
    FROM icons
    WHERE style IS NOT NULL AND TRIM(style) <> ''
    GROUP BY style
  `);
  const colorModeStmt = env.DB.prepare(`
    SELECT color_mode AS value, COUNT(*) AS total
    FROM icons
    WHERE color_mode IS NOT NULL AND TRIM(color_mode) <> ''
    GROUP BY color_mode
  `);
  const formatStmt = env.DB.prepare(`
    SELECT format AS value, COUNT(DISTINCT icon_id) AS total
    FROM icon_formats
    WHERE is_available = 1
    GROUP BY format
  `);
  const packageStmt = env.DB.prepare(`
    SELECT p.name AS value, COUNT(i.id) AS total
    FROM packages p
    LEFT JOIN icons i ON i.package_key = p.key
    GROUP BY p.key, p.name
  `);
  const licenseStmt = env.DB.prepare(`
    SELECT l.name AS value, COUNT(p.key) AS total
    FROM licenses l
    LEFT JOIN packages p ON p.license_key = l.key
    GROUP BY l.key, l.name
  `);

  const [categoryResult, styleResult, colorModeResult, formatResult, packageResult, licenseResult] =
    await env.DB.batch([categoryStmt, styleStmt, colorModeStmt, formatStmt, packageStmt, licenseStmt]);

  const definitions = [
    { key: 'category', label: 'Category', type: 'core', scope: 'icon', isFilterable: 1, isSearchable: 1, sortOrder: 10 },
    { key: 'style', label: 'Style', type: 'core', scope: 'icon', isFilterable: 1, isSearchable: 1, sortOrder: 20 },
    { key: 'color_mode', label: 'Color Mode', type: 'core', scope: 'icon', isFilterable: 1, isSearchable: 1, sortOrder: 30 },
    { key: 'format', label: 'Format', type: 'core', scope: 'icon', isFilterable: 1, isSearchable: 1, sortOrder: 40 },
    { key: 'package', label: 'Package', type: 'source', scope: 'icon', isFilterable: 1, isSearchable: 1, sortOrder: 50 },
    { key: 'license', label: 'License', type: 'source', scope: 'package', isFilterable: 1, isSearchable: 1, sortOrder: 70 },
  ];

  return {
    mode: 'legacy_fallback',
    definitions,
    groups: mapFacetRowsToGroups(
      definitions,
      [
        ...(categoryResult.results ?? []).map((row) => ({ facetKey: 'category', facetValue: row.value, total: row.total })),
        ...(styleResult.results ?? []).map((row) => ({ facetKey: 'style', facetValue: row.value, total: row.total })),
        ...(colorModeResult.results ?? []).map((row) => ({ facetKey: 'color_mode', facetValue: row.value, total: row.total })),
        ...(formatResult.results ?? []).map((row) => ({ facetKey: 'format', facetValue: row.value, total: row.total })),
        ...(packageResult.results ?? []).map((row) => ({ facetKey: 'package', facetValue: row.value, total: row.total })),
      ],
      [
        ...(licenseResult.results ?? []).map((row) => ({ facetKey: 'license', facetValue: row.value, total: row.total })),
      ]
    ),
  };
}

async function loadFacetsBootstrap(env) {
  try {
    const facetTablePayload = await loadFacetsBootstrapFromFacetTables(env);
    if (facetTablePayload) {
      return facetTablePayload;
    }
  } catch (_) {
    // Fall back to the legacy schema-derived payload until facet tables are imported.
  }

  return loadFacetsBootstrapLegacy(env);
}

async function handleBootstrap(request, env, ctx) {
  if (!env.DB) {
    return errorResponse('internal_error', 'D1 binding is not configured.', 500);
  }

  const cacheUrl = new URL(request.url);
  cacheUrl.searchParams.set('_cachev', BOOTSTRAP_CACHE_VERSION);
  const cacheKey = new Request(cacheUrl.toString(), { method: 'GET' });
  const cached = await readCachedJson(cacheKey);
  if (cached) return cached;

  const packagesStmt = env.DB.prepare(`
    SELECT
      p.key,
      p.name,
      p.provider_key AS providerKey,
      p.resolver_key AS resolverKey,
      p.source_url AS sourceUrl,
      p.license_key AS licenseKey,
      p.status,
      p.branch,
      p.notes
    FROM packages p
    ORDER BY p.name COLLATE NOCASE ASC
  `);

  const licensesStmt = env.DB.prepare(`
    SELECT
      l.key,
      l.name,
      l.spdx,
      l.url
    FROM licenses l
    ORDER BY l.name COLLATE NOCASE ASC
  `);

  const [packagesResult, licensesResult] = await env.DB.batch([packagesStmt, licensesStmt]);

  const packages = packagesResult.results ?? [];
  const licenses = licensesResult.results ?? [];
  const facets = await loadFacetsBootstrap(env);

  const response = jsonResponse(
    {
      packages,
      sources: buildPublicSources(packages),
      licenses,
      facets,
    },
    {
      cacheControl: `public, max-age=${BOOTSTRAP_CACHE_TTL}`,
    }
  );

  cacheJsonResponse(ctx, cacheKey, response);
  return response;
}

async function handleFacetsBootstrap(request, env, ctx) {
  if (!env.DB) {
    return errorResponse('internal_error', 'D1 binding is not configured.', 500);
  }

  const cacheUrl = new URL(request.url);
  cacheUrl.searchParams.set('_cachev', `${BOOTSTRAP_CACHE_VERSION}-facets`);
  const cacheKey = new Request(cacheUrl.toString(), { method: 'GET' });
  const cached = await readCachedJson(cacheKey);
  if (cached) return cached;

  const response = jsonResponse(
    await loadFacetsBootstrap(env),
    {
      cacheControl: `public, max-age=${BOOTSTRAP_CACHE_TTL}`,
    }
  );

  cacheJsonResponse(ctx, cacheKey, response);
  return response;
}

function buildSearchQueries(params) {
  const whereClauses = [];
  const bindings = [];
  const joinClauses = [];

  if (params.q) {
    joinClauses.push('JOIN icon_search s ON s.icon_id = i.id');
    whereClauses.push('icon_search MATCH ?');
    bindings.push(`"${String(params.q).replace(/"/g, '""')}" *`);
  }

  if (params.category) {
    whereClauses.push('i.category = ?');
    bindings.push(params.category);
  }

  if (params.style) {
    whereClauses.push('i.style = ?');
    bindings.push(params.style);
  }

  if (params.colorMode) {
    whereClauses.push('i.color_mode = ?');
    bindings.push(params.colorMode);
  }

  if (params.collection) {
    whereClauses.push(`
      EXISTS (
        SELECT 1
        FROM icon_facets f_collection
        WHERE f_collection.icon_id = i.id
          AND f_collection.facet_key = 'collection'
          AND f_collection.facet_value = ?
      )
    `);
    bindings.push(params.collection);
  }

  if (Array.isArray(params.formats) && params.formats.length > 0) {
    params.formats.forEach((format, index) => {
      if (format === 'xml') {
        whereClauses.push(`i.package_key = 'google-material-icons'`);
        return;
      }

      whereClauses.push(`
        EXISTS (
          SELECT 1
          FROM icon_formats f_req_${index}
          WHERE f_req_${index}.icon_id = i.id
            AND f_req_${index}.format = ?
            AND f_req_${index}.is_available = 1
        )
      `);
      bindings.push(format);
    });
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
  const joinSql = joinClauses.length > 0 ? joinClauses.join(' ') : '';

  const orderSql = params.q
    ? 'ORDER BY i.name COLLATE NOCASE ASC'
    : 'ORDER BY i.created_at DESC, i.name COLLATE NOCASE ASC';

  const resultsSql = `
    SELECT
      MIN(i.id) AS id,
      i.name,
      MIN(i.route_key) AS routeKey,
      MIN(i.category) AS category,
      MIN(i.style) AS style,
      MIN(i.color_mode) AS colorMode,
      i.package_key AS sourcePackageKey,
      COALESCE(GROUP_CONCAT(DISTINCT f.format), '') AS formatsCsv
    FROM icons i
    ${joinSql}
    LEFT JOIN icon_formats f
      ON f.icon_id = i.id
      AND f.is_available = 1
    ${whereSql}
    GROUP BY
      i.name,
      i.package_key,
      i.package_key
    ${orderSql}
    LIMIT ?
    OFFSET ?
  `;

  const countSql = `
    SELECT COUNT(*) AS totalResults
    FROM (
      SELECT MIN(i.id) AS id
      FROM icons i
      ${joinSql}
      ${whereSql}
      GROUP BY i.name, i.package_key
    ) t
  `;

  return {
    resultsSql,
    countSql,
    bindings,
  };
}

async function handleIconSearch(request, env, ctx) {
  if (!env.DB) {
    return errorResponse('internal_error', 'D1 binding is not configured.', 500);
  }

  const url = new URL(request.url);
  const q = normalizeString(url.searchParams.get('q'));
  const category = normalizeString(url.searchParams.get('category'));
  const style = normalizeString(url.searchParams.get('style'));
  const colorMode = normalizeString(url.searchParams.get('color_mode'));
  const formats = normalizeCsvList(url.searchParams.get('format'));
  const collection = normalizeString(url.searchParams.get('collection'));
  const page = normalizePage(url.searchParams.get('page'));

  const cacheUrl = new URL(url.toString());
  cacheUrl.searchParams.set('__cachev', SEARCH_CACHE_VERSION);
  const cacheKey = new Request(cacheUrl.toString(), { method: 'GET' });
  const cached = await readCachedJson(cacheKey);
  if (cached) return cached;

  const { resultsSql, countSql, bindings } = buildSearchQueries({
    q,
    category,
    style,
    colorMode,
    collection,
    formats,
  });

  const offset = (page - 1) * PAGE_SIZE;
  const resultsStmt = env.DB.prepare(resultsSql).bind(...bindings, PAGE_SIZE, offset);
  const countStmt = env.DB.prepare(countSql).bind(...bindings);

  let resultsResult;
  let countResult;

  try {
    [resultsResult, countResult] = await env.DB.batch([resultsStmt, countStmt]);
  } catch (error) {
    return errorResponse('db_error', error.message, 500);
  }
  const totalResults = Number(countResult.results?.[0]?.totalResults ?? 0);
  const totalPages = Math.ceil(totalResults / PAGE_SIZE);

  const results = (resultsResult.results ?? []).map((row) => {
    const formats = getFormatList(row.formatsCsv);
    if (row.sourcePackageKey === 'google-material-icons' && !formats.includes('xml')) {
      formats.push('xml');
    }

    return {
      id: row.id,
      name: row.name,
      routeKey: row.routeKey,
      category: row.category,
      style: row.style,
      colorMode: row.colorMode,
      formats,
      sourcePackageKey: row.sourcePackageKey,
    };
  });

  const response = jsonResponse(
    {
      query: {
        q,
        category,
        style,
        color_mode: colorMode,
        collection,
        format: formats,
        page,
      },
      pagination: {
        page,
        pageSize: PAGE_SIZE,
        totalResults,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
      results,
    },
    {
      cacheControl: `public, max-age=${SEARCH_CACHE_TTL}`,
    }
  );

  cacheJsonResponse(ctx, cacheKey, response);
  return response;
}

async function routeApi(request, env, ctx) {
  const url = new URL(request.url);

  if (request.method !== 'GET') {
    return errorResponse('bad_request', 'Only GET is supported for this endpoint.', 405);
  }

  if (url.pathname === '/api/bootstrap') {
    return handleBootstrap(request, env, ctx);
  }

  if (url.pathname === '/api/facets/bootstrap') {
    return handleFacetsBootstrap(request, env, ctx);
  }

  if (url.pathname === '/api/icons/search') {
    return handleIconSearch(request, env, ctx);
  }

  return errorResponse('not_found', 'API route not found.', 404);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const pathname = url.pathname || '/';

    if (pathname.startsWith('/api/')) {
      return routeApi(request, env, ctx);
    }

    if (pathname === '/') {
      const indexUrl = new URL('/index.html', url.origin);
      const indexResponse = await env.ASSETS.fetch(buildAssetRequest(indexUrl, request));
      return applyHeaders(indexResponse, '/index.html');
    }

    const assetResponse = await env.ASSETS.fetch(request);
    if (assetResponse.status !== 404) {
      return applyHeaders(assetResponse, pathname);
    }

    const notFoundUrl = new URL('/404.html', url.origin);
    const notFoundResponse = await env.ASSETS.fetch(buildAssetRequest(notFoundUrl, request));
    return applyHeaders(notFoundResponse, '/404.html', 404);
  },
};
