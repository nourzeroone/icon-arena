'use strict';

(function initNour01I18n() {
  const STORAGE_KEY = 'nour01_lang';
  const DEFAULT_LANG = 'en';
  const catalogs = Object.create(null);
  const listeners = new Set();
  const MOJIBAKE_PATTERN = /[ÃÂØÙâ]/;
  const UTF8_DECODER = typeof TextDecoder !== 'undefined'
    ? new TextDecoder('utf-8', { fatal: false })
    : null;
  let activeLang = DEFAULT_LANG;

  function normalizeLang(value) {
    const normalized = String(value || '').trim().toLowerCase();
    return normalized || DEFAULT_LANG;
  }

  function getStoredLang() {
    try {
      return normalizeLang(window.localStorage?.getItem(STORAGE_KEY) || DEFAULT_LANG);
    } catch (_) {
      return DEFAULT_LANG;
    }
  }

  function interpolate(template, params = {}) {
    return String(template || '').replace(/\{(\w+)\}/g, (_, key) => {
      if (Object.prototype.hasOwnProperty.call(params, key)) {
        return String(params[key] ?? '');
      }
      return '';
    });
  }

  function repairMojibakeString(value) {
    const text = String(value ?? '');
    if (!text || !MOJIBAKE_PATTERN.test(text) || !UTF8_DECODER) {
      return text;
    }
    try {
      const bytes = Uint8Array.from(text, (char) => char.charCodeAt(0) & 0xff);
      const repaired = UTF8_DECODER.decode(bytes);
      if (
        /[\u0600-\u06FF]/.test(repaired) ||
        /[←→•]/.test(repaired) ||
        repaired.includes('·')
      ) {
        return repaired;
      }
    } catch (_) {}
    return text;
  }

  function normalizeMessages(messages) {
    if (typeof messages === 'string') {
      return repairMojibakeString(messages);
    }
    if (Array.isArray(messages)) {
      return messages.map((item) => normalizeMessages(item));
    }
    if (!messages || typeof messages !== 'object') {
      return messages;
    }
    const normalized = {};
    Object.entries(messages).forEach(([key, value]) => {
      normalized[key] = normalizeMessages(value);
    });
    return normalized;
  }

  function resolveValue(key, lang) {
    const normalizedLang = normalizeLang(lang || activeLang);
    const primaryCatalog = catalogs[normalizedLang] || {};
    const fallbackCatalog = catalogs[DEFAULT_LANG] || {};
    return primaryCatalog[key] ?? fallbackCatalog[key];
  }

  function setNodeText(node, value) {
    if (!node) return;
    node.textContent = value;
  }

  function setNodeAttr(node, attrName, key) {
    if (!node || !attrName || !key) return;
    node.setAttribute(attrName, t(key));
  }

  function apply(root = document) {
    if (!root?.querySelectorAll) return;

    root.querySelectorAll('[data-i18n-text]').forEach((node) => {
      const key = node.getAttribute('data-i18n-text');
      if (key) setNodeText(node, t(key));
    });

    root.querySelectorAll('[data-i18n-placeholder]').forEach((node) => {
      const key = node.getAttribute('data-i18n-placeholder');
      if (key) setNodeAttr(node, 'placeholder', key);
    });

    root.querySelectorAll('[data-i18n-title]').forEach((node) => {
      const key = node.getAttribute('data-i18n-title');
      if (key) setNodeAttr(node, 'title', key);
    });

    root.querySelectorAll('[data-i18n-alt]').forEach((node) => {
      const key = node.getAttribute('data-i18n-alt');
      if (key) setNodeAttr(node, 'alt', key);
    });

    root.querySelectorAll('[data-i18n-aria-label]').forEach((node) => {
      const key = node.getAttribute('data-i18n-aria-label');
      if (key) setNodeAttr(node, 'aria-label', key);
    });

    root.querySelectorAll('[data-i18n-content]').forEach((node) => {
      const key = node.getAttribute('data-i18n-content');
      if (key) setNodeAttr(node, 'content', key);
    });
  }

  function setLang(lang) {
    activeLang = normalizeLang(lang);
    try {
      window.localStorage?.setItem(STORAGE_KEY, activeLang);
    } catch (_) {}
    if (document?.documentElement) {
      document.documentElement.lang = activeLang;
    }
    if (document?.body) {
      document.body.dataset.lang = activeLang;
    }
    apply(document);
    listeners.forEach((listener) => {
      try {
        listener(activeLang);
      } catch (error) {
        console.warn('[Nour01I18n] listener failed', error);
      }
    });
    return activeLang;
  }

  function register(lang, messages = {}) {
    const normalizedLang = normalizeLang(lang);
    catalogs[normalizedLang] = {
      ...(catalogs[normalizedLang] || {}),
      ...(messages && typeof messages === 'object' ? normalizeMessages(messages) : {})
    };
    return catalogs[normalizedLang];
  }

  function t(key, params = {}, fallback = '') {
    const resolved = resolveValue(key, activeLang);
    if (resolved == null) return fallback || key;
    return interpolate(resolved, params);
  }

  function onChange(listener) {
    if (typeof listener !== 'function') return () => {};
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  const api = {
    register,
    t,
    apply,
    setLang,
    getLang() {
      return activeLang;
    },
    getDir() {
      return activeLang === 'ar' ? 'rtl' : 'ltr';
    },
    onChange
  };

  activeLang = getStoredLang();
  window.Nour01I18n = api;
  window.GHI18n = api;
  document.addEventListener('DOMContentLoaded', () => {
    document.documentElement.dir = activeLang === 'ar' ? 'rtl' : 'ltr';
    setLang(activeLang);
  });
})();
