import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';

const projectRoot = process.cwd();
const dataFile = path.join(projectRoot, 'js', 'data.js');
const packagesFile = path.join(projectRoot, 'data', 'packages.json');
const resolverFile = path.join(projectRoot, 'js', 'resolver-registry.js');
const reportDir = path.join(projectRoot, 'tmp-validation');

function parseArgs(argv) {
  const args = {
    start: 0,
    count: 100,
    timeoutMs: 12000,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const part = argv[i];
    const next = argv[i + 1];
    if (part === '--start' && next) {
      args.start = Number(next);
      i += 1;
    } else if (part === '--count' && next) {
      args.count = Number(next);
      i += 1;
    } else if (part === '--timeout' && next) {
      args.timeoutMs = Number(next);
      i += 1;
    }
  }

  return args;
}

async function loadIcons() {
  const source = await fs.readFile(dataFile, 'utf8');
  const transformed = source.replace(/^const ICONS_DATA\s*=\s*/u, 'globalThis.ICONS_DATA = ');
  const context = { globalThis: {} };
  vm.createContext(context);
  vm.runInContext(transformed, context, { filename: dataFile });
  return Array.isArray(context.globalThis.ICONS_DATA) ? context.globalThis.ICONS_DATA : [];
}

async function loadPackages() {
  const raw = JSON.parse(await fs.readFile(packagesFile, 'utf8'));
  const map = new Map();
  for (const pkg of raw.packages || []) {
    map.set(pkg.key, pkg);
  }
  return map;
}

async function loadResolvers() {
  const source = await fs.readFile(resolverFile, 'utf8');
  const context = {
    window: {},
    console,
  };
  vm.createContext(context);
  vm.runInContext(source, context, { filename: resolverFile });
  return context.window.Nour01UIResolvers;
}

function resolveAssetUrl(resolvers, packagesMap, icon, format) {
  const pkg = packagesMap.get(icon.sourcePackageKey) || {};
  const definition = resolvers.get(icon.resolverKey);
  if (!definition) return null;
  return resolvers.resolve(definition, icon, format, pkg);
}

async function probe(url, timeoutMs) {
  if (!url) {
    return { ok: false, status: null, url: null, method: null };
  }

  for (const method of ['HEAD', 'GET']) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        method,
        redirect: 'follow',
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (response.ok) {
        return { ok: true, status: response.status, url, method };
      }
      if (method === 'GET') {
        return { ok: false, status: response.status, url, method };
      }
    } catch {
      clearTimeout(timer);
      if (method === 'GET') {
        return { ok: false, status: null, url, method };
      }
    }
  }

  return { ok: false, status: null, url, method: null };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const icons = await loadIcons();
  const packagesMap = await loadPackages();
  const resolvers = await loadResolvers();

  const start = Math.max(0, args.start);
  const end = Math.min(icons.length, start + Math.max(1, args.count));
  const batch = icons.slice(start, end);

  const results = [];

  for (const icon of batch) {
    const svgUrl = resolveAssetUrl(resolvers, packagesMap, icon, 'svg');
    const pngUrl = resolveAssetUrl(resolvers, packagesMap, icon, 'png');

    const svg = await probe(svgUrl, args.timeoutMs);
    let png = { ok: false, status: null, url: pngUrl, method: null };

    if (!svg.ok) {
      png = await probe(pngUrl, args.timeoutMs);
    }

    results.push({
      id: icon.id,
      name: icon.name,
      routeKey: icon.routeKey,
      svg,
      png,
      previewable: svg.ok || png.ok,
    });
  }

  await fs.mkdir(reportDir, { recursive: true });
  const fileName = `validation-${String(start).padStart(4, '0')}-${String(end - 1).padStart(4, '0')}.json`;
  const outputPath = path.join(reportDir, fileName);
  await fs.writeFile(outputPath, JSON.stringify({
    generatedAt: new Date().toISOString(),
    start,
    end,
    count: results.length,
    previewableCount: results.filter((item) => item.previewable).length,
    missingCount: results.filter((item) => !item.previewable).length,
    results,
  }, null, 2));

  const missing = results.filter((item) => !item.previewable);
  console.log(`batch ${start}-${end - 1}`);
  console.log(`checked: ${results.length}`);
  console.log(`previewable: ${results.length - missing.length}`);
  console.log(`missing: ${missing.length}`);
  if (missing.length > 0) {
    console.log('missing routeKeys:');
    missing.forEach((item) => console.log(`- ${item.routeKey}`));
  }
  console.log(`report: ${outputPath}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
