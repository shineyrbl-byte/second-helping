// Serves the generated sites on their local origins (sites.config.json "local").
//   node scripts/dev.mjs      (restart it after node scripts/build-sites.mjs: Node caches the feed modules)
import { startSites } from './serve.mjs';
await startSites();
