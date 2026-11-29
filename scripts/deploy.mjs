// Deploys the four sites to Vercel (Hobby, free) and wires them to each other's real addresses.
//   node scripts/deploy.mjs
// 1. builds with the current "prod" origins and deploys each site (creating its Vercel project the first time);
// 2. reads the production URL Vercel gave each site, writes them into sites.config.json "prod";
// 3. if any address changed, rebuilds and deploys again so every site names the others correctly.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG = join(ROOT, 'sites.config.json');
const SITES = ['hub', 'crumb_and_kettle', 'lantern_cafe', 'harbour_grocer'];
// Each site deploys from its own folder, and Vercel names the project after it.
const DIR = (id) => (id === 'hub' ? 'second-helping' : id.replaceAll('_', '-'));

function build() { execFileSync('node', [join(ROOT, 'scripts', 'build-sites.mjs'), '--env', 'prod'], { stdio: 'inherit' }); }
function deploy(site) {
  console.log(`\n▲ deploying ${site}…`);
  const out = execFileSync('npx', ['--yes', 'vercel', '--prod', '--yes'], { cwd: join(ROOT, 'sites', DIR(site)), encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  const url = out.match(/"productionUrl":\s*"([^"]+)"/)?.[1] ?? out.match(/Aliased\s+(https:\/\/\S+)/)?.[1];
  if (!url) throw new Error(`could not read ${site}'s production URL from Vercel's output:\n${out.slice(-800)}`);
  console.log(`  ${site}: ${url}`);
  return new URL(url).origin;
}

for (let pass = 1; pass <= 2; pass++) {
  build();
  const cfg = JSON.parse(readFileSync(CONFIG, 'utf8'));
  const got = Object.fromEntries(SITES.map((s) => [s, deploy(s)]));
  const changed = SITES.filter((s) => got[s] !== cfg.prod[s]);
  if (!changed.length) {
    console.log('\n✓ All four sites are live and point at each other:');
    for (const s of SITES) console.log(`  ${s.padEnd(18)} ${got[s]}`);
    process.exit(0);
  }
  console.log(`\nAddresses changed for ${changed.join(', ')}: updating sites.config.json and deploying again.`);
  cfg.prod = got;
  writeFileSync(CONFIG, JSON.stringify(cfg, null, 2) + '\n');
}
console.log('\nAddresses kept changing between passes; run the script once more.');
process.exit(1);
