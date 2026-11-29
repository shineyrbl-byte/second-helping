// Generates the three demo shop sites from shop/ (the template) and shops/<id>.js (each shop's data),
// then builds and checks each agent network with the toolkit's build_network.mjs.
//   node scripts/build-sites.mjs [--env local|prod]
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, readdirSync, existsSync, renameSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const env = process.argv.includes('--env') ? process.argv[process.argv.indexOf('--env') + 1] : 'local';
const ORIGINS = JSON.parse(readFileSync(join(ROOT, 'sites.config.json'), 'utf8'))[env];
if (!ORIGINS) throw new Error(`unknown env ${env}`);
export const SHOP_IDS = ['crumb_and_kettle', 'lantern_cafe', 'harbour_grocer'];
/** Output folder per site; Vercel names each project after its folder. */
export const DIR = (id) => (id === 'hub' ? 'second-helping' : id.replaceAll('_', '-'));
/** Empty a site folder but keep its .vercel link, so redeploys go to the same Vercel project. */
function resetDir(out) {
  const link = join(out, '.vercel'), keep = join(ROOT, 'sites', `.vercel-${out.split('/').pop()}`);
  if (existsSync(link)) { rmSync(keep, { recursive: true, force: true }); renameSync(link, keep); }
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  if (existsSync(keep)) renameSync(keep, link);
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const PUBLIC_JSON = (network) => ['/agent-manifest.json', `/${network}.network.json`, '/links.json', '/agent-mcp.json', '/.well-known/nsdeploy.json', '/.well-known/nsdeploy-agent.json', '/surplus-feed.json'];

function manifest(shop, origin) {
  return {
    brand: `${shop.name} Assistant`,
    networks: [{
      name: shop.network, front_man: `${shop.network}_assistant`, hocon: `./${shop.network}.network.json`,
      description: `Ask what ${shop.name} has left tonight, what fits a diet or allergy, and reserve portions for collection.`,
      tags: ['agentified-website', 'second-helping', 'surplus-food'],
      sample_queries: ['What do you have left tonight that is vegan?', 'Is anything halal and free of milk? We can pick up by 19:30.', "Reserve 6 portions of your most filling halal food for collection. I'm Sam from the Harbour Pantry.", 'Can you deliver the food to our shelter?'],
    }],
    llm_router: { base_url: 'https://api.otari.ai/api/v1', mock: false, byok_router: 'https://api.otari.ai/api/v1' },
    allowed_peers: [],
    peer_policy: { mode: 'closed', deny_origins: [], note: 'Calls no other sites. Other sites may run this network; the Second Helping coordinator may ask to hold food, which opens on this site.' },
    agent_mcp: { protocol: 'nsdeploy-agent-mcp/v1', network: shop.network, front_man: `${shop.network}_assistant`, available: false, reason: 'This is a static bundle; a public MCP facade requires an application host.' },
    theme: { primary: shop.theme.primary },
    linking: { protocol: 'nsdeploy-link/v1', exports: [{ network: shop.network, front_man: `${shop.network}_assistant`, aliases: [shop.network, `${shop.network}_assistant`], url: shop.network }], imports: [], link_updates: { mode: 'browser-local' } },
    deployment: { mode: 'static', self_contained_runtime: true, browser_mock: false, direct_byok: true, direct_mcp_requires_cors: true, public_mcp_facade: false },
    actions: { version: 1, module: './site-actions.js', bridge: './bridge/action-bridge.html', agentTools: ['get_shop_state', 'list_surplus', 'reserve_surplus', 'hold_for_collection'] },
    'x-second-helping': { kit: 'second-helping/surplus-feed', feed: './surplus-feed.json', site: origin },
  };
}

function vercel(network) {
  return {
    rewrites: [{ source: '/surplus-feed.json', destination: '/api/surplus-feed' }],
    headers: [
      ...PUBLIC_JSON(network).map((source) => ({ source, headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }] })),
      { source: '/runtime/sandbox-worker.js', headers: [{ key: 'Content-Security-Policy', value: "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'" }] },
    ],
  };
}

const FEED_FN = `// Serves /surplus-feed.json (rewritten here by vercel.json): tonight's board, dated today in Marrow Point.
import { SHOP } from '../js/shop-data.js';
import { buildFeed } from '../js/feed.js';
import { today } from '../kit/time.js';
import { SITE_ORIGIN } from '../js/site-config.js';
export const config = { runtime: 'edge' };
export default function handler() {
  return new Response(JSON.stringify(buildFeed(SHOP, today(), \`\${SITE_ORIGIN}/\${SHOP.network}\`), null, 1), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=300' },
  });
}
`;

