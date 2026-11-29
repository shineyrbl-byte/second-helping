// A scripted, OpenAI-compatible model router for the end-to-end test. It calls no real model.
// Streaming format adapted from the agentic-web repo's tests/linking/chrome/mock_router.mjs (Apache 2.0).
//
// It plays every agent in a run, telling them apart by their system prompt:
//  - the Second Helping coordinator follows SCRIPT for the visitor's message it is answering;
//  - a shop's assistant answers the coordinator's request: it reads its board (website_list_surplus) or holds food
//    (website_hold_for_collection), then answers with the tool's result.
// Each step is chosen from what the conversation already holds (tool calls and results), so the router is stateless.
// It records every request with flags only: never the key, and it flags any request holding a watched text.
import http from 'node:http';
import { once } from 'node:events';

export const ASK = "Tonight's halal meals for 30 people, pickup by 20:00. List item ids and portions.";
export const holdRequest = (portions, item) => `Please hold ${portions} portions of ${item} for collection tonight.`;
const SHOP_TOOLS = ['crumb_and_kettle', 'lantern_cafe', 'harbour_grocer'];

export class MockRouter {
  constructor(key) {
    this.key = key; this.records = []; this.watched = []; this.calls = 0; this.server = null;
  }
  watch(texts) { this.watched = texts; }

