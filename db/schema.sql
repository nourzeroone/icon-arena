PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS licenses (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  spdx TEXT,
  url TEXT
);

CREATE TABLE IF NOT EXISTS packages (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  provider_key TEXT NOT NULL,
  resolver_key TEXT NOT NULL,
  source_url TEXT NOT NULL,
  license_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  branch TEXT,
  notes TEXT,
  FOREIGN KEY (license_key) REFERENCES licenses(key)
);

CREATE TABLE IF NOT EXISTS icons (
  id TEXT PRIMARY KEY,
  package_key TEXT NOT NULL,
  route_key TEXT NOT NULL,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  category TEXT,
  style TEXT,
  color_mode TEXT,
  preview_policy TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (package_key) REFERENCES packages(key)
);

CREATE TABLE IF NOT EXISTS icon_formats (
  icon_id TEXT NOT NULL,
  format TEXT NOT NULL,
  is_available INTEGER NOT NULL DEFAULT 1,
  can_copy_markup INTEGER NOT NULL DEFAULT 0,
  can_copy_image INTEGER NOT NULL DEFAULT 0,
  can_download_file INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (icon_id, format),
  FOREIGN KEY (icon_id) REFERENCES icons(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS icon_tags (
  icon_id TEXT NOT NULL,
  tag TEXT NOT NULL,
  PRIMARY KEY (icon_id, tag),
  FOREIGN KEY (icon_id) REFERENCES icons(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS icon_aliases (
  icon_id TEXT NOT NULL,
  alias TEXT NOT NULL,
  PRIMARY KEY (icon_id, alias),
  FOREIGN KEY (icon_id) REFERENCES icons(id) ON DELETE CASCADE
);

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

CREATE VIRTUAL TABLE IF NOT EXISTS icon_search USING fts5(
  icon_id UNINDEXED,
  name,
  tags,
  aliases,
  package_name
);

CREATE INDEX IF NOT EXISTS idx_icons_package_key ON icons(package_key);
CREATE INDEX IF NOT EXISTS idx_icons_category ON icons(category);
CREATE INDEX IF NOT EXISTS idx_icons_style ON icons(style);
CREATE INDEX IF NOT EXISTS idx_icons_color_mode ON icons(color_mode);
CREATE INDEX IF NOT EXISTS idx_icons_slug ON icons(slug);
CREATE INDEX IF NOT EXISTS idx_icons_category_style ON icons(category, style);
CREATE INDEX IF NOT EXISTS idx_icons_category_color_mode ON icons(category, color_mode);
CREATE INDEX IF NOT EXISTS idx_icons_style_color_mode ON icons(style, color_mode);

CREATE INDEX IF NOT EXISTS idx_icon_formats_format ON icon_formats(format);
CREATE INDEX IF NOT EXISTS idx_icon_formats_format_available ON icon_formats(format, is_available);

CREATE INDEX IF NOT EXISTS idx_icon_tags_tag ON icon_tags(tag);
CREATE INDEX IF NOT EXISTS idx_icon_aliases_alias ON icon_aliases(alias);
CREATE INDEX IF NOT EXISTS idx_icon_facets_key_value ON icon_facets(facet_key, facet_value);
CREATE INDEX IF NOT EXISTS idx_icon_facets_icon_id ON icon_facets(icon_id);
CREATE INDEX IF NOT EXISTS idx_package_facets_key_value ON package_facets(facet_key, facet_value);

CREATE TRIGGER IF NOT EXISTS trg_icons_set_updated_at
AFTER UPDATE ON icons
FOR EACH ROW
WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE icons
  SET updated_at = CURRENT_TIMESTAMP
  WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_icon_search_after_icons_insert
AFTER INSERT ON icons
FOR EACH ROW
BEGIN
  INSERT OR REPLACE INTO icon_search (rowid, icon_id, name, tags, aliases, package_name)
  VALUES (
    COALESCE((SELECT rowid FROM icon_search WHERE icon_id = NEW.id), NULL),
    NEW.id,
    NEW.name,
    COALESCE((SELECT GROUP_CONCAT(tag, ' ') FROM icon_tags WHERE icon_id = NEW.id), ''),
    COALESCE((SELECT GROUP_CONCAT(alias, ' ') FROM icon_aliases WHERE icon_id = NEW.id), ''),
    COALESCE((SELECT name FROM packages WHERE key = NEW.package_key), '')
  );
END;

CREATE TRIGGER IF NOT EXISTS trg_icon_search_after_icons_update
AFTER UPDATE ON icons
FOR EACH ROW
BEGIN
  INSERT OR REPLACE INTO icon_search (rowid, icon_id, name, tags, aliases, package_name)
  VALUES (
    COALESCE((SELECT rowid FROM icon_search WHERE icon_id = NEW.id), NULL),
    NEW.id,
    NEW.name,
    COALESCE((SELECT GROUP_CONCAT(tag, ' ') FROM icon_tags WHERE icon_id = NEW.id), ''),
    COALESCE((SELECT GROUP_CONCAT(alias, ' ') FROM icon_aliases WHERE icon_id = NEW.id), ''),
    COALESCE((SELECT name FROM packages WHERE key = NEW.package_key), '')
  );
END;

CREATE TRIGGER IF NOT EXISTS trg_icon_search_after_icons_delete
AFTER DELETE ON icons
FOR EACH ROW
BEGIN
  DELETE FROM icon_search WHERE icon_id = OLD.id;
END;
