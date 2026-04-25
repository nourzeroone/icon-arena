PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS facet_definitions (
  key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  type TEXT NOT NULL,
  scope TEXT NOT NULL,
  is_filterable INTEGER NOT NULL DEFAULT 0,
  is_searchable INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS icon_facets (
  icon_id TEXT NOT NULL,
  facet_key TEXT NOT NULL,
  facet_value TEXT NOT NULL,
  PRIMARY KEY (icon_id, facet_key, facet_value),
  FOREIGN KEY (icon_id) REFERENCES icons(id) ON DELETE CASCADE,
  FOREIGN KEY (facet_key) REFERENCES facet_definitions(key)
);

CREATE TABLE IF NOT EXISTS package_facets (
  package_key TEXT NOT NULL,
  facet_key TEXT NOT NULL,
  facet_value TEXT NOT NULL,
  PRIMARY KEY (package_key, facet_key, facet_value),
  FOREIGN KEY (package_key) REFERENCES packages(key) ON DELETE CASCADE,
  FOREIGN KEY (facet_key) REFERENCES facet_definitions(key)
);

CREATE INDEX IF NOT EXISTS idx_icon_facets_key_value ON icon_facets(facet_key, facet_value);
CREATE INDEX IF NOT EXISTS idx_icon_facets_icon_id ON icon_facets(icon_id);
CREATE INDEX IF NOT EXISTS idx_package_facets_key_value ON package_facets(facet_key, facet_value);
