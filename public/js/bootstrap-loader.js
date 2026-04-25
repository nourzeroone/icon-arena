'use strict';

(function initNour01UIBootstrap() {
  const files = [
    { key: 'manifest', path: 'data/manifest.json' },
    { key: 'packages', path: 'data/packages.json' },
    { key: 'licenses', path: 'data/licenses.json' }
  ];

  const cache = {
    manifest: null,
    packages: null,
    licenses: null
  };

  async function fetchJson(path) {
    const response = await fetch(path, { headers: { Accept: 'application/json' } });
    if (!response.ok) {
      throw new Error(`Failed to load ${path}`);
    }
    return response.json();
  }

  async function loadStaticData() {
    const summary = { ready: false, files: [] };

    for (const file of files) {
      try {
        const payload = await fetchJson(file.path);
        cache[file.key] = payload;
        summary.files.push({ name: file.path, state: 'Loaded' });
      } catch (_) {
        summary.files.push({ name: file.path, state: 'Missing or invalid' });
      }
    }

    summary.ready = summary.files.every((item) => item.state === 'Loaded');
    return summary;
  }

  function getState() {
    return {
      manifest: cache.manifest,
      packages: cache.packages,
      licenses: cache.licenses
    };
  }

  window.Nour01UIBootstrap = {
    loadStaticData,
    getState
  };
})();