for (const id of SHOP_IDS) {
  const { SHOP: shop } = await import(pathToFileURL(join(ROOT, 'shops', `${id}.js`)).href);
  const out = join(ROOT, 'sites', DIR(id)), origin = ORIGINS[id];
  resetDir(out);
  for (const f of readdirSync(join(ROOT, 'shop'))) {
    if (f.includes('.template.') || f === 'kit') continue;
    cpSync(join(ROOT, 'shop', f), join(out, f), { recursive: true });
  }
  cpSync(join(ROOT, 'kit'), join(out, 'kit'), { recursive: true });
  cpSync(join(ROOT, 'toolkit', 'runtime'), join(out, 'runtime'), { recursive: true });
  cpSync(join(ROOT, 'shops', `${id}.js`), join(out, 'js', 'shop-data.js'));
  writeFileSync(join(out, 'js', 'site-config.js'), `// Generated by scripts/build-sites.mjs (--env ${env}).\nexport const SITE_ORIGIN = ${JSON.stringify(origin)};\nexport const COORDINATOR_ORIGINS = ${JSON.stringify([ORIGINS.hub])};\n`);
  const fillWith = (enc) => (t) => t.replaceAll('{{name}}', enc(shop.name)).replaceAll('{{tagline}}', enc(shop.tagline)).replaceAll('{{about}}', enc(shop.about))
    .replaceAll('{{emoji}}', shop.emoji).replaceAll('{{address}}', enc(shop.address)).replaceAll('{{phone}}', enc(shop.phone))
    .replaceAll('{{hours}}', shop.hours.map(([d, h]) => `<li>${esc(d)}: ${esc(h)}</li>`).join(''))
    .replaceAll('{{menu}}', shop.menu.map(([n, p]) => `<li>${esc(n)} <span class="muted">${esc(p)}</span></li>`).join(''))
    .replaceAll('{{network}}', shop.network).replaceAll('{{front}}', `${shop.network}_assistant`).replaceAll('{{id}}', shop.id);
  const fill = fillWith(esc), fillPlain = fillWith((x) => String(x));
  let html = fill(readFileSync(join(ROOT, 'shop', 'index.template.html'), 'utf8'));
  writeFileSync(join(out, 'index.html'), html);
  // The shop's colours go in its stylesheet, so its page and the hold window opened for partners share them.
  writeFileSync(join(out, 'styles.css'), readFileSync(join(ROOT, 'shop', 'styles.css'), 'utf8') + `\n/* This shop's colours (generated). */\n:root { --primary: ${shop.theme.primary}; --accent: ${shop.theme.accent}; --bg: ${shop.theme.bg}; --ns-primary: ${shop.theme.primary}; --ns-accent: ${shop.theme.primary}; }\n`);
  // The network file is not HTML: no entity escaping (the build's HOCON parser takes the text as written).
  writeFileSync(join(out, `${shop.network}.hocon`), fillPlain(readFileSync(join(ROOT, 'shop', 'network.template.hocon'), 'utf8')));
  writeFileSync(join(out, 'agent-manifest.json'), JSON.stringify(manifest(shop, origin), null, 2) + '\n');
  writeFileSync(join(out, 'links.json'), JSON.stringify({ version: 1, networks: { [shop.network]: {} } }, null, 2) + '\n');
  writeFileSync(join(out, 'vercel.json'), JSON.stringify(vercel(shop.network), null, 2) + '\n');
  mkdirSync(join(out, 'api'), { recursive: true });
  writeFileSync(join(out, 'api', 'surplus-feed.js'), FEED_FN);
  const res = execFileSync('node', [join(ROOT, 'toolkit', 'scripts', 'build_network.mjs'), join(out, `${shop.network}.hocon`), '--manifest', join(out, 'agent-manifest.json')], { encoding: 'utf8' });
  console.log(`\n=== ${shop.name} (${origin})\n${res.trim()}`);
}

