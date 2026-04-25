import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const publicDir = path.join(projectRoot, 'public');

const entriesToCopy = [
  'assets',
  'css',
  'data',
  'i18n',
  'js',
  'index.html',
  'sources.html',
  '404.html',
  '_headers',
  '_redirects'
];

mkdirSync(publicDir, { recursive: true });

for (const entry of readdirSync(publicDir)) {
  if (entry === '.gitkeep') {
    continue;
  }
  rmSync(path.join(publicDir, entry), { recursive: true, force: true });
}

for (const entry of entriesToCopy) {
  const source = path.join(projectRoot, entry);
  const target = path.join(publicDir, entry);
  if (!existsSync(source)) {
    continue;
  }
  cpSync(source, target, { recursive: true, force: true });
}

const rootFaviconSource = path.join(projectRoot, 'assets', 'favicon.ico');
const rootFaviconTarget = path.join(publicDir, 'favicon.ico');
if (existsSync(rootFaviconSource)) {
  copyFileSync(rootFaviconSource, rootFaviconTarget);
}

console.log(`Icon Arena public bundle synced to ${publicDir}`);
