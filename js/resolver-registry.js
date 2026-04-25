'use strict';

(function initNour01UIResolverRegistry() {
  const registry = new Map();

  function register(definition) {
    if (!definition || !definition.key) {
      throw new Error('Resolver definition must include a key.');
    }
    registry.set(definition.key, definition);
    return definition;
  }

  function get(key) {
    return registry.get(key) || null;
  }

  function list() {
    return Array.from(registry.values());
  }

  function interpolate(template, values) {
    return String(template || '').replace(/\{(\w+)\}/g, (_, key) => {
      return Object.prototype.hasOwnProperty.call(values, key) ? String(values[key] ?? '') : '';
    });
  }

  function resolve(definition, iconRecord, format, packageRecord = {}) {
    if (!definition || !iconRecord || !format) return null;
    if (!iconRecord.formats || !iconRecord.formats[format]) return null;
    const pathTemplate = definition.paths?.[format];
    if (!pathTemplate) return null;
    const values = {
      routeKey: iconRecord.routeKey,
      name: iconRecord.name,
      provider: iconRecord.provider,
      branch: packageRecord.branch || definition.branch || ''
    };
    return `${definition.base}/${interpolate(pathTemplate, values)}`.replace(/([^:]\/)\/+/g, '$1');
  }

  window.Nour01UIResolvers = {
    register,
    get,
    list,
    resolve
  };

  register({
    key: 'dashboard-icons-gh-main',
    provider: 'db',
    strategy: 'jsdelivr-gh',
    base: 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons@{branch}',
    paths: {
      svg: 'svg/{routeKey}.svg',
      png: 'png/{routeKey}.png',
      webp: 'webp/{routeKey}.webp'
    },
    cardPreviewPriority: ['png', 'svg'],
    modalPreviewPriority: ['png', 'svg'],
    downloadFormats: ['svg', 'png', 'webp'],
    xmlMode: 'none'
  });

  register({
    key: 'feather-gh-main',
    provider: 'feather',
    strategy: 'jsdelivr-gh',
    base: 'https://cdn.jsdelivr.net/gh/feathericons/feather@{branch}',
    paths: {
      svg: 'icons/{routeKey}.svg'
    },
    cardPreviewPriority: ['svg'],
    modalPreviewPriority: ['svg'],
    downloadFormats: ['svg'],
    xmlMode: 'none'
  });

  register({
    key: 'flag-icons-gh-main',
    provider: 'flags',
    strategy: 'jsdelivr-gh',
    base: 'https://cdn.jsdelivr.net/gh/lipis/flag-icons@{branch}',
    paths: {
      svg: 'flags/4x3/{routeKey}.svg'
    },
    cardPreviewPriority: ['svg'],
    modalPreviewPriority: ['svg'],
    downloadFormats: ['svg'],
    xmlMode: 'none'
  });

  register({
    key: 'bootstrap-icons-gh-main',
    provider: 'bootstrap-icons',
    strategy: 'jsdelivr-gh',
    base: 'https://cdn.jsdelivr.net/gh/twbs/icons@{branch}',
    paths: {
      svg: 'icons/{routeKey}.svg'
    },
    cardPreviewPriority: ['svg'],
    modalPreviewPriority: ['svg'],
    downloadFormats: ['svg'],
    xmlMode: 'none'
  });

  register({
    key: 'tabler-icons-gh-main',
    provider: 'tabler-icons',
    strategy: 'jsdelivr-gh',
    base: 'https://cdn.jsdelivr.net/gh/tabler/tabler-icons@{branch}',
    paths: {
      svg: 'icons/{routeKey}.svg'
    },
    cardPreviewPriority: ['svg'],
    modalPreviewPriority: ['svg'],
    downloadFormats: ['svg'],
    xmlMode: 'none'
  });

  register({
    key: 'material-design-svg-gh-master',
    provider: 'mdi',
    strategy: 'jsdelivr-gh',
    base: 'https://cdn.jsdelivr.net/gh/Templarian/MaterialDesign-SVG@{branch}',
    paths: {
      svg: 'svg/{routeKey}.svg'
    },
    cardPreviewPriority: ['svg'],
    modalPreviewPriority: ['svg'],
    downloadFormats: ['svg'],
    xmlMode: 'none'
  });

  register({
    key: 'google-material-icons-gh-4.0.0',
    provider: 'google-material-icons',
    strategy: 'jsdelivr-gh',
    base: 'https://cdn.jsdelivr.net/gh/google/material-design-icons@{branch}',
    paths: {
      svg: 'src/{routeKey}.svg'
    },
    cardPreviewPriority: ['svg'],
    modalPreviewPriority: ['svg'],
    downloadFormats: ['svg'],
    xmlMode: 'none'
  });

  register({
    key: 'iconify-metadata-staging',
    provider: 'iconify',
    strategy: 'iconify-api',
    base: 'https://api.iconify.design',
    paths: {
      svg: '{routeKey}.svg'
    },
    cardPreviewPriority: ['svg'],
    modalPreviewPriority: ['svg'],
    downloadFormats: ['svg'],
    xmlMode: 'none'
  });
})();
