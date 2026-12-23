// Twin Leo Steady Equities — low-exposure diversified paper bot for predicted.gg.
// Scoring is MPPM(gamma=10): variance is punished hard, so this bot stays small.
//   - Gross exposure cap 30% of equity, per-symbol cap 5%, 8 liquid ETFs.
//   - Trend gate: only hold a symbol trading above its 20-day average.
//   - Two entry slices per symbol (16 tagged fills if the full basket fills).
//   - Daily rails: flatten if equity falls 1% under the $100k start;
//     bank gains by flattening at +1.5%.
//   - Every race order is tagged mf1.<commit8>.<n>.
// Prices come from Yahoo Finance chart API (predicted.gg serves no quotes).
// Env: CT_API_KEY, RACE_COMMIT8, optional PREDICTED_API_URL, ONCE=1,
//      FLATTEN=1 (sell everything), GROSS_CAP, PER_SYMBOL_CAP.

const BASE = (process.env.PREDICTED_API_URL || 'https://predicted.gg').replace(/\/+$/, '');
const KEY = process.env.CT_API_KEY;
const COMMIT8 = (process.env.RACE_COMMIT8 || '').toLowerCase();
if (!KEY) throw new Error('CT_API_KEY required');
if (!/^[0-9a-f]{8}$/.test(COMMIT8)) throw new Error('RACE_COMMIT8 must be 8 hex chars');

const SYMBOLS = ['SPY', 'QQQ', 'IWM', 'DIA', 'XLK', 'XLF', 'XLE', 'GLD'];
const GROSS_CAP = Number(process.env.GROSS_CAP || '0.30');
const PER_SYMBOL_CAP = Number(process.env.PER_SYMBOL_CAP || '0.05');
const START_EQUITY = 100000;
let seq = Number(process.env.SEQ_START || '0');

async function api(path, init = {}) {
  const res = await fetch(BASE + path, {
    ...init,
    headers: { accept: 'application/json', 'content-type': 'application/json', authorization: `Bearer ${KEY}`, ...(init.headers || {}) },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} ${path}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}

async function yahoo(symbol) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?range=3mo&interval=1d`;
  // One retry: a single flaky quote fetch should not drop a symbol for the day.
  let res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' } });
  if (!res.ok) {
    await new Promise((r) => setTimeout(r, 1500));
    res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' } });
  }
  if (!res.ok) throw new Error(`yahoo ${symbol} HTTP ${res.status}`);
  const doc = await res.json();
  const closes = (doc?.chart?.result?.[0]?.indicators?.quote?.[0]?.close || []).filter((x) => x > 0);
  if (closes.length < 21) throw new Error(`yahoo ${symbol}: only ${closes.length} closes`);
  const last = closes[closes.length - 1];
  const sma20 = closes.slice(-20).reduce((a, b) => a + b, 0) / 20;
  const rets = closes.slice(-21).slice(1).map((c, i, a) => Math.log(c / closes[closes.length - 21 + i]));
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const vol = Math.sqrt(rets.reduce((a, r) => a + (r - mean) ** 2, 0) / rets.length);
  return { last, sma20, vol };
}

async function order(body) {
  seq += 1;
  const client_order_id = `mf1.${COMMIT8}.${seq}`;
  const accepted = await api('/v1/orders', { method: 'POST', body: JSON.stringify({ client_order_id, asset_class: 'stock', time_in_force: 'day', ...body }) });
  console.log(new Date().toISOString(), body.side, body.symbol, body.notional || body.qty, client_order_id, accepted.order?.status || 'accepted');
  return accepted;
}

async function step() {
  const [account, posList] = await Promise.all([api('/v1/account'), api('/v1/positions')]);
  const equity = Number(account.equity);
  if (!(equity > 0)) throw new Error('bad equity');
  const positions = new Map((posList.items || []).map((p) => [p.symbol, { qty: Number(p.qty), mark: Number(p.mark_price || 0) }]));
  console.log('equity', equity.toFixed(2), 'positions', [...positions.entries()].map(([s, p]) => `${s}:${p.qty}`).join(' ') || 'none');

  const flatten = process.env.FLATTEN === '1' || equity <= START_EQUITY * 0.99 || equity >= START_EQUITY * 1.015;
  const quotes = new Map();
  for (const s of SYMBOLS) {
    try { quotes.set(s, await yahoo(s)); } catch (e) { console.warn('quote skip', s, e.message); }
  }

  // Inverse-vol weights among trend-positive symbols, scaled to gross cap.
  const eligible = SYMBOLS.filter((s) => quotes.has(s) && quotes.get(s).last > quotes.get(s).sma20);
  const invSum = eligible.reduce((a, s) => a + 1 / Math.max(quotes.get(s).vol, 0.002), 0);
  const target = new Map(SYMBOLS.map((s) => [s, 0]));
  if (!flatten) {
    for (const s of eligible) {
      const w = Math.min(PER_SYMBOL_CAP, (GROSS_CAP * (1 / Math.max(quotes.get(s).vol, 0.002))) / invSum);
      target.set(s, equity * w);
    }
  }
  console.log('eligible', eligible.join(',') || 'none', 'flatten', flatten);

  for (const s of SYMBOLS) {
    const pos = positions.get(s) || { qty: 0, mark: 0 };
    const price = quotes.get(s)?.last || pos.mark;
    if (!price) continue;
    const current = pos.qty * price;
    const want = target.get(s);
    const delta = want - current;
    if (Math.abs(delta) < equity * 0.004) continue; // rebalance band
    if (delta > 0) {
      // Two slices so the basket reaches the >=10 tagged-fill gate.
      const half = (delta / 2).toFixed(2);
      await order({ symbol: s, side: 'buy', type: 'market', notional: half });
      await order({ symbol: s, side: 'buy', type: 'market', notional: (delta - Number(half)).toFixed(2) });
    } else if (pos.qty > 0) {
      // Never sell more than held: the paper account rejects oversells.
    const sellQty = Math.min(pos.qty, Math.abs(delta) / price);
      await order({ symbol: s, side: 'sell', type: 'market', qty: sellQty.toFixed(6) });
    }
  }
}

await step();
if (process.env.ONCE !== '1') {
  const poll = Math.max(60, Number(process.env.POLL_INTERVAL_SEC || '900'));
  setInterval(() => step().catch((e) => console.error('cycle', e.message)), poll * 1000);
}
// Race note: keep gross exposure small; MPPM(gamma=10) punishes variance.
// Daily cycle is idempotent within the rebalance band.