// ---------- the Second Helping coordinator ----------
{
  const out = join(ROOT, 'sites', DIR('hub')), origin = ORIGINS.hub;
  const shops = [];
  for (const id of SHOP_IDS) {
    const { SHOP: shop } = await import(pathToFileURL(join(ROOT, 'shops', `${id}.js`)).href);
    shops.push({ id, name: shop.name, base: `${ORIGINS[id]}/`, network: `${ORIGINS[id]}/${shop.network}`, tool: shop.network });
  }
  resetDir(out);
  for (const f of readdirSync(join(ROOT, 'hub'))) {
    if (f.includes('.template.') || f === 'kit') continue;
    cpSync(join(ROOT, 'hub', f), join(out, f), { recursive: true });
  }
  cpSync(join(ROOT, 'kit'), join(out, 'kit'), { recursive: true });
  cpSync(join(ROOT, 'toolkit', 'runtime'), join(out, 'runtime'), { recursive: true });
  writeFileSync(join(out, 'js', 'site-config.js'), `// Generated by scripts/build-sites.mjs (--env ${env}).\nexport const SITE_ORIGIN = ${JSON.stringify(origin)};\nexport const SHOPS = ${JSON.stringify(shops.map(({ tool, ...s }) => s), null, 2)};\n`);
  const hocon = readFileSync(join(ROOT, 'hub', 'network.template.hocon'), 'utf8')
    .replace('{{labels}}', shops.map((s, i) => `        ${JSON.stringify(s.network)}: ${JSON.stringify(s.name)}${i < shops.length - 1 ? ',' : ''}`).join('\n'))
    .replace('{{tools}}', shops.map((s, i) => `                ${JSON.stringify(s.network)}${i < shops.length - 1 ? ',' : ''}`).join('\n'))
    .replace('{{shop_tools}}', shops.map((s) => s.tool).join(', '));
  writeFileSync(join(out, 'second_helping.hocon'), hocon);
  const m = {
    brand: 'Second Helping Coordinator',
    networks: [{ name: 'second_helping', front_man: 'second_helping_coordinator', hocon: './second_helping.network.json',
      description: "Ask Marrow Point's shops what surplus food is left tonight, get a checked pickup plan, and hold the food on each shop's own site.",
      tags: ['agentified-website', 'second-helping', 'surplus-food', 'coordinator'],
      sample_queries: ['We need dinner for 30 tonight, halal, pickups by 20:00 from the Harbour Pantry.', 'Anything vegan and nut-free for 12 people at the community fridge? We can walk.', 'Hold everything in the plan for collection.', 'Can you deliver the food to us?'] }],
    llm_router: { base_url: 'https://api.otari.ai/api/v1', mock: false, byok_router: 'https://api.otari.ai/api/v1' },
    allowed_peers: shops.map((s) => new URL(s.base).origin),
    peer_policy: { mode: 'closed', deny_origins: [], note: 'Calls only the partner shops in allowed_peers, after the visitor agrees on a card for each.' },
    agent_mcp: { protocol: 'nsdeploy-agent-mcp/v1', network: 'second_helping', front_man: 'second_helping_coordinator', available: false, reason: 'This is a static bundle; a public MCP facade requires an application host.' },
    theme: { primary: '#6b3fa0' },
    linking: { protocol: 'nsdeploy-link/v1', exports: [{ network: 'second_helping', front_man: 'second_helping_coordinator', aliases: ['second_helping', 'second_helping_coordinator'], url: 'second_helping' }], imports: [], link_updates: { mode: 'browser-local' } },
    deployment: { mode: 'static', self_contained_runtime: true, browser_mock: false, direct_byok: true, direct_mcp_requires_cors: true, public_mcp_facade: false },
    actions: { version: 1, module: './site-actions.js', bridge: './bridge/action-bridge.html', agentTools: ['get_hub_state', 'set_need', 'plan_pickups', 'record_hold', 'find_surplus'] },
    'x-second-helping': { role: 'coordinator', partners: shops.map((s) => ({ name: s.name, network: s.network, feed: `${s.base}surplus-feed.json` })) },
  };
  writeFileSync(join(out, 'agent-manifest.json'), JSON.stringify(m, null, 2) + '\n');
  writeFileSync(join(out, 'links.json'), JSON.stringify({ version: 1, networks: { second_helping: {} } }, null, 2) + '\n');
  const v = vercel('second_helping'); v.rewrites = []; v.headers = v.headers.filter((h) => h.source !== '/surplus-feed.json');
  writeFileSync(join(out, 'vercel.json'), JSON.stringify(v, null, 2) + '\n');
  const res = execFileSync('node', [join(ROOT, 'toolkit', 'scripts', 'build_network.mjs'), join(out, 'second_helping.hocon'), '--manifest', join(out, 'agent-manifest.json')], { encoding: 'utf8' });
  console.log(`\n=== Second Helping coordinator (${origin})\n${res.trim()}`);
}
