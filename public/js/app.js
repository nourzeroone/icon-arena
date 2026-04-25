


document.addEventListener('DOMContentLoaded', () => {

  const resolverRegistry = window.Nour01UIResolvers;


  const sectionsGrid    = document.getElementById('sections-grid');
  const iconGrid        = document.getElementById('icon-grid');
  const searchForm      = document.getElementById('search-form');
  const searchInput     = document.getElementById('search-input');
  const searchSubmit    = document.getElementById('search-submit');
  const searchClear     = document.getElementById('search-clear');
  const resultsCount    = document.getElementById('results-count');
  const toolbarCount    = document.getElementById('toolbar-count');
  const topReset        = document.getElementById('top-reset');
  const activeFilters   = document.getElementById('active-filters');
  const loadMoreStatus  = document.getElementById('load-more-status');
  const loadMoreSentinel = document.getElementById('load-more-sentinel');
  const pagination      = document.getElementById('pagination');
  const toastContainer  = document.getElementById('toast-container');
  const previewModal    = document.getElementById('preview-modal');
  const previewBackdrop = document.getElementById('preview-modal-backdrop');
  const previewClose    = document.getElementById('preview-modal-close');
  const previewVisual   = document.getElementById('preview-modal-visual');
  const previewMeta     = document.getElementById('preview-modal-meta');
  const previewActions  = document.getElementById('preview-modal-actions');
  const previewTitle    = document.getElementById('preview-modal-title');
  const btnMenu         = document.getElementById('btn-menu');
  const sidebar         = document.getElementById('app-sidebar');
  const sidebarOverlay  = document.getElementById('sidebar-overlay');
  const sidebarReset    = document.getElementById('sidebar-reset');
  const themeMenu       = document.getElementById('theme-menu');
  const themeMenuButton = document.getElementById('theme-menu-button');
  const themeMenuPopover = document.getElementById('theme-menu-popover');
  const themeSwatches   = document.querySelectorAll('.theme-swatch[data-theme-choice]');
  const homeLinks       = document.querySelectorAll('.header-logo');
  const sidebarHeader   = sidebar?.querySelector('.sidebar-header');


  let filterCheckboxes = Array.from(document.querySelectorAll('.filter-checkbox'));


  let filterToggles = Array.from(document.querySelectorAll('.filter-toggle'));


  const state = {
    query:       '',
    categories:  new Set(),
    styles:      new Set(),
    formats:     new Set(),
    colorModes:  new Set(),
    collection:  '',
  };
  const PAGE_SIZE = 50;
const API_CACHE_VERSION = '20260423_002';
  const HOMEPAGE_BROWSE_CACHE_VERSION = '20260423_001';
  const HOMEPAGE_SECTION_LIMITS = {
    popularTopics: 6,
    styles: 0,
    collections: 3,
    coreCategories: 3,
  };
  const HOMEPAGE_TOPIC_PRIORITY = [
    'arrows-and-navigation',
    'files-and-folders',
    'travel-and-maps',
    'people-and-profiles',
    'messaging',
    'social',
  ];
  const HOMEPAGE_COLLECTION_PRIORITY = [
    'fluent',
    'material-symbols',
    'ph',
  ];
  const FILTER_UI_GROUPS = {
    category: { sectionId: 'category', title: 'Types' },
    style: { sectionId: 'style', title: 'Styles' },
    format: { sectionId: 'format', title: 'Formats' },
    color_mode: { sectionId: 'color-mode', title: 'Color Modes' },
  };
  const STATIC_STATISTICS = {
    category: {
      'Brand Logos': 14033,
      'UI Actions': 196036,
      'Flags': 1323,
    },
    style: {
      'Multicolor': 31212,
      'Outline': 161738,
      'Rectangular': 1323,
      'Filled': 10670,
      'Rounded': 2137,
      'Sharp': 2137,
      'Duotone': 2175,
    },
    format: {
      'SVG': 210847,
      'PNG': 2789,
      'WEBP': 2789,
      'XML': 10751,
      'EPS': 0,
    },
    colorMode: {
      'Brand Color': 2789,
      'Monochrome': 178887,
      'Multicolor': 29716,
    },
  };

  let filteredIcons = [];
  let renderedCount = 0;
  let loadMoreObserver = null;
  let currentPage = 1;
  let totalPages = 1;
  let totalResults = 0;
  const svgTextCache = new Map();
  const failedPreviewIds = new Set();
  let previewObserver = null;
  let activePreviewIconId = null;
  let searchRequestToken = 0;
  let currentSearchPromise = null;
  const currentIconMap = new Map();
  const runtimeState = {
    bootstrap: {
      ready: false,
      summary: null,
      data: null,
    },
    search: {
      normalizedQuery: '',
      shardKey: null,
      result: null,
    },
    homepage: {
      ready: false,
      manifest: null,
      mode: 'legacy',
    },
    facets: {
      ready: false,
      mode: 'static',
      groups: [],
    },
    statistics: {
      ready: true,
      counts: Object.fromEntries(
        Object.entries(STATIC_STATISTICS).flatMap(([type, values]) =>
          Object.entries(values).map(([key, count]) => [`${type}:${key}`, count])
        )
      ),
    },
  };

  window.Nour01UIRuntimeState = runtimeState;

  function setCurrentIcons(icons) {
    currentIconMap.clear();
    icons.forEach((icon) => {
      currentIconMap.set(icon.id, icon);
    });
  }

  function refreshFilterDomCaches() {
    filterCheckboxes = Array.from(sidebar.querySelectorAll('.filter-checkbox'));
    filterToggles = Array.from(sidebar.querySelectorAll('.filter-toggle'));
  }

  function getFilterSet(type) {
    const setMap = {
      category: state.categories,
      style: state.styles,
      format: state.formats,
      colorMode: state.colorModes,
    };
    return setMap[type] || null;
  }

  function normalizeFacetGroupToFilterType(key) {
    return key === 'color_mode' ? 'colorMode' : key;
  }

  function normalizeFilterValueForUi(type, value) {
    if (type === 'format') {
      return String(value || '').toUpperCase();
    }
    return String(value || '').trim();
  }

  function syncFilterCheckboxesFromState() {
    filterCheckboxes.forEach((checkbox) => {
      const targetSet = getFilterSet(checkbox.dataset.filterType);
      checkbox.checked = Boolean(targetSet?.has(checkbox.dataset.filterValue));
    });
  }

  function bindFilterCheckboxes() {
    filterCheckboxes.forEach((checkbox) => {
      if (checkbox.dataset.bound === 'true') return;
      checkbox.dataset.bound = 'true';
      checkbox.addEventListener('change', () => {
        const targetSet = getFilterSet(checkbox.dataset.filterType);
        if (!targetSet) return;

        if (checkbox.checked) {
          targetSet.add(checkbox.dataset.filterValue);
        } else {
          targetSet.delete(checkbox.dataset.filterValue);
        }

        currentPage = 1;
        render();
      });
    });
  }

  function bindFilterToggles() {
    filterToggles.forEach((toggleBtn) => {
      if (toggleBtn.dataset.bound === 'true') return;
      toggleBtn.dataset.bound = 'true';
      toggleBtn.addEventListener('click', () => {
        const section = toggleBtn.closest('.filter-section');
        section.classList.toggle('collapsed');
        toggleBtn.setAttribute('aria-expanded', String(!section.classList.contains('collapsed')));
      });
    });
  }

  function buildFilterItemMarkup(filterType, value, total) {
    const uiValue = normalizeFilterValueForUi(filterType, value);
    return `
      <label class="filter-item" data-type="checkbox">
        <input type="checkbox"
               class="filter-checkbox"
               data-filter-type="${escapeHtml(filterType)}"
               data-filter-value="${escapeHtml(uiValue)}" />
        <span class="filter-item__mark">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="3.5" stroke-linecap="round"
               stroke-linejoin="round" aria-hidden="true">
            <polyline points="20 6 9 17 4 12"/>
          </svg>
        </span>
        <span class="filter-item__text">${escapeHtml(uiValue)}</span>
        <span class="filter-item__count">${Number.isFinite(total) ? total : 0}</span>
      </label>
    `;
  }

  function buildFilterSectionMarkup(group) {
    const config = FILTER_UI_GROUPS[group.key];
    if (!config) return '';

    const bodyId = `filter-body-${config.sectionId}`;
    return `
      <div class="filter-section" id="filter-section-${config.sectionId}">
        <button class="filter-toggle"
                aria-expanded="true"
                aria-controls="${bodyId}">
          <span class="filter-toggle__label">${escapeHtml(config.title)}</span>
          <svg class="filter-toggle__chevron" viewBox="0 0 24 24" fill="none"
               stroke="currentColor" stroke-width="2.5" stroke-linecap="round"
               stroke-linejoin="round" aria-hidden="true">
            <polyline points="6 9 12 15 18 9"/>
          </svg>
        </button>
        <div class="filter-body" id="${bodyId}">
          ${(group.values || []).map((entry) => buildFilterItemMarkup(normalizeFacetGroupToFilterType(group.key), entry.value, Number(entry.total || 0))).join('')}
        </div>
      </div>
    `;
  }

  function hydrateStatisticsFromFacets(facetsPayload) {
    const groups = Array.isArray(facetsPayload?.groups) ? facetsPayload.groups : [];
    if (groups.length === 0) return;

    const nextCounts = { ...(runtimeState.statistics.counts || {}) };
    groups.forEach((group) => {
      const filterType = normalizeFacetGroupToFilterType(group.key);
      (group.values || []).forEach((entry) => {
        nextCounts[`${filterType}:${normalizeFilterValueForUi(filterType, entry.value)}`] = Number(entry.total || 0);
      });
    });

    runtimeState.statistics.counts = nextCounts;
    runtimeState.facets.ready = true;
    runtimeState.facets.mode = facetsPayload?.mode || 'unknown';
    runtimeState.facets.groups = groups;
  }

  function renderFacetSidebar(facetsPayload) {
    const groups = Array.isArray(facetsPayload?.groups) ? facetsPayload.groups : [];
    const supportedGroups = groups.filter((group) => FILTER_UI_GROUPS[group.key]);

    if (!sidebar || !sidebarHeader || supportedGroups.length === 0) {
      refreshFilterDomCaches();
      bindFilterCheckboxes();
      bindFilterToggles();
      syncFilterCheckboxesFromState();
      return;
    }

    sidebar.querySelectorAll('.filter-section').forEach((section) => section.remove());
    sidebar.insertAdjacentHTML('beforeend', supportedGroups.map(buildFilterSectionMarkup).join(''));
    refreshFilterDomCaches();
    bindFilterCheckboxes();
    bindFilterToggles();
    syncFilterCheckboxesFromState();
  }

  function getStatisticCount(type, value, fallback = 0) {
    const key = `${type}:${value}`;
    if (Object.prototype.hasOwnProperty.call(runtimeState.statistics.counts || {}, key)) {
      return Number(runtimeState.statistics.counts[key]);
    }
    return fallback;
  }

  function hasActiveFilters() {
    return (
      state.categories.size > 0 ||
      state.styles.size > 0 ||
      state.formats.size > 0 ||
      state.colorModes.size > 0 ||
      state.collection.trim().length > 0
    );
  }

  function isHomeState() {
    return state.query.trim().length === 0 && !hasActiveFilters();
  }

  function syncTopResetVisibility() {
    if (!topReset) return;
    topReset.classList.toggle('hidden', isHomeState());
  }

  function getLegacyHomeSectionCards() {
    return [
      {
        key: 'brand-logos',
        label: 'Brand Logos',
        group: 'coreCategories',
        iconCount: getStatisticCount('category', 'Brand Logos', 14033),
        metadataLabel: 'Core Category',
        badge: 'SVG + PNG + WEBP',
        routing: {
          type: 'facet',
          facetKey: 'category',
          facetValue: 'Brand Logos',
        },
      },
      {
        key: 'interface-icons',
        label: 'Interface Icons',
        group: 'coreCategories',
        iconCount: getStatisticCount('category', 'UI Actions', 196036),
        metadataLabel: 'Core Category',
        badge: 'SVG',
        routing: {
          type: 'facet',
          facetKey: 'category',
          facetValue: 'UI Actions',
        },
      },
      {
        key: 'flags',
        label: 'Flags',
        group: 'coreCategories',
        iconCount: getStatisticCount('category', 'Flags', 1323),
        metadataLabel: 'Core Category',
        badge: 'SVG',
        routing: {
          type: 'facet',
          facetKey: 'category',
          facetValue: 'Flags',
        },
      },
    ];
  }

  function buildSearchQueryParams() {
    const params = new URLSearchParams();

    if (state.query.trim()) {
      params.set('q', state.query.trim());
    }
    if (state.categories.size > 0) {
      params.set('category', [...state.categories][0]);
    }
    if (state.styles.size > 0) {
      params.set('style', [...state.styles][0]);
    }
    if (state.colorModes.size > 0) {
      params.set('color_mode', [...state.colorModes][0]);
    }
    if (state.formats.size > 0) {
      params.set('format', [...state.formats].map((value) => String(value).toLowerCase()).join(','));
    }
    if (state.collection.trim()) {
      params.set('collection', state.collection.trim());
    }
    params.set('page', String(currentPage));

    return params;
  }

  async function fetchJson(url) {
    const response = await fetch(url, {
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-cache',
        Pragma: 'no-cache',
      },
    });

    if (!response.ok) {
      let errorMessage = `Request failed for ${url}`;
      try {
        const payload = await response.json();
        if (payload?.error?.message) {
          errorMessage = payload.error.message;
        }
      } catch (_) {
        // Ignore parse failure and keep the generic message.
      }
      throw new Error(errorMessage);
    }

    return response.json();
  }

  async function fetchBootstrapData() {
    const payload = await fetchJson(`/api/bootstrap?_v=${API_CACHE_VERSION}`);
    runtimeState.bootstrap.ready = true;
    runtimeState.bootstrap.summary = {
      files: [
        { name: '/api/bootstrap', state: 'Loaded' },
      ],
      ready: true,
    };
    runtimeState.bootstrap.data = payload;
    hydrateStatisticsFromFacets(payload?.facets);
    renderFacetSidebar(payload?.facets);
    return payload;
  }

  async function fetchHomepageBrowseManifest() {
    const payload = await fetchJson(`/data/homepage-browse/homepage-browse-manifest.json?_v=${HOMEPAGE_BROWSE_CACHE_VERSION}`);
    runtimeState.homepage.ready = true;
    runtimeState.homepage.manifest = payload;
    runtimeState.homepage.mode = 'manifest';
    return payload;
  }

  async function fetchSearchResults() {
    const token = ++searchRequestToken;
    const params = buildSearchQueryParams();
    params.set('_v', API_CACHE_VERSION);
    const queryString = params.toString();
    const url = queryString ? `/api/icons/search?${queryString}` : '/api/icons/search';
    const payload = await fetchJson(url);

    if (token !== searchRequestToken) {
      return null;
    }

    const nextResults = Array.isArray(payload?.results) ? payload.results : [];
    filteredIcons = nextResults;
    totalResults = Number(payload?.pagination?.totalResults ?? nextResults.length);
    totalPages = Math.max(1, Number(payload?.pagination?.totalPages ?? 1));
    currentPage = Math.min(Math.max(1, Number(payload?.pagination?.page ?? currentPage)), totalPages);
    renderedCount = nextResults.length;
    setCurrentIcons(nextResults);
    runtimeState.search.normalizedQuery = payload?.query?.q || '';
    runtimeState.search.shardKey = null;
    runtimeState.search.result = payload;
    return payload;
  }





  function getIconCardShellAttributes(icon) {
    return {
      id: icon.id,
      name: escapeHtml(icon.name),
      ariaLabel: `${escapeHtml(icon.name)} icon`,
    };
  }

  function getIconPreviewMarkup(icon) {
    return icon.svgCode
      ? icon.svgCode
      : '<div class="icon-card__preview-slot" data-preview-slot="true" aria-hidden="true"></div>';
  }

  function getIconMetaBadges(icon) {
    const formats = getCapabilityFormatsInDisplayOrder(getIconCapabilities(icon, 'card'));
    return formats.map((format) => ({
      className: 'icon-card__badge',
      label: format.toUpperCase(),
    }));
  }

  function buildIconCardMetaMarkup(icon) {
    return getIconMetaBadges(icon)
      .map((badge) => `<span class="${badge.className}">${escapeHtml(badge.label)}</span>`)
      .join('');
  }

  function buildIconCardContent(icon) {
    return {
      previewMarkup: getIconPreviewMarkup(icon),
      nameMarkup: `<p class="icon-card__name" title="${escapeHtml(icon.name)}">${escapeHtml(icon.name)}</p>`,
      metaMarkup: buildIconCardMetaMarkup(icon),
    };
  }

  function buildIconCard(icon) {
    const shell = getIconCardShellAttributes(icon);
    const content = buildIconCardContent(icon);

    return `
      <article class="icon-card"
               data-id="${shell.id}"
               data-name="${shell.name}"
               role="button"
               tabindex="0"
               aria-label="${shell.ariaLabel}">

        <div class="icon-card__visual" aria-hidden="true">
          ${content.previewMarkup}
        </div>

        <div class="icon-card__info">
          ${content.nameMarkup}
          <div class="icon-card__meta">
            ${content.metaMarkup}
          </div>
        </div>

      </article>
    `;
  }


  function buildEmptyState(query) {
    const message = query
      ? `No icons match "<strong>${escapeHtml(query)}</strong>". Try a different term or clear your filters.`
      : 'No icons match the selected filters. Try resetting your filters.';

    return `
      <div class="empty-state">
        <div class="empty-state__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="11" cy="11" r="8"/>
            <line x1="21" y1="21" x2="16.65" y2="16.65"/>
            <line x1="8" y1="11" x2="14" y2="11"/>
          </svg>
        </div>
        <h2 class="empty-state__title">Nothing found</h2>
        <p class="empty-state__body">${message}</p>
        <button class="empty-state__cta" id="empty-reset-btn">Clear all filters</button>
      </div>
    `;
  }

  function getSectionPreviewMarkup() {
    return `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
        <rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/>
        <path d="M7 9h10"/>
        <path d="M7 13h6"/>
      </svg>
    `;
  }

  function getHomepageVisibleItems(items = [], sectionKey) {
    const limit = HOMEPAGE_SECTION_LIMITS[sectionKey];
    return items.slice(0, Number.isFinite(limit) ? limit : items.length);
  }

  function normalizeHomepageCard(item, sectionKey) {
    const badgeMap = {
      popularTopics: 'Topic',
      styles: 'Style',
      collections: 'Collection',
      coreCategories: 'Core Category',
    };
    const topicSeedValues = Array.isArray(item.sourceSignals)
      ? item.sourceSignals
          .sort((left, right) => {
            if (left.facetKey === right.facetKey) return 0;
            if (left.facetKey === 'tag') return -1;
            if (right.facetKey === 'tag') return 1;
            return String(left.facetKey || '').localeCompare(String(right.facetKey || ''));
          })
          .flatMap((signal) => Array.isArray(signal.seedValues) ? signal.seedValues.slice(0, 1) : [])
          .filter(Boolean)
          .filter((value, index, values) => values.indexOf(value) === index)
      : [];
    const topicQuery = topicSeedValues.length > 0 ? topicSeedValues[0] : '';
    const routeQuery = sectionKey === 'popularTopics'
      ? topicQuery
      : sectionKey === 'collections'
        ? String(item.label || '').trim()
        : '';

    return {
      key: item.key,
      label: item.label,
      iconCount: Number(item.iconCount || 0),
      badge: badgeMap[sectionKey] || 'Browse',
      routing: item.routing || null,
      routeQuery,
    };
  }

  function sortHomepageCardsByPriority(items = [], priorityKeys = []) {
    const order = new Map(priorityKeys.map((key, index) => [key, index]));
    return [...items].sort((left, right) => {
      const leftOrder = order.has(left.key) ? order.get(left.key) : Number.MAX_SAFE_INTEGER;
      const rightOrder = order.has(right.key) ? order.get(right.key) : Number.MAX_SAFE_INTEGER;

      if (leftOrder !== rightOrder) {
        return leftOrder - rightOrder;
      }

      return String(left.label || '').localeCompare(String(right.label || ''));
    });
  }

  function getDefaultSectionCards() {
    const manifest = runtimeState.homepage.manifest;
    if (!manifest) {
      return getLegacyHomeSectionCards();
    }

    const prioritizedTopics = sortHomepageCardsByPriority(
      Array.isArray(manifest.popularTopics)
        ? manifest.popularTopics.filter((item) => Number(item.iconCount || 0) >= 1000)
        : [],
      HOMEPAGE_TOPIC_PRIORITY
    );
    const prioritizedCollections = sortHomepageCardsByPriority(
      Array.isArray(manifest.collections) ? manifest.collections : [],
      HOMEPAGE_COLLECTION_PRIORITY
    );

    const cards = [
      ...getHomepageVisibleItems(prioritizedTopics, 'popularTopics')
        .map((item) => normalizeHomepageCard(item, 'popularTopics')),
      ...getHomepageVisibleItems(Array.isArray(manifest.coreCategories) ? manifest.coreCategories : [], 'coreCategories')
        .map((item) => normalizeHomepageCard(item, 'coreCategories')),
      ...getHomepageVisibleItems(prioritizedCollections, 'collections')
        .map((item) => normalizeHomepageCard(item, 'collections')),
    ];

    return cards.length > 0 ? cards : getLegacyHomeSectionCards();
  }

  function getSectionMetaBadges(section) {
    return [
      {
        className: 'icon-card__badge',
        label: `${section.iconCount} icon${section.iconCount !== 1 ? 's' : ''}`,
      },
      {
        className: 'icon-card__badge',
        label: section.badge || 'Browse',
      },
    ];
  }

  function buildSectionCardMetaMarkup(section) {
    return getSectionMetaBadges(section)
      .map((badge) => `<span class="${badge.className}">${escapeHtml(badge.label)}</span>`)
      .join('');
  }

  function buildSectionCardContent(section) {
    return {
      previewMarkup: getSectionPreviewMarkup(),
      nameMarkup: `<p class="icon-card__name" title="${escapeHtml(section.label)}">${escapeHtml(section.label)}</p>`,
      metaMarkup: buildSectionCardMetaMarkup(section),
    };
  }

  function buildSectionCard(section) {
    const content = buildSectionCardContent(section);

    return `
      <article class="icon-card icon-card--section"
               data-route-type="${escapeHtml(section.routing?.type || '')}"
               data-route-value="${escapeHtml(section.routing?.value || '')}"
               data-route-facet-key="${escapeHtml(section.routing?.facetKey || '')}"
               data-route-facet-value="${escapeHtml(section.routing?.facetValue || '')}"
               data-route-query="${escapeHtml(section.routeQuery || '')}"
               data-card-label="${escapeHtml(section.label || '')}"
               role="button"
               tabindex="0"
               aria-label="Browse ${escapeHtml(section.label || '')}">

        <div class="icon-card__visual" aria-hidden="true">
          ${content.previewMarkup}
        </div>

        <div class="icon-card__info">
          ${content.nameMarkup}
          <div class="icon-card__meta">
            ${content.metaMarkup}
          </div>
        </div>

      </article>
    `;
  }

  function hideResultsArea() {
    iconGrid.classList.add('hidden');
    pagination.classList.add('hidden');
    pagination.innerHTML = '';
    updateLoadMoreUI();
    disconnectPreviewObserver();
  }

  function showResultsArea() {
    sectionsGrid.classList.add('hidden');
    iconGrid.classList.remove('hidden');
  }

  function renderHomeSections() {
    const sections = getDefaultSectionCards();
    sectionsGrid.classList.remove('homepage-sections');
    sectionsGrid.innerHTML = sections.map(buildSectionCard).join('');
    sectionsGrid.classList.remove('hidden');
    hideResultsArea();
    bindSectionActions();

    if (resultsCount) {
      resultsCount.innerHTML = `<span>${sections.length}</span> section${sections.length !== 1 ? 's' : ''}`;
    }
    if (toolbarCount) {
      toolbarCount.textContent = 'all sections';
    }
    renderedCount = 0;
  }

  function disconnectLoadMoreObserver() {
    if (loadMoreObserver) {
      loadMoreObserver.disconnect();
      loadMoreObserver = null;
    }
  }

  function updateLoadMoreUI() {
    loadMoreStatus.classList.add('hidden');
    loadMoreStatus.textContent = '';
    loadMoreSentinel.classList.add('hidden');
    disconnectLoadMoreObserver();
  }

  function renderIconResults() {
    showResultsArea();

    if (filteredIcons.length === 0) {
      iconGrid.innerHTML = buildEmptyState(state.query);
      renderedCount = 0;
      updateLoadMoreUI();
      disconnectLoadMoreObserver();
      pagination.classList.add('hidden');
      pagination.innerHTML = '';

      const emptyResetBtn = document.getElementById('empty-reset-btn');
      if (emptyResetBtn) {
        emptyResetBtn.addEventListener('click', resetAllFilters);
      }
      return;
    }

    iconGrid.innerHTML = filteredIcons.map(buildIconCard).join('');
    renderedCount = filteredIcons.length;

    bindCardActions();
    hydrateRenderedPreviews();
    updateLoadMoreUI();
    renderPagination();
  }

  async function render() {
    syncTopResetVisibility();
    if (isHomeState()) {
      filteredIcons = [];
      setCurrentIcons([]);
      totalPages = 1;
      currentPage = 1;
      totalResults = 0;
      runtimeState.search.normalizedQuery = '';
      runtimeState.search.result = null;
      renderHomeSections();
      renderActiveFilters();
      return;
    }

    currentSearchPromise = fetchSearchResults();
    try {
      await currentSearchPromise;
    } catch (error) {
      iconGrid.innerHTML = buildEmptyState(state.query);
      renderedCount = 0;
      filteredIcons = [];
      setCurrentIcons([]);
      totalResults = 0;
      totalPages = 1;
      pagination.classList.add('hidden');
      pagination.innerHTML = '';
      showToast(error.message || 'Search request failed.', 'error');
      renderActiveFilters();
      return;
    }

    if (resultsCount) {
      resultsCount.innerHTML = `<span>${totalResults}</span> icon${totalResults !== 1 ? 's' : ''}`;
    }
    if (toolbarCount) {
      toolbarCount.textContent = `page ${currentPage} of ${totalPages}`;
    }

    renderIconResults();
    renderActiveFilters();
  }



  function renderActiveFilters() {
    const chips = [];

    const addChips = (set, type) => {
      set.forEach(value => {
        chips.push(`
          <button class="filter-chip"
                  data-filter-type="${type}"
                  data-filter-value="${escapeHtml(value)}"
                  title="Remove filter: ${escapeHtml(value)}">
            ${escapeHtml(value)}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18"/>
              <line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        `);
      });
    };

    addChips(state.categories, 'category');
    addChips(state.styles, 'style');
    addChips(state.formats, 'format');
    addChips(state.colorModes, 'colorMode');
    if (state.collection.trim()) {
      chips.push(`
        <button class="filter-chip"
                data-filter-type="collection"
                data-filter-value="${escapeHtml(state.collection)}"
                title="Remove filter: ${escapeHtml(state.collection)}">
          ${escapeHtml(state.collection)}
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18"/>
            <line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      `);
    }

    activeFilters.innerHTML = chips.join('');


    activeFilters.querySelectorAll('.filter-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const { filterType, filterValue } = chip.dataset;
        const setMap = {
          category: state.categories,
          style: state.styles,
          format: state.formats,
          colorMode: state.colorModes,
        };
        if (filterType === 'collection') {
          state.collection = '';
        } else {
          setMap[filterType]?.delete(filterValue);
        }


        const checkbox = document.querySelector(
          `.filter-checkbox[data-filter-type="${filterType}"][data-filter-value="${filterValue}"]`
        );
        if (checkbox) checkbox.checked = false;

        render();
      });
    });
  }



  function bindCardActions() {
    iconGrid.querySelectorAll('.icon-card:not([data-bound="true"])').forEach(card => {
      card.dataset.bound = 'true';
      card.addEventListener('click', () => openPreviewModal(card.dataset.id));
      card.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openPreviewModal(card.dataset.id);
        }
      });
    });
  }
  function disconnectPreviewObserver() {
    if (previewObserver) {
      previewObserver.disconnect();
      previewObserver = null;
    }
  }

  function bindSectionActions() {
    sectionsGrid.querySelectorAll('.icon-card--section:not([data-bound="true"])').forEach((card) => {
      card.dataset.bound = 'true';

      const openSection = async () => {
        const routeType = String(card.dataset.routeType || '').trim();
        const routeValue = String(card.dataset.routeValue || '').trim();
        const routeFacetKey = String(card.dataset.routeFacetKey || '').trim();
        const routeFacetValue = String(card.dataset.routeFacetValue || '').trim();
        const routeQuery = String(card.dataset.routeQuery || '').trim();
        const cardLabel = String(card.dataset.cardLabel || '').trim();

        if (routeType === 'homepage-section') {
          const target = document.getElementById(`homepage-group-${routeValue}`);
          if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
          return;
        }

        state.categories.clear();
        state.styles.clear();
        state.formats.clear();
        state.colorModes.clear();
        state.collection = '';
        state.query = '';
        searchInput.value = '';

        if (routeType === 'facet') {
          if (routeFacetKey === 'category' && routeFacetValue) {
            state.categories.add(routeFacetValue);
          } else if (routeFacetKey === 'style' && routeFacetValue) {
            state.styles.add(routeFacetValue);
          } else if (routeFacetKey === 'format' && routeFacetValue) {
            state.formats.add(routeFacetValue.toUpperCase());
          } else if (routeFacetKey === 'color_mode' && routeFacetValue) {
            state.colorModes.add(routeFacetValue);
          } else if (routeFacetKey === 'collection' && routeFacetValue) {
            state.collection = routeFacetValue;
          } else {
            state.query = routeQuery || routeFacetValue || cardLabel;
            searchInput.value = state.query;
          }
        } else if (routeType === 'topic') {
          state.query = routeQuery || cardLabel;
          searchInput.value = state.query;
        }

        currentPage = 1;
        syncFilterCheckboxesFromState();
        syncSearchControls();
        await render();
        scrollToResultsTop();
      };

      card.addEventListener('click', openSection);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openSection();
        }
      });
    });
  }


  function legacyCopyToClipboard(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0;';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  }
  function syncSearchControls() {
    const hasValue = searchInput.value.trim().length > 0;
    searchClear.classList.toggle('visible', hasValue);
    searchSubmit.setAttribute('aria-disabled', hasValue ? 'false' : 'true');
  }

  function findIconById(iconId) {
    return currentIconMap.get(iconId) || null;
  }

  function getPackageRecord(icon) {
    const packagesPayload = runtimeState.bootstrap.data?.packages;
    if (!Array.isArray(packagesPayload) || !icon?.sourcePackageKey) return null;
    return packagesPayload.find((pkg) => pkg.key === icon.sourcePackageKey) || null;
  }

  function getResolverDefinition(icon) {
    const packageRecord = getPackageRecord(icon);
    const resolverKey = packageRecord?.resolverKey || icon?.resolverKey;
    if (!resolverKey || !resolverRegistry?.get) return null;
    return resolverRegistry.get(resolverKey);
  }

  function normalizeFormatKey(format) {
    return String(format || '').trim().toLowerCase();
  }

  function getIconFormatAvailability(icon) {
    const availability = {};

    if (Array.isArray(icon?.formats)) {
      icon.formats.forEach((entry) => {
        availability[normalizeFormatKey(entry)] = true;
      });
      return availability;
    }

    if (icon?.formats && typeof icon.formats === 'object') {
      Object.entries(icon.formats).forEach(([key, value]) => {
        availability[normalizeFormatKey(key)] = Boolean(value);
      });
      return availability;
    }

    if (Array.isArray(icon?.format)) {
      icon.format.forEach((entry) => {
        availability[normalizeFormatKey(entry)] = true;
      });
    }

    return availability;
  }

  function getResolverPreviewPriority(icon, context = 'card') {
    const definition = getResolverDefinition(icon);
    const field = context === 'modal' ? 'modalPreviewPriority' : 'cardPreviewPriority';
    const priority = Array.isArray(definition?.[field]) ? definition[field] : [];
    return priority.map(normalizeFormatKey).filter(Boolean);
  }

  function getPreviewFormatCandidates(icon, context = 'card') {
    const availability = getIconFormatAvailability(icon);
    const priority = getResolverPreviewPriority(icon, context);
    const candidates = [];

    const addCandidate = (format) => {
      const key = normalizeFormatKey(format);
      if (!key || !availability[key] || candidates.includes(key)) return;
      candidates.push(key);
    };

    priority.forEach(addCandidate);
    addCandidate('png');
    addCandidate('svg');

    return candidates;
  }

  function getPreferredPreviewFormat(icon, context = 'card') {
    return getPreviewFormatCandidates(icon, context)[0] || null;
  }

  function getIconCapabilities(icon, context = 'card') {
    const availability = getIconFormatAvailability(icon);
    const previewCandidates = getPreviewFormatCandidates(icon, context);

    return {
      formats: availability,
      preview: {
        available: previewCandidates.length > 0,
        preferredFormat: previewCandidates[0] || null,
        candidates: previewCandidates,
      },
      actions: {
        svgCopy: Boolean(availability.svg),
        svgDownload: Boolean(availability.svg),
        pngDownload: Boolean(availability.png),
        xmlCopy: Boolean(availability.xml),
        xmlDownload: Boolean(availability.xml),
      },
    };
  }

  function getCapabilityFormatsInDisplayOrder(capabilities) {
    const order = ['svg', 'png', 'webp', 'xml'];
    return order.filter((format) => capabilities.formats[format]);
  }

  function isGoogleMaterialIcon(icon) {
    return icon?.sourcePackageKey === 'google-material-icons';
  }

  function buildPreviewActionModel(icon) {
    const capabilities = getIconCapabilities(icon, 'modal');
    const formats = getCapabilityFormatsInDisplayOrder(capabilities);

    return formats.map((format) => ({
      key: format,
      label: format.toUpperCase(),
      columns: getPreviewActionColumnsForFormat(format, icon),
    }));
  }

  function getPreviewActionColumnsForFormat(format, icon) {
    if (format === 'svg') {
      const downloadSlots = [
        { key: 'download-svg-file', label: 'SVG File', emphasis: 'primary' },
      ];
      if (isGoogleMaterialIcon(icon)) {
        downloadSlots.push({ key: 'download-android-drawables', label: 'Android Drawables ZIP' });
      }

      return [
        {
          key: 'download',
          label: 'Download',
          slots: downloadSlots,
        },
        {
          key: 'copy',
          label: 'Copy',
          slots: [
            { key: 'copy-svg-markup', label: 'SVG Markup', emphasis: 'primary' },
            { key: 'copy-svg-image', label: 'SVG Image' },
          ],
        },
      ];
    }

    if (format === 'png') {
      return [
        {
          key: 'download',
          label: 'Download',
          slots: [
            { key: 'download-png-file', label: 'PNG File', emphasis: 'primary' },
          ],
        },
        {
          key: 'copy',
          label: 'Copy',
          slots: [
            { key: 'copy-png-image', label: 'PNG Image', emphasis: 'primary' },
          ],
        },
      ];
    }

    if (format === 'webp') {
      return [
        {
          key: 'download',
          label: 'Download',
          slots: [
            { key: 'download-webp-file', label: 'WEBP File', emphasis: 'primary' },
          ],
        },
        {
          key: 'copy',
          label: 'Copy',
          slots: [
            { key: 'copy-webp-image', label: 'WEBP Image', emphasis: 'primary' },
          ],
        },
      ];
    }

    return [];
  }

  function buildPreviewActionsMarkup(icon) {
    const groups = buildPreviewActionModel(icon);
    if (groups.length === 0) return '';

    return groups.map((group) => `
      <section class="preview-action-group"
               data-format-group="${group.key}"
               aria-label="${group.label} actions">
        <div class="preview-action-group__heading" aria-hidden="true">
          <span class="preview-action-group__heading-line"></span>
          <span class="preview-action-group__heading-label">${group.label}</span>
          <span class="preview-action-group__heading-line"></span>
        </div>
        <div class="preview-action-group__columns">
          ${group.columns.map((column) => `
            <section class="preview-action-column"
                     data-action-column="${column.key}"
                     aria-label="${column.label}">
              <div class="preview-action-column__heading">
                <span class="preview-action-column__line" aria-hidden="true"></span>
                <span class="preview-action-column__title">${column.label}</span>
                <span class="preview-action-column__line" aria-hidden="true"></span>
              </div>
              <div class="preview-action-column__slots">
                ${column.slots.map((slot) => `
                  <button type="button"
                          class="preview-action-slot${slot.emphasis === 'primary' ? ' preview-action-slot--primary' : ''}"
                          data-action-slot="${slot.key}"
                          aria-label="${slot.label}">${slot.label}</button>
                `).join('')}
              </div>
            </section>
          `).join('')}
        </div>
      </section>
    `).join('');
  }

  function buildPreviewMetaMarkup(icon) {
    const packageRecord = getPackageRecord(icon);
    const sourceName = packageRecord?.name || 'Unknown source';

    return `
      <div class="preview-card__meta-main">
        <div class="preview-card__title">${escapeHtml(icon.name)}</div>
        <div class="preview-card__source">${escapeHtml(sourceName)}</div>
      </div>
    `;
  }

  function normalizeGithubRepoUrl(sourceUrl) {
    const normalizedSourceUrl = String(sourceUrl || '').trim();
    const match = normalizedSourceUrl.match(/^https:\/\/github\.com\/([^/]+)\/([^/#?]+?)(?:\.git)?(?:\/tree\/([^/#?]+))?\/?$/i);
    if (!match) return null;

    const owner = match[1];
    const repo = match[2];
    const branch = match[3] || null;

    return { owner, repo, branch };
  }

  function getPackageAssetBase(packageRecord, definition) {
    const sourceUrl = String(packageRecord?.sourceUrl || '').trim();
    if (!sourceUrl) return null;

    const githubRepo = normalizeGithubRepoUrl(sourceUrl);
    if (githubRepo) {
      const branch = packageRecord?.branch || githubRepo.branch || definition?.branch || 'main';
      return `https://cdn.jsdelivr.net/gh/${githubRepo.owner}/${githubRepo.repo}@${branch}`;
    }

    return sourceUrl.replace(/\/+$/, '');
  }

  function interpolateResolverPath(template, values) {
    return String(template || '').replace(/\{(\w+)\}/g, (_, key) => {
      return Object.prototype.hasOwnProperty.call(values, key) ? String(values[key] ?? '') : '';
    });
  }

  function logAssetResolutionFailure(icon, format, reason, extra = {}) {
    console.error('[Icon Arena] Asset URL could not be resolved.', {
      iconId: icon?.id || null,
      iconName: icon?.name || null,
      sourcePackageKey: icon?.sourcePackageKey || null,
      routeKey: icon?.routeKey || null,
      format,
      reason,
      ...extra,
    });
  }

  function buildPackageAssetUrl(icon, format, packageRecord, definition) {
    const normalizedFormat = normalizeFormatKey(format);
    const assetBase = getPackageAssetBase(packageRecord, definition);
    if (!assetBase) return null;

    const pathTemplate = definition?.paths?.[normalizedFormat] || `${normalizedFormat}/{routeKey}.${normalizedFormat}`;
    const resolvedPath = interpolateResolverPath(pathTemplate, {
      routeKey: icon.routeKey,
      name: icon.name,
      provider: icon.provider,
      branch: packageRecord.branch || definition?.branch || 'main',
    }).replace(/^\/+/, '');

    if (!resolvedPath) return null;
    return `${assetBase}/${resolvedPath}`.replace(/([^:]\/)\/+/g, '$1');
  }

  function buildResolverAssetUrl(icon, format, packageRecord, definition) {
    const normalizedFormat = normalizeFormatKey(format);
    const resolverBase = interpolateResolverPath(String(definition?.base || '').trim(), {
      routeKey: icon?.routeKey,
      name: icon?.name,
      provider: icon?.provider,
      branch: packageRecord?.branch || definition?.branch || 'main',
    }).replace(/\/+$/, '');
    if (!resolverBase) return null;

    const pathTemplate = definition?.paths?.[normalizedFormat] || `${normalizedFormat}/{routeKey}.${normalizedFormat}`;
    const resolvedPath = interpolateResolverPath(pathTemplate, {
      routeKey: icon.routeKey,
      name: icon.name,
      provider: icon.provider,
      branch: packageRecord?.branch || definition?.branch || 'main',
    }).replace(/^\/+/, '');

    if (!resolvedPath) return null;
    return `${resolverBase}/${resolvedPath}`.replace(/([^:]\/)\/+/g, '$1');
  }

  function resolveAssetUrls(icon, format) {
    const definition = getResolverDefinition(icon);
    const packageRecord = getPackageRecord(icon);
    const normalizedFormat = normalizeFormatKey(format);

    if (!icon) {
      logAssetResolutionFailure(icon, normalizedFormat, 'icon_record_missing');
      return null;
    }

    if (!icon.routeKey) {
      logAssetResolutionFailure(icon, normalizedFormat, 'route_key_missing');
      return null;
    }

    if (!packageRecord) {
      logAssetResolutionFailure(icon, normalizedFormat, 'package_missing');
      return [];
    }

    const candidateUrls = [];

    if (definition) {
      const resolverUrl = buildResolverAssetUrl(icon, normalizedFormat, packageRecord, definition);
      if (resolverUrl) {
        candidateUrls.push(resolverUrl);
      }
    }

    const packageUrl = buildPackageAssetUrl(icon, normalizedFormat, packageRecord, definition);
    if (packageUrl && !candidateUrls.includes(packageUrl)) {
      candidateUrls.push(packageUrl);
    }

    if (candidateUrls.length === 0) {
      logAssetResolutionFailure(icon, normalizedFormat, 'source_url_missing', {
        packageKey: packageRecord.key || null,
        resolverKey: definition?.key || null,
        sourceUrl: packageRecord.sourceUrl || null,
      });
      return [];
    }

    return candidateUrls;
  }

  function resolveAssetUrl(icon, format) {
    const candidateUrls = resolveAssetUrls(icon, format);
    return candidateUrls[0] || null;
  }

  async function getSvgText(icon) {
    if (icon?.svgCode) return icon.svgCode.trim();
    if (!icon) throw new Error('Icon record is missing.');
    if (svgTextCache.has(icon.id)) return svgTextCache.get(icon.id);

    const svgUrls = resolveAssetUrls(icon, 'svg');
    if (svgUrls.length === 0) throw new Error(`SVG URL could not be resolved for ${icon.name}.`);

    let lastStatus = null;

    for (const svgUrl of svgUrls) {
      const response = await fetch(svgUrl, {
        headers: { Accept: 'image/svg+xml,text/plain;q=0.9,*/*;q=0.8' }
      });

      if (!response.ok) {
        lastStatus = response.status;
        continue;
      }

      const svgText = (await response.text()).trim();
      svgTextCache.set(icon.id, svgText);
      return svgText;
    }

    console.error('[Icon Arena] SVG fetch failed for all candidate URLs.', {
      iconId: icon.id,
      iconName: icon.name,
      sourcePackageKey: icon.sourcePackageKey || null,
      routeKey: icon.routeKey || null,
      candidateUrls: svgUrls,
      lastStatus,
    });
    throw new Error(`SVG request failed for ${icon.name}.`);
  }

  async function getPngBlob(icon) {
    const pngUrls = resolveAssetUrls(icon, 'png');
    if (pngUrls.length === 0) throw new Error(`PNG URL could not be resolved for ${icon.name}.`);

    let lastStatus = null;

    for (const pngUrl of pngUrls) {
      const response = await fetch(pngUrl);
      if (!response.ok) {
        lastStatus = response.status;
        continue;
      }
      return response.blob();
    }

    console.error('[Icon Arena] PNG fetch failed for all candidate URLs.', {
      iconId: icon.id,
      iconName: icon.name,
      sourcePackageKey: icon.sourcePackageKey || null,
      routeKey: icon.routeKey || null,
      candidateUrls: pngUrls,
      lastStatus,
    });
    throw new Error(`PNG request failed for ${icon.name}.`);
  }

  async function getWebpBlob(icon) {
    const webpUrls = resolveAssetUrls(icon, 'webp');
    if (webpUrls.length === 0) throw new Error(`WEBP URL could not be resolved for ${icon.name}.`);

    let lastStatus = null;

    for (const webpUrl of webpUrls) {
      const response = await fetch(webpUrl);
      if (!response.ok) {
        lastStatus = response.status;
        continue;
      }
      return response.blob();
    }

    console.error('[Icon Arena] WEBP fetch failed for all candidate URLs.', {
      iconId: icon.id,
      iconName: icon.name,
      sourcePackageKey: icon.sourcePackageKey || null,
      routeKey: icon.routeKey || null,
      candidateUrls: webpUrls,
      lastStatus,
    });
    throw new Error(`WEBP request failed for ${icon.name}.`);
  }

  async function getSvgBlob(icon) {
    const svgText = await getSvgText(icon);
    return new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
  }

  async function getSvgTextForRouteKey(icon, routeKey) {
    const iconVariant = { ...icon, routeKey };
    const svgUrls = resolveAssetUrls(iconVariant, 'svg');
    if (svgUrls.length === 0) return null;

    for (const svgUrl of svgUrls) {
      const response = await fetch(svgUrl, {
        headers: { Accept: 'image/svg+xml,text/plain;q=0.9,*/*;q=0.8' }
      });
      if (!response.ok) {
        if (response.status === 404) {
          continue;
        }
        continue;
      }

      return (await response.text()).trim();
    }

    return null;
  }

  function getGoogleMaterialRouteParts(icon) {
    const parts = String(icon?.routeKey || '').split('/');
    if (parts.length !== 4) return null;
    return {
      category: parts[0],
      iconName: parts[1],
      styleFamily: parts[2],
      size: parts[3],
    };
  }

  function getAndroidStyleSuffix(icon) {
    const styleFamily = getGoogleMaterialRouteParts(icon)?.styleFamily || '';
    switch (styleFamily) {
      case 'materialicons':
        return 'filled';
      case 'materialiconsoutlined':
        return 'outlined';
      case 'materialiconsround':
        return 'round';
      case 'materialiconssharp':
        return 'sharp';
      case 'materialiconstwotone':
        return 'twotone';
      default:
        return 'icon';
    }
  }

  function sanitizeAndroidDrawableName(icon) {
    const routeParts = getGoogleMaterialRouteParts(icon);
    const iconName = routeParts?.iconName || slugify(icon?.name || '').replace(/-/g, '_');
    let resourceName = String(iconName || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '');

    if (!resourceName) {
      resourceName = 'ic_icon_arena';
    }

    if (!/^[a-z_]/.test(resourceName)) {
      resourceName = `ic_${resourceName}`;
    }

    const styleSuffix = getAndroidStyleSuffix(icon);
    return `${resourceName}_${styleSuffix}`;
  }

  function escapeXmlAttribute(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function normalizeSvgColor(value) {
    const raw = String(value || '').trim();
    if (!raw || raw.toLowerCase() === 'currentcolor') return '#000000';

    const lower = raw.toLowerCase();
    if (lower === 'none') return null;
    if (lower === 'black') return '#000000';
    if (lower === 'white') return '#ffffff';

    const rgbMatch = lower.match(/^rgba?\(([^)]+)\)$/);
    if (rgbMatch) {
      const parts = rgbMatch[1].split(',').map((part) => part.trim());
      if (parts.length >= 3) {
        const r = Math.max(0, Math.min(255, Number.parseInt(parts[0], 10) || 0));
        const g = Math.max(0, Math.min(255, Number.parseInt(parts[1], 10) || 0));
        const b = Math.max(0, Math.min(255, Number.parseInt(parts[2], 10) || 0));
        return `#${[r, g, b].map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
      }
    }

    if (/^#[0-9a-f]{3}$/i.test(raw) || /^#[0-9a-f]{6}$/i.test(raw) || /^#[0-9a-f]{8}$/i.test(raw)) {
      return raw;
    }

    return '#000000';
  }

  function normalizeSvgAlpha(...values) {
    for (const value of values) {
      const normalized = String(value ?? '').trim();
      if (!normalized) continue;
      const parsed = Number.parseFloat(normalized);
      if (Number.isFinite(parsed)) {
        return Math.max(0, Math.min(1, parsed));
      }
    }
    return null;
  }

  function buildAndroidPathAttributes(pathNode) {
    const pathData = String(pathNode.getAttribute('d') || '').trim();
    if (!pathData) return null;

    const fill = normalizeSvgColor(pathNode.getAttribute('fill'));
    const stroke = normalizeSvgColor(pathNode.getAttribute('stroke'));
    const opacity = normalizeSvgAlpha(pathNode.getAttribute('opacity'));
    const fillAlpha = normalizeSvgAlpha(pathNode.getAttribute('fill-opacity'), opacity);
    const strokeAlpha = normalizeSvgAlpha(pathNode.getAttribute('stroke-opacity'), opacity);
    const fillRule = String(pathNode.getAttribute('fill-rule') || pathNode.getAttribute('clip-rule') || '').trim().toLowerCase();

    const attributes = [
      ['android:pathData', pathData],
    ];

    if (fill !== null) {
      attributes.push(['android:fillColor', fill || '#000000']);
      if (fillAlpha !== null && fillAlpha < 1) {
        attributes.push(['android:fillAlpha', fillAlpha]);
      }
    } else {
      attributes.push(['android:fillColor', '#00000000']);
    }

    if (stroke !== null) {
      attributes.push(['android:strokeColor', stroke || '#000000']);
      const strokeWidth = String(pathNode.getAttribute('stroke-width') || '').trim();
      if (strokeWidth) {
        attributes.push(['android:strokeWidth', strokeWidth]);
      }
      if (strokeAlpha !== null && strokeAlpha < 1) {
        attributes.push(['android:strokeAlpha', strokeAlpha]);
      }

      const lineCap = String(pathNode.getAttribute('stroke-linecap') || '').trim();
      if (lineCap) {
        attributes.push(['android:strokeLineCap', lineCap]);
      }

      const lineJoin = String(pathNode.getAttribute('stroke-linejoin') || '').trim();
      if (lineJoin) {
        attributes.push(['android:strokeLineJoin', lineJoin]);
      }

      const miterLimit = String(pathNode.getAttribute('stroke-miterlimit') || '').trim();
      if (miterLimit) {
        attributes.push(['android:strokeMiterLimit', miterLimit]);
      }
    }

    if (fillRule === 'evenodd') {
      attributes.push(['android:fillType', 'evenOdd']);
    }

    return attributes;
  }

  function convertSvgToAndroidVectorDrawable(svgText) {
    const parser = new DOMParser();
    const svgDocument = parser.parseFromString(svgText, 'image/svg+xml');
    const parserError = svgDocument.querySelector('parsererror');
    if (parserError) {
      throw new Error('SVG parsing failed for Android drawable generation.');
    }

    const svgRoot = svgDocument.documentElement;
    const viewBox = String(svgRoot.getAttribute('viewBox') || '').trim();
    const viewBoxParts = viewBox.split(/\s+/).map((part) => Number.parseFloat(part));
    const viewportWidth = Number.isFinite(viewBoxParts[2]) ? viewBoxParts[2] : Number.parseFloat(svgRoot.getAttribute('width') || '24') || 24;
    const viewportHeight = Number.isFinite(viewBoxParts[3]) ? viewBoxParts[3] : Number.parseFloat(svgRoot.getAttribute('height') || '24') || 24;

    const pathNodes = Array.from(svgRoot.querySelectorAll('path'));
    const paths = pathNodes
      .map(buildAndroidPathAttributes)
      .filter(Boolean)
      .map((attributes) => {
        const serialized = attributes
          .map(([key, value]) => `${key}="${escapeXmlAttribute(value)}"`)
          .join('\n        ');
        return `    <path\n        ${serialized} />`;
      });

    if (paths.length === 0) {
      throw new Error('No supported SVG paths were found for Android drawable generation.');
    }

    return [
      '<?xml version="1.0" encoding="utf-8"?>',
      '<vector xmlns:android="http://schemas.android.com/apk/res/android"',
      `    android:width="${viewportWidth}dp"`,
      `    android:height="${viewportHeight}dp"`,
      `    android:viewportWidth="${viewportWidth}"`,
      `    android:viewportHeight="${viewportHeight}">`,
      paths.join('\n'),
      '</vector>',
      '',
    ].join('\n');
  }

  async function downloadAndroidDrawables(icon) {
    if (!isGoogleMaterialIcon(icon)) {
      throw new Error('Android Drawables are available only for Google Material Icons.');
    }

    const JSZipRef = window.JSZip;
    if (!JSZipRef) {
      throw new Error('JSZip is not available in this browser session.');
    }

    const routeParts = getGoogleMaterialRouteParts(icon);
    if (!routeParts) {
      throw new Error('Google Material icon route parts are invalid.');
    }

    const styleFamilies = [
      'materialicons',
      'materialiconsoutlined',
      'materialiconsround',
      'materialiconssharp',
      'materialiconstwotone',
    ];

    const zip = new JSZipRef();
    const drawableFolder = zip.folder('drawable-anydpi-v24');

    const variantResults = await Promise.all(styleFamilies.map(async (styleFamily) => {
      const variantRouteKey = `${routeParts.category}/${routeParts.iconName}/${styleFamily}/${routeParts.size}`;
      const variantIcon = { ...icon, routeKey: variantRouteKey };
      const svgText = await getSvgTextForRouteKey(variantIcon, variantRouteKey);
      if (!svgText) return null;

      return {
        icon: variantIcon,
        xml: convertSvgToAndroidVectorDrawable(svgText),
      };
    }));

    const successfulVariants = variantResults.filter(Boolean);
    if (successfulVariants.length === 0) {
      throw new Error(`No Android drawable variants could be fetched for ${icon.name}.`);
    }

    successfulVariants.forEach((variant) => {
      const drawableName = sanitizeAndroidDrawableName(variant.icon);
      drawableFolder?.file(`${drawableName}.xml`, variant.xml);
    });

    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const zipFileName = `${slugify(icon.name || 'icon') || 'icon'}_drawables.zip`;
    triggerBlobDownload(zipBlob, zipFileName);
  }

  function getDownloadFileName(icon, extension) {
    const baseName = slugify(icon?.name || '') || icon?.routeKey || icon?.id || 'icon-arena-icon';
    return `${baseName}.${extension}`;
  }

  function triggerBlobDownload(blob, fileName) {
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 0);
  }

  async function copyTextToClipboard(text) {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }

    legacyCopyToClipboard(text);
  }

  async function copyImageBlobToClipboard(blob, mimeType) {
    if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
      throw new Error('Image clipboard writing is not supported in this browser.');
    }

    const normalizedBlob = blob.type === mimeType
      ? blob
      : new Blob([await blob.arrayBuffer()], { type: mimeType });

    if (typeof ClipboardItem.supports === 'function' && !ClipboardItem.supports(mimeType)) {
      throw new Error(`${mimeType} clipboard copying is not supported in this browser.`);
    }

    await navigator.clipboard.write([
      new ClipboardItem({
        [mimeType]: normalizedBlob,
      }),
    ]);
  }

  function getActivePreviewIcon() {
    return activePreviewIconId ? findIconById(activePreviewIconId) : null;
  }

  async function handlePreviewAction(actionKey) {
    const icon = getActivePreviewIcon();
    if (!icon) return;

    switch (actionKey) {
      case 'copy-svg-markup': {
        const svgText = await getSvgText(icon);
        await copyTextToClipboard(svgText);
        showToast(`SVG markup copied for "${icon.name}".`);
        return;
      }

      case 'download-svg-file': {
        const svgBlob = await getSvgBlob(icon);
        triggerBlobDownload(svgBlob, getDownloadFileName(icon, 'svg'));
        showToast(`SVG file download started for "${icon.name}".`);
        return;
      }

      case 'copy-svg-image': {
        const svgBlob = await getSvgBlob(icon);
        await copyImageBlobToClipboard(svgBlob, 'image/svg+xml');
        showToast(`SVG image copied for "${icon.name}".`);
        return;
      }

      case 'download-svg-image': {
        const svgBlob = await getSvgBlob(icon);
        triggerBlobDownload(svgBlob, getDownloadFileName(icon, 'svg'));
        showToast(`SVG image download started for "${icon.name}".`);
        return;
      }

      case 'copy-png-image': {
        const pngBlob = await getPngBlob(icon);
        await copyImageBlobToClipboard(pngBlob, 'image/png');
        showToast(`PNG image copied for "${icon.name}".`);
        return;
      }

      case 'download-png-file': {
        const pngBlob = await getPngBlob(icon);
        triggerBlobDownload(pngBlob, getDownloadFileName(icon, 'png'));
        showToast(`PNG file download started for "${icon.name}".`);
        return;
      }

      case 'copy-webp-image': {
        const webpBlob = await getWebpBlob(icon);
        await copyImageBlobToClipboard(webpBlob, 'image/webp');
        showToast(`WEBP image copied for "${icon.name}".`);
        return;
      }

      case 'download-webp-file': {
        const webpBlob = await getWebpBlob(icon);
        triggerBlobDownload(webpBlob, getDownloadFileName(icon, 'webp'));
        showToast(`WEBP file download started for "${icon.name}".`);
        return;
      }

      case 'download-android-drawables': {
        await downloadAndroidDrawables(icon);
        showToast(`Android Drawables ZIP download started for "${icon.name}".`);
        return;
      }

      default:
        return;
    }
  }

  async function handlePreviewActionClick(event) {
    const button = event.target.closest('[data-action-slot]');
    if (!button) return;

    const actionKey = String(button.dataset.actionSlot || '').trim();
    if (!actionKey) return;

    button.disabled = true;
    button.setAttribute('aria-busy', 'true');

    try {
      await handlePreviewAction(actionKey);
    } catch (error) {
      console.warn('[Icon Arena] Preview action failed.', error);
      showToast(`Action failed for the current icon.`, 'error');
    } finally {
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  }

  async function hydrateCardPreview(card, icon) {
    if (!card || !icon) return;
    if (card.dataset.previewHydrated === 'true' || card.dataset.previewLoading === 'true') return;
    if (failedPreviewIds.has(icon.id)) return;

    const slot = card.querySelector('[data-preview-slot="true"]');
    if (!slot) return;

    card.dataset.previewLoading = 'true';

    try {
      const capabilities = getIconCapabilities(icon, 'card');

      for (const format of capabilities.preview.candidates) {
        if (format === 'png') {
          const pngUrl = resolveAssetUrl(icon, 'png');
          if (!pngUrl) continue;
          slot.outerHTML = `<img class="icon-card__asset icon-card__asset--raster" src="${escapeHtml(pngUrl)}" alt="" loading="lazy" decoding="async" aria-hidden="true" />`;
          card.dataset.previewHydrated = 'true';
          return;
        }

        if (format === 'svg') {
          const svgText = await getSvgText(icon);
          const safeSvgMarkup = sanitizeSvgMarkup(svgText);
          if (!safeSvgMarkup) continue;
          slot.outerHTML = safeSvgMarkup;
          card.dataset.previewHydrated = 'true';
          return;
        }
      }

      throw new Error(`No previewable asset could be rendered for ${icon.name}.`);
    } catch (_) {
      failedPreviewIds.add(icon.id);
      slot.innerHTML = '';
      card.dataset.previewHydrated = 'false';
    } finally {
      delete card.dataset.previewLoading;
    }
  }

  async function buildPreviewVisualMarkup(icon) {
    const capabilities = getIconCapabilities(icon, 'modal');

    for (const format of capabilities.preview.candidates) {
      if (format === 'png') {
        const pngUrl = resolveAssetUrl(icon, 'png');
        if (!pngUrl) continue;
        return `<img class="preview-card__asset" src="${escapeHtml(pngUrl)}" alt="" loading="eager" decoding="async" aria-hidden="true" />`;
      }

      if (format === 'svg') {
        const svgText = await getSvgText(icon);
        const safeSvgMarkup = sanitizeSvgMarkup(svgText);
        if (!safeSvgMarkup) continue;
        return safeSvgMarkup.replace('icon-card__asset', 'preview-card__asset');
      }
    }

    throw new Error(`No previewable asset could be resolved for ${icon.name}.`);
  }

  async function openPreviewModal(iconId) {
    const icon = findIconById(iconId);
    if (!icon || !previewModal || !previewVisual) return;

    activePreviewIconId = icon.id;
    if (previewTitle) {
      previewTitle.textContent = `${icon.name} preview`;
    }
    previewVisual.innerHTML = '<div class="icon-card__preview-slot" aria-hidden="true"></div>';
    if (previewMeta) {
      previewMeta.innerHTML = buildPreviewMetaMarkup(icon);
    }
    if (previewActions) {
      previewActions.innerHTML = buildPreviewActionsMarkup(icon);
    }
    previewModal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';

    try {
      const markup = await buildPreviewVisualMarkup(icon);
      if (activePreviewIconId !== icon.id) return;
      previewVisual.innerHTML = markup;
    } catch (_) {
      if (activePreviewIconId !== icon.id) return;
      previewVisual.innerHTML = '';
      showToast(`Preview for "${icon.name}" is not available right now.`, 'error');
    }
  }

  function closePreviewModal() {
    activePreviewIconId = null;
    if (previewModal) {
      previewModal.classList.add('hidden');
    }
    if (previewTitle) {
      previewTitle.textContent = 'Icon preview';
    }
    if (previewVisual) {
      previewVisual.innerHTML = '';
    }
    if (previewMeta) {
      previewMeta.innerHTML = '';
    }
    if (previewActions) {
      previewActions.innerHTML = '';
    }
    document.body.style.overflow = sidebar.classList.contains('is-open') ? 'hidden' : '';
  }

  function hydrateRenderedPreviews() {
    disconnectPreviewObserver();

    const cards = Array.from(iconGrid.querySelectorAll('.icon-card'));
    if (cards.length === 0) return;

    if (typeof IntersectionObserver !== 'function') {
      cards.slice(0, 12).forEach((card) => {
        const icon = findIconById(card.dataset.id);
        hydrateCardPreview(card, icon);
      });
      return;
    }

    previewObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const card = entry.target;
        const icon = findIconById(card.dataset.id);
        hydrateCardPreview(card, icon);
        previewObserver?.unobserve(card);
      });
    }, {
      root: null,
      rootMargin: '240px 0px',
      threshold: 0.01
    });

    cards.forEach((card) => previewObserver.observe(card));
  }

  async function submitSearch() {
    const normalizedQuery = searchInput.value.trim();

    state.query = normalizedQuery;
    currentPage = 1;
    await render();
  }

  searchInput.addEventListener('input', syncSearchControls);

  searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    submitSearch();
  });

  searchClear.addEventListener('click', () => {
    searchInput.value = '';
    state.query = '';
    currentPage = 1;
    syncSearchControls();
    searchInput.focus();
    render();
  });

  bindFilterCheckboxes();



  function resetAllFilters() {

    state.query = '';
    state.categories.clear();
    state.styles.clear();
    state.formats.clear();
    state.colorModes.clear();
    state.collection = '';
    currentPage = 1;


    searchInput.value = '';
    syncSearchControls();
    filterCheckboxes.forEach(cb => { cb.checked = false; });

    window.history.replaceState({}, '', '/');
    syncTopResetVisibility();
    render();
  }

  sidebarReset.addEventListener('click', resetAllFilters);
  topReset?.addEventListener('click', resetAllFilters);

  bindFilterToggles();



  function openSidebar() {
    sidebar.classList.add('is-open');
    sidebarOverlay.classList.add('is-visible');
    btnMenu.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
  }

  function closeSidebar() {
    sidebar.classList.remove('is-open');
    sidebarOverlay.classList.remove('is-visible');
    btnMenu.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  }

  btnMenu.addEventListener('click', () => {
    if (sidebar.classList.contains('is-open')) {
      closeSidebar();
    } else {
      openSidebar();
    }
  });

  sidebarOverlay.addEventListener('click', closeSidebar);
  previewBackdrop?.addEventListener('click', closePreviewModal);
  previewClose?.addEventListener('click', closePreviewModal);
  previewActions?.addEventListener('click', (event) => {
    handlePreviewActionClick(event);
  });


  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && previewModal && !previewModal.classList.contains('hidden')) {
      closePreviewModal();
      return;
    }
    if (e.key === 'Escape' && sidebar.classList.contains('is-open')) {
      closeSidebar();
    }
  });


  const mobileQuery = window.matchMedia('(max-width: 768px)');
  mobileQuery.addEventListener('change', mq => {
    if (!mq.matches) closeSidebar();
  });





  function showToast(message, type = 'success', duration = 3000) {
    const icons = {
      success: `<svg class="toast__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
      info:    `<svg class="toast__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
      error:   `<svg class="toast__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`,
    };

    const toast = document.createElement('div');
    toast.className = `toast toast--${type}`;
    toast.innerHTML = `${icons[type] || icons.info}<span>${escapeHtml(message)}</span>`;
    toastContainer.appendChild(toast);


    const removeToast = () => {
      toast.classList.add('removing');
      toast.addEventListener('animationend', () => toast.remove(), { once: true });
    };

    const timer = setTimeout(removeToast, duration);


    toast.addEventListener('click', () => {
      clearTimeout(timer);
      removeToast();
    });
  }



  function escapeHtml(str) {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
    return String(str).replace(/[&<>"']/g, m => map[m]);
  }

  function sanitizeSvgMarkup(svgText) {
    if (typeof svgText !== 'string' || !svgText.trim()) return null;

    const parser = new DOMParser();
    const doc = parser.parseFromString(svgText, 'image/svg+xml');
    const svg = doc.documentElement;

    if (!svg || svg.nodeName.toLowerCase() !== 'svg') return null;
    if (doc.querySelector('parsererror')) return null;

    svg.removeAttribute('width');
    svg.removeAttribute('height');
    svg.removeAttribute('x');
    svg.removeAttribute('y');
    svg.setAttribute('preserveAspectRatio', svg.getAttribute('preserveAspectRatio') || 'xMidYMid meet');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('viewBox', svg.getAttribute('viewBox') || '0 0 64 64');
    svg.classList.add('icon-card__asset');

    return svg.outerHTML;
  }

  function slugify(value) {
    return String(value)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function getTotalPages() {
    return Math.max(1, totalPages);
  }

  function getVisiblePageNumbers(totalPages) {
    const radius = 2;
    const start = Math.max(1, currentPage - radius);
    const end = Math.min(totalPages, currentPage + radius);
    const pages = [];

    for (let page = start; page <= end; page += 1) {
      pages.push(page);
    }

    return pages;
  }

  function renderPagination() {
    const totalPages = getTotalPages();

    if (filteredIcons.length === 0 || totalPages <= 1) {
      pagination.classList.add('hidden');
      pagination.innerHTML = '';
      return;
    }

    const pages = getVisiblePageNumbers(totalPages);
    const numberButtons = pages.map((page) => `
      <button
        type="button"
        class="pagination__button ${page === currentPage ? 'is-active' : ''}"
        data-page="${page}"
        aria-label="Go to page ${page}"
        aria-current="${page === currentPage ? 'page' : 'false'}">${page}</button>
    `).join('');

    pagination.innerHTML = `
      <button type="button"
              class="pagination__button pagination__button--nav"
              data-page-action="prev"
              ${currentPage === 1 ? 'disabled' : ''}
              aria-label="Go to previous page">Previous</button>
      ${pages[0] > 1 ? `<button type="button" class="pagination__button" data-page="1" aria-label="Go to page 1">1</button>${pages[0] > 2 ? '<span class="pagination__ellipsis">...</span>' : ''}` : ''}
      ${numberButtons}
      ${pages[pages.length - 1] < totalPages ? `${pages[pages.length - 1] < totalPages - 1 ? '<span class="pagination__ellipsis">...</span>' : ''}<button type="button" class="pagination__button" data-page="${totalPages}" aria-label="Go to page ${totalPages}">${totalPages}</button>` : ''}
      <button type="button"
              class="pagination__button pagination__button--nav"
              data-page-action="next"
              ${currentPage === totalPages ? 'disabled' : ''}
              aria-label="Go to next page">Next</button>
    `;

    pagination.classList.remove('hidden');

    pagination.querySelectorAll('[data-page]').forEach((button) => {
      button.addEventListener('click', () => {
        const page = Number(button.dataset.page);
        if (!Number.isFinite(page) || page === currentPage) return;
        currentPage = page;
        render();
        scrollToResultsTop();
      });
    });

    pagination.querySelectorAll('[data-page-action]').forEach((button) => {
      button.addEventListener('click', () => {
        const action = button.dataset.pageAction;
        if (action === 'prev' && currentPage > 1) {
          currentPage -= 1;
        } else if (action === 'next' && currentPage < totalPages) {
          currentPage += 1;
        } else {
          return;
        }

        render();
        scrollToResultsTop();
      });
    });
  }

  function scrollToResultsTop() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }



  function populateFilterCounts() {
    document.querySelectorAll('.filter-item').forEach((item) => {
      const checkbox = item.querySelector('.filter-checkbox');
      const countEl = item.querySelector('.filter-item__count');
      if (!checkbox || !countEl) return;

      const type = checkbox.dataset.filterType;
      const value = checkbox.dataset.filterValue;
      const count = getStatisticCount(type, value, '');
      countEl.textContent = count === '' ? '' : String(count);
    });
  }

  function syncThemeControls() {
    const themeEngine = window.GameHusTheme;
    const currentTheme = themeEngine?.getCurrentTheme?.() || 'dark';
    themeSwatches.forEach((button) => {
      const isActive = button.dataset.themeChoice === currentTheme;
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    });
  }

  function bindThemeControls() {
    const themeEngine = window.GameHusTheme;
    if (!themeEngine) return;
    themeSwatches.forEach((button) => {
      button.addEventListener('click', () => {
        const theme = String(button.dataset.themeChoice || '').trim().toLowerCase();
        if (!theme) return;
        themeEngine.setTheme(theme);
        syncThemeControls();
      });
    });
    syncThemeControls();
  }

  function closeThemeMenu() {
    if (!themeMenuButton || !themeMenuPopover) return;
    themeMenuButton.setAttribute('aria-expanded', 'false');
    themeMenuPopover.classList.add('hidden');
  }

  function openThemeMenu() {
    if (!themeMenuButton || !themeMenuPopover) return;
    themeMenuButton.setAttribute('aria-expanded', 'true');
    themeMenuPopover.classList.remove('hidden');
  }

  function bindThemeMenu() {
    if (!themeMenu || !themeMenuButton || !themeMenuPopover) return;

    themeMenuButton.addEventListener('click', (event) => {
      event.stopPropagation();
      const isOpen = themeMenuButton.getAttribute('aria-expanded') === 'true';
      if (isOpen) {
        closeThemeMenu();
      } else {
        openThemeMenu();
      }
    });

    themeMenuPopover.addEventListener('click', (event) => {
      event.stopPropagation();
    });

    document.addEventListener('click', (event) => {
      if (!themeMenu.contains(event.target)) {
        closeThemeMenu();
      }
    });
  }

  function applyStateFromUrl() {
    const url = new URL(window.location.href);
    const query = String(url.searchParams.get('q') || '').trim();
    const category = String(url.searchParams.get('category') || '').trim();
    const style = String(url.searchParams.get('style') || '').trim();
    const colorMode = String(url.searchParams.get('color_mode') || '').trim();
    const formatCsv = String(url.searchParams.get('format') || '').trim();
    const collection = String(url.searchParams.get('collection') || '').trim();
    const pageFromUrl = Number.parseInt(String(url.searchParams.get('page') || '1'), 10);

    state.query = query;
    state.categories.clear();
    state.styles.clear();
    state.formats.clear();
    state.colorModes.clear();
    state.collection = '';

    if (category) state.categories.add(category);
    if (style) state.styles.add(style);
    if (colorMode) state.colorModes.add(colorMode);
    if (collection) state.collection = collection;
    if (formatCsv) {
      formatCsv.split(',').map((entry) => entry.trim().toUpperCase()).filter(Boolean).forEach((format) => {
        state.formats.add(format);
      });
    }

    currentPage = Number.isFinite(pageFromUrl) && pageFromUrl > 0 ? pageFromUrl : 1;

    searchInput.value = query;
    syncFilterCheckboxesFromState();
  }

  function bindHomeLinks() {
    homeLinks.forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        resetAllFilters();
        window.history.replaceState({}, '', '/');
      });
    });
  }



  async function init() {
    applyStateFromUrl();
    populateFilterCounts();
    bindThemeControls();
    bindThemeMenu();
    bindHomeLinks();
    syncSearchControls();
    searchInput.placeholder = 'Search icons by name, tag...';

    try {
      const bootstrapPayload = await fetchBootstrapData();
      console.log(
        `%cIcon Arena bootstrap%c - /api/bootstrap loaded.`,
        'color:#6C63FF;font-weight:bold;font-size:13px;',
        'color:#9898B2;font-size:12px;'
      );

      const packageCount = Array.isArray(bootstrapPayload?.packages) ? bootstrapPayload.packages.length : 0;
      searchInput.placeholder = packageCount > 0
        ? 'Search icons by name, tag...'
        : 'Search icons...';

      populateFilterCounts();
    } catch (error) {
      runtimeState.bootstrap.ready = false;
      runtimeState.bootstrap.summary = null;
      runtimeState.bootstrap.data = null;
      console.warn('[Icon Arena] Bootstrap request failed.', error);
      showToast('Bootstrap request failed.', 'error');
    }

    try {
      await fetchHomepageBrowseManifest();
    } catch (error) {
      runtimeState.homepage.ready = false;
      runtimeState.homepage.manifest = null;
      runtimeState.homepage.mode = 'legacy';
      console.warn('[Icon Arena] Homepage browse manifest request failed.', error);
    }

    await render();

    console.log(
      `%cIcon Arena%c - thin client mode active. Results now load from the Worker API.`,
      'color:#6C63FF;font-weight:bold;font-size:14px;',
      'color:#9898B2;font-size:13px;'
    );
  }

  init();

});

