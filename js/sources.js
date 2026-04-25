document.addEventListener('DOMContentLoaded', () => {
  const sourcesGrid = document.getElementById('sources-grid');
  const API_CACHE_VERSION = '20260422_001';

  function escapeHtml(value) {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
    return String(value ?? '').replace(/[&<>"']/g, (char) => map[char]);
  }

  function renderState(title, description) {
    sourcesGrid.innerHTML = `
      <article class="sources-empty-state">
        <h3 class="sources-empty-state__title">${escapeHtml(title)}</h3>
        <p class="sources-empty-state__description">${escapeHtml(description)}</p>
      </article>
    `;
  }

  function buildLicenseLabel(license) {
    if (!license) return 'License unavailable';
    if (license.spdx) return `${license.name} (${license.spdx})`;
    return license.name || 'License unavailable';
  }

  function buildSourceCardMarkup(source, license) {
    const sourceUrl = source.sourceUrl || '#';
    const licenseUrl = license?.url || '';
    const licenseLabel = buildLicenseLabel(license);

    return `
      <article class="source-card">
        <div class="source-card__body">
          <div class="source-card__meta-row">
            <span class="source-card__status">${escapeHtml(source.status || 'active')}</span>
          </div>
          <h3 class="source-card__title">${escapeHtml(source.name)}</h3>
          <div class="source-card__group">
            <p class="source-card__label">Official link</p>
            <a class="source-card__link" href="${escapeHtml(sourceUrl)}" target="_blank" rel="noreferrer noopener">${escapeHtml(sourceUrl)}</a>
          </div>
          <div class="source-card__group">
            <p class="source-card__label">License</p>
            ${licenseUrl
              ? `<a class="source-card__link" href="${escapeHtml(licenseUrl)}" target="_blank" rel="noreferrer noopener">${escapeHtml(licenseLabel)}</a>`
              : `<p class="source-card__text">${escapeHtml(licenseLabel)}</p>`
            }
          </div>
        </div>
      </article>
    `;
  }

  function buildDisplaySources(packages) {
    const directSources = [];
    const iconifyPackages = [];

    packages.forEach((source) => {
      if (source?.providerKey === 'iconify') {
        iconifyPackages.push(source);
        return;
      }
      directSources.push(source);
    });

    if (iconifyPackages.length > 0) {
      const firstPackage = iconifyPackages[0];
      directSources.push({
        key: 'iconify-runtime-unified',
        name: 'Iconify (Mirror-safe collections)',
        providerKey: 'iconify',
        sourceUrl: firstPackage.sourceUrl,
        licenseKey: firstPackage.licenseKey,
        status: firstPackage.status || 'active',
        notes: `Unified runtime exposure of ${iconifyPackages.length} approved Iconify release chunks.`,
      });
    }

    return directSources.sort((left, right) => String(left?.name || '').localeCompare(String(right?.name || '')));
  }

  async function fetchBootstrap() {
    const response = await fetch(`/api/bootstrap?_v=${API_CACHE_VERSION}`, {
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-cache',
        Pragma: 'no-cache',
      },
    });

    if (!response.ok) {
      throw new Error('Bootstrap request failed.');
    }

    return response.json();
  }

  async function init() {
    if (!sourcesGrid) return;

    renderState('Loading sources...', 'Please wait while Icon Arena fetches the current source and licensing references.');

    try {
      const payload = await fetchBootstrap();
      const packages = Array.isArray(payload?.sources)
        ? payload.sources
        : Array.isArray(payload?.packages)
          ? buildDisplaySources(payload.packages)
          : [];
      const licenses = Array.isArray(payload?.licenses) ? payload.licenses : [];
      const licensesByKey = new Map(licenses.map((license) => [license.key, license]));

      if (packages.length === 0) {
        renderState('No sources available', 'No source packages are currently available for display.');
        return;
      }

      sourcesGrid.innerHTML = packages
        .map((source) => buildSourceCardMarkup(source, licensesByKey.get(source.licenseKey)))
        .join('');
    } catch (error) {
      console.warn('[Icon Arena] Sources page bootstrap failed.', error);
      renderState('Could not load sources', 'The licensing and sources directory is temporarily unavailable.');
    }
  }

  init();
});
