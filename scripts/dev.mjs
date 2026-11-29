// Serves the generated sites on their local origins (sites.config.json "local") with the same headers as production:
// CORS on the public agent files and the surplus feed, the sandbox worker's CSP, and /surplus-feed.json built live.
//   node scripts/dev.mjs      (restart it after node scripts/build-sites.mjs: Node caches the feed modules)
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname, extname, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ORIGINS = JSON.parse(readFileSync(join(ROOT, 'sites.config.json'), 'utf8')).local;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const PUBLIC = /^\/(agent-manifest\.json|[a-z0-9_]+\.network\.json|links\.json|agent-mcp\.json|\.well-known\/nsdeploy(-agent)?\.json|surplus-feed\.json)$/;

for (const [id, origin] of Object.entries(ORIGINS)) {
  const dir = join(ROOT, 'sites', id);
  if (!existsSync(dir)) { console.log(`skip ${id}: ${dir} not built`); continue; }
  const port = Number(new URL(origin).port);
  createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, origin).pathname);
    const headers = {};
    if (PUBLIC.test(path)) headers['Access-Control-Allow-Origin'] = '*';
    if (path === '/runtime/sandbox-worker.js') headers['Content-Security-Policy'] = "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'";
    try {
      if (path === '/surplus-feed.json' && existsSync(join(dir, 'api', 'surplus-feed.js'))) {
        const mod = await import(pathToFileURL(join(dir, 'api', 'surplus-feed.js')).href);
        const r = mod.default();
        res.writeHead(200, { ...headers, 'content-type': 'application/json; charset=utf-8' });
        return res.end(await r.text());
      }
      let file = normalize(join(dir, path));
      if (!file.startsWith(dir)) { res.writeHead(403); return res.end(); }
      if ((await stat(file).catch(() => null))?.isDirectory()) file = join(file, 'index.html');
      const body = await readFile(file);
      res.writeHead(200, { ...headers, 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(body);
    } catch {
      res.writeHead(404, headers); res.end('not found');
    }
  }).listen(port, 'localhost', () => console.log(`${id.padEnd(18)} ${origin}`));
}