  // ---------- the coordinator's script, keyed by the visitor's message ----------
  /** Returns the next step for the coordinator: {tool, args} or {text}. */
  coordinator(visitor, history) {
    const done = history.filter((h) => h.call).map((h) => h.call.name);
    const result = (name) => history.find((h) => h.call?.name === name)?.result ?? '';
    if (/^Dinner for 30/.test(visitor)) {
      if (!done.includes('website_get_hub_state')) return { tool: 'website_get_hub_state', args: {} };
      if (!done.includes('website_set_need')) return { tool: 'website_set_need', args: { people: 30, categories: ['meal'], dietary: ['halal'], pickupBy: '20:00', start: 'harbour-pantry', transport: 'cycle' } };
      for (const shop of SHOP_TOOLS) if (!done.includes(shop)) return { tool: shop, args: { request: ASK } };
      if (!done.includes('website_plan_pickups')) {
        // Build offers from the shops' answers (lines "shop <id> | <item> | ... | <portions> | ..."), plus one
        // invented item the page's feed check must reject.
        const offers = [];
        for (const shop of SHOP_TOOLS) for (const line of text(result(shop)).split('\n')) {
          const m = line.match(/^shop (\w+) \| ([\w-]+) \| [^|]+ \| (\d+)/);
          if (m) offers.push({ shopId: m[1], itemId: m[2], portions: Number(m[3]) });
        }
        offers.push({ shopId: 'lantern_cafe', itemId: 'beef-burgers', portions: 10 });
        return { tool: 'website_plan_pickups', args: { offers } };
      }
      return { text: `COORDINATOR_PLAN: ${result('website_plan_pickups').slice(0, 3000)}` };
    }
    const hold = visitor.match(/^Hold (\d+) ([\w-]+) at (\w+)/);
    if (hold) {
      const [, portions, item, shop] = hold;
      if (!done.includes(shop)) return { tool: shop, args: { request: holdRequest(portions, item) } };
      const reply = text(result(shop));
      const code = reply.match(/SH-[A-Z2-9]{4}/)?.[0];
      if (code && !done.includes('website_record_hold')) return { tool: 'website_record_hold', args: { shopId: shop, code, item, portions: Number(portions), pickup: (reply.match(/"pickup":"([^"]+)"/) ?? [])[1] ?? '' } };
      return { text: `COORDINATOR_HOLD: ${reply.slice(0, 1500)} | RECORD: ${result('website_record_hold').slice(0, 500)}` };
    }
    return { text: 'COORDINATOR: no script for this message.' };
  }

  /** A shop's assistant: read the board or hold, then answer with the result. */
  shop(id, request, history) {
    const done = history.filter((h) => h.call);
    if (request === ASK) {
      if (!done.length) return { tool: 'website_list_surplus', args: { categories: ['meal'], dietary: ['halal'], pickupBy: '20:00' } };
      const r = JSON.parse(done[0].result || '{}');
      const items = (r.result?.fitting ?? r.fitting ?? []).map((i) => `shop ${id} | ${i.id} | ${i.name} | ${i.left} | pickup ${i.pickup} | ${i.dietary.join(' ')} | ${i.allergens.join(' ')}`);
      return { text: items.length ? items.join('\n') : `shop ${id} | nothing fits` };
    }
    const hold = request.match(/^Please hold (\d+) portions of ([\w-]+)/);
    if (hold) {
      if (!done.length) return { tool: 'website_hold_for_collection', args: { itemId: hold[2], portions: Number(hold[1]) } };
      return { text: `HOLD_RESULT ${done[0].result}` };
    }
    return { text: `shop ${id}: no script for this request.` };
  }

  // ---------- HTTP ----------
  respond(method, path, headers, body) {
    const auth = typeof headers.authorization === 'string' ? headers.authorization : null;
    const rec = { time: Date.now(), method, path, origin: headers.origin ?? null, authorization: auth !== null, keyOk: auth === `Bearer ${this.key}` };
    this.records.push(rec);
    if (method === 'OPTIONS') return answer(204, 'text/plain', '');
    if (method === 'GET' && path === '/v1/models') return answer(200, 'application/json', JSON.stringify({ object: 'list', data: ['gpt-4.1-mini'].map((id) => ({ id, object: 'model' })) }));
    if (method !== 'POST' || path !== '/v1/chat/completions') return answer(404, 'text/plain', 'Not found');
    const req = JSON.parse(body);
    const messages = req.messages ?? [];
    const system = typeof messages[0]?.content === 'string' ? messages[0].content : '';
    rec.kind = 'chat'; rec.model = req.model; rec.tools = (req.tools ?? []).map((t) => t.function?.name);
    rec.watchedSeen = this.watched.filter((t) => body.includes(t));
    // The last user message, and the tool calls/results after it.
    let lastUser = -1;
    messages.forEach((m, i) => { if (m.role === 'user') lastUser = i; });
    const visitor = String(messages[lastUser]?.content ?? '');
    const history = [];
    for (const m of messages.slice(lastUser + 1)) {
      if (m.role === 'assistant') for (const c of m.tool_calls ?? []) history.push({ id: c.id, call: { name: c.function.name, args: c.function.arguments } });
      if (m.role === 'tool') { const h = history.find((x) => x.id === m.tool_call_id); if (h) h.result = String(m.content); }
    }
    const shopMatch = system.match(/You are the assistant of (.+?), a food shop/);
    let step;
    if (system.includes('You are the coordinator of')) { rec.role = 'coordinator'; step = this.coordinator(visitor, history); }
    else if (shopMatch) { rec.role = `shop:${shopMatch[1]}`; rec.shopRequest = visitor; step = this.shop(idOf(shopMatch[1]), visitor, history); }
    else { rec.role = 'unknown'; step = { text: 'UNKNOWN AGENT' }; }
    rec.step = step.tool ?? 'answer';
    rec.offered = rec.tools.filter((t) => t?.startsWith('website_'));
    return answer(200, 'text/event-stream', this.stream(req.model, step));
  }

  stream(model, step) {
    const delta = step.tool
      ? { role: 'assistant', tool_calls: [{ index: 0, id: `call_mock_${++this.calls}`, type: 'function', function: { name: step.tool, arguments: JSON.stringify(step.args ?? {}) } }] }
      : { role: 'assistant', content: step.text };
    const chunk = { id: 'chatcmpl-mock', object: 'chat.completion.chunk', model, choices: [{ index: 0, delta, finish_reason: step.tool ? 'tool_calls' : 'stop' }] };
    const usage = { id: 'chatcmpl-mock', object: 'chat.completion.chunk', model, choices: [], usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 } };
    return `data: ${JSON.stringify(chunk)}\n\ndata: ${JSON.stringify(usage)}\n\ndata: [DONE]\n\n`;
  }

  async listen(port) {
    this.server = http.createServer(async (req, res) => {
      const chunks = []; for await (const c of req) chunks.push(c);
      let a;
      try { a = this.respond(req.method, new URL(req.url, 'http://127.0.0.1').pathname, req.headers, Buffer.concat(chunks).toString('utf8')); }
      catch (e) { a = answer(500, 'text/plain', String(e?.stack ?? e)); }
      res.writeHead(a.status, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Cache-Control': 'no-store', 'Content-Type': a.type });
      res.end(a.body);
    });
    this.server.listen(port, '127.0.0.1');
    await once(this.server, 'listening');
    return this.server.address().port;
  }
  async close() { if (this.server) { this.server.closeAllConnections(); this.server.close(); this.server = null; } }
}

const answer = (status, type, body) => ({ status, type, body });
/** A partner tool result is JSON {text} or plain text (a decline, a skip or an error). */
function text(content) { try { const p = JSON.parse(content); if (typeof p?.text === 'string') return p.text; } catch { /* plain */ } return String(content ?? ''); }
const idOf = (name) => ({ 'Crumb & Kettle Bakery': 'crumb_and_kettle', 'Lantern Café': 'lantern_cafe', 'Harbour Corner Grocer': 'harbour_grocer' })[name] ?? name;
