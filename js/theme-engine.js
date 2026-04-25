'use strict';

(function () {
  const STORAGE_KEY = 'gamehus_theme';
  const DARK_MEDIA_QUERY = '(prefers-color-scheme: dark)';
  const ALLOWED_THEMES = [
    'light',
    'dark',
    'purple',
    'blue',
    'cyan',
    'teal',
    'green',
    'yellow',
    'orange',
    'red',
    'pink',
    'rose',
    'brown'
  ];
  const root = document.documentElement;
  const mediaQuery = typeof window.matchMedia === 'function'
    ? window.matchMedia(DARK_MEDIA_QUERY)
    : null;

  function normalizeTheme(value) {
    const normalized = String(value || '').trim().toLowerCase();
    return ALLOWED_THEMES.includes(normalized) ? normalized : 'dark';
  }

  function readStoredTheme() {
    try {
      const value = window.localStorage.getItem(STORAGE_KEY);
      return value == null ? null : normalizeTheme(value);
    } catch (_error) {
      return null;
    }
  }

  function writeStoredTheme(value) {
    try {
      window.localStorage.setItem(STORAGE_KEY, normalizeTheme(value));
    } catch (_error) {
    }
  }

  function hasStoredPreference() {
    return readStoredTheme() !== null;
  }

  function getSystemTheme() {
    if (!mediaQuery) return 'light';
    return mediaQuery.matches ? 'dark' : 'light';
  }

  function applyTheme(theme) {
    const normalized = normalizeTheme(theme);
    root.setAttribute('data-theme', normalized);
    return normalized;
  }

  function getCurrentTheme() {
    const current = normalizeTheme(root.getAttribute('data-theme'));
    if (ALLOWED_THEMES.includes(current)) return current;
    return applyTheme(getSystemTheme());
  }

  function initializeTheme() {
    const storedTheme = readStoredTheme();
    if (storedTheme) return applyTheme(storedTheme);
    return applyTheme(getSystemTheme());
  }

  function setTheme(theme) {
    const normalized = applyTheme(theme);
    writeStoredTheme(normalized);
    return normalized;
  }

  function toggleTheme() {
    const nextTheme = getCurrentTheme() === 'dark' ? 'light' : 'dark';
    return setTheme(nextTheme);
  }

  function handleSystemThemeChange(event) {
    if (hasStoredPreference()) return;
    applyTheme(event.matches ? 'dark' : 'light');
  }

  if (mediaQuery) {
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleSystemThemeChange);
    } else if (typeof mediaQuery.addListener === 'function') {
      mediaQuery.addListener(handleSystemThemeChange);
    }
  }

  initializeTheme();

  window.GameHusTheme = {
    ALLOWED_THEMES,
    STORAGE_KEY,
    applyTheme,
    getCurrentTheme,
    getSystemTheme,
    initializeTheme,
    setTheme,
    toggleTheme
  };
})();
