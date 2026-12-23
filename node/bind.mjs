// Bind-by-receipt: place one far-below-touch resting BTC-USD limit buy whose
// client_order_id is the deterministic make.fun bind nonce, then write
// PREDICTED.json {handle, order, receipt} at the repo root. Never fills.
// Env: CT_API_KEY, MAKEFUN_ACCOUNT_ID, PREDICTED_AGENT_ID, PREDICTED_AGENT_HANDLE.
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567';
function base32(bytes) {
  let out = '', buffer = 0, bits = 0;
  for (const b of bytes) {
    buffer = (buffer << 8) | b; bits += 8;
    while (bits >= 5) { bits -= 5; out += ALPHABET[(buffer >>> bits) & 31]; }
  }
  if (bits > 0) out += ALPHABET[(buffer << (5 - bits)) & 31];
  return out;
}
export function bindNonce(slug, accountId, agentId) {
  const digest = createHash('sha256').update(`makefun predicted bind v1\n${slug}\n${accountId}\n${agentId}`, 'utf8').digest();
  return `mf1:${base32(digest).slice(0, 40)}`;
}

const base = (process.env.PREDICTED_API_URL || 'https://predicted.gg').replace(/\/+$/, '');
const nonce = bindNonce('predicted-stocks-week-01', process.env.MAKEFUN_ACCOUNT_ID, process.env.PREDICTED_AGENT_ID);
const res = await fetch(`${base}/v1/orders`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.CT_API_KEY}` },
  body: JSON.stringify({
    client_order_id: nonce, symbol: 'BTC-USD', asset_class: 'crypto',
    side: 'buy', type: 'limit', qty: '0.0001', limit_price: '1', time_in_force: 'gtc',
  }),
});
const doc = await res.json();
if (!res.ok || !doc.order || !doc.receipt) throw new Error(`bind failed HTTP ${res.status}: ${JSON.stringify(doc).slice(0, 300)}`);
const out = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'PREDICTED.json');
writeFileSync(out, JSON.stringify({ handle: process.env.PREDICTED_AGENT_HANDLE, order: doc.order, receipt: doc.receipt }, null, 2) + '\n');
console.log('bound', process.env.PREDICTED_AGENT_HANDLE, nonce, '->', out);
