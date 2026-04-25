'use strict';

(function initNour01UISearchPipeline() {
  function normalizeQuery(query) {
    return String(query || '').trim().toLowerCase();
  }

  function pickShardKey(query) {
    const normalized = normalizeQuery(query);
    const first = normalized.charAt(0);
    return first || null;
  }

  async function run(query) {
    return {
      query: normalizeQuery(query),
      shardKey: pickShardKey(query),
      records: []
    };
  }

  window.Nour01UISearchPipeline = {
    normalizeQuery,
    pickShardKey,
    run
  };
})();
