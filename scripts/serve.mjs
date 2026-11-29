// Serves the generated sites on their local origins with production's headers. Used by scripts/dev.mjs and the e2e test.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname, extname, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { once } from 'node:events';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const LOCAL = JSON.parse(readFileSync(join(ROOT, 'sites.config.json'), 'utf8')).local;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const PUBLIC = /^\/(agent-manifest\.json|[a-z0-9_]+\.network\.json|links\.json|agent-mcp\.json|\.well-known\/nsdeploy(-agent)?\.json|surplus-feed\.json)$/;

/** Start one server per built site. Returns {servers, log, close}. log gets one entry per request (no header values). */
export async function startSites({ quiet = false } = {}) {
  const log = [], servers = [];
  for (const [id, origin] of Object.entries(LOCAL)) {
    const dir = join(ROOT, 'sites', id === 'hub' ? 'second-helping' : id.replaceAll('_', '-'));
    if (!existsSync(dir)) { if (!quiet) console.log(`skip ${id}: ${dir} not built`); continue; }
    const url = new URL(origin);
    const server = createServer(async (req, res) => {
      const path = decodeURIComponent(new URL(req.url, origin).pathname);
      log.push({ site: id, time: Date.now(), method: req.method, path, origin: req.headers.origin ?? null, authorization: 'authorization' in req.headers, cookies: (req.headers.cookie ?? '').split(';').map((c) => c.split('=')[0].trim()).filter(Boolean) });
      const headers = {};
      if (PUBLIC.test(path)) headers['Access-Control-Allow-Origin'] = '*';
      if (path === '/runtime/sandbox-worker.js') headers['Content-Security-Policy'] = "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'";
      try {
        if (path === '/surplus-feed.json' && existsSync(join(dir, 'api', 'surplus-feed.js'))) {
          const mod = await import(pathToFileURL(join(dir, 'api', 'surplus-feed.js')).href);
          res.writeHead(200, { ...headers, 'content-type': 'application/json; charset=utf-8' });
          return res.end(await mod.default().text());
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
    });
    server.listen(Number(url.port), url.hostname === 'localhost' ? 'localhost' : url.hostname);
    await once(server, 'listening');
    servers.push(server);
    if (!quiet) console.log(`${id.padEnd(18)} ${origin}`);
  }
  return { servers, log, close: async () => { for (const s of servers) { s.closeAllConnections(); s.close(); } } };
}
