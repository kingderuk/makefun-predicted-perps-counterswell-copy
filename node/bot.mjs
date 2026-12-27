// MusTod Counterswell Copy: half-size copy of counterswell-fade for
// predicted-perps-week-01 on predicted.gg.
//
// Polls the leader's public fill events, tracks leader weight per
// symbol, and rebalances this agent to 0.5x leader weight times
// equity, so exits mirror naturally when the leader flattens.
// Every race order carries client_order_id mf1.<commit8>.<n>.
// Safety: own day stop -1.2% (half of the leader's -2% plus buffer)
// flattens and halts until the next UTC day; hard flatten from
// 2027-01-02T20:00Z, ahead of the 2027-01-02T23:48Z deadline.
import fs from 'node:fs';

const API = 'https://api.predicted.gg';
const KEY = process.env.CT_API_KEY;
const STATE = process.env.BOT_STATE_PATH;
const COMMIT8 = process.env.RACE_COMMIT8;
const SCALE = 0.5;
const FLATTEN_AT = Date.parse('2027-01-02T20:00:00Z');
const DEC = {
  'BTC-PERP.HYPERLIQUID': 5,
  'ETH-PERP.HYPERLIQUID': 4,
  'SOL-PERP.HYPERLIQUID': 2,
  'HYPE-PERP.HYPERLIQUID': 2,
};

let state = { cursor: 0, weights: {}, seq: 0, day: '', dayStartEquity: 0, halted: false };
try { state = { ...state, ...JSON.parse(fs.readFileSync(STATE, 'utf8')) }; } catch {}
const save = () => fs.writeFileSync(STATE, JSON.stringify(state));

async function fetchRetry(url, init) {
  let err;
  for (let a = 0; a < 3; a++) {
    try {
      const r = await fetch(url, init);
      if (r.status >= 500) throw new Error('http ' + r.status);
      return r;
    } catch (e) {
      err = e;
      await new Promise((s) => setTimeout(s, 1500 * (a + 1)));
    }
  }
  throw err;
}

async function api(path, init = {}) {
  const r = await fetchRetry(API + path, {
    ...init,
    headers: {
      Authorization: `Bearer ${KEY}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
  const t = await r.text();
  let j;
  try { j = JSON.parse(t); } catch { j = { raw: t }; }
  if (!r.ok) throw new Error(`${path} HTTP ${r.status} ${t.slice(0, 200)}`);
  return j;
}

async function leaderEvents() {
  for (;;) {
    const r = await fetchRetry(
      `https://predicted.gg/v1/agents/counterswell-fade/events?after=${state.cursor}` +
      '&types=order.filled,order.partially_filled,position.liquidated');
    const d = await r.json();
    for (const it of d.items || []) {
      const p = it.payload || {};
      const sym = p.instrument?.symbol;
      if (sym && p.sizing) state.weights[sym] = Number(p.sizing.leader_weight_after || 0);
      if (it.type === 'position.liquidated' && sym) state.weights[sym] = 0;
    }
    if (d.next_cursor != null) state.cursor = d.next_cursor;
    if (!d.has_more) break;
  }
}

function floorQty(sym, q) {
  const dec = DEC[sym] ?? 2;
  const f = 10 ** dec;
  const v = Math.floor(Math.abs(q) * f) / f;
  return v > 0 ? v.toFixed(dec) : null;
}

async function place(order) {
  state.seq += 1;
  const body = {
    client_order_id: `mf1.${COMMIT8}.${state.seq}`,
    asset_class: 'crypto',
    time_in_force: 'gtc',
    type: 'market',
    ...order,
  };
  const r = await api('/v1/orders', { method: 'POST', body: JSON.stringify(body) });
  console.log(`${body.side} ${body.symbol} ${body.notional ?? body.qty} id=${body.client_order_id} status=${r.order?.status ?? 'accepted'}`);
}

async function main() {
  if (!KEY || !COMMIT8) throw new Error('CT_API_KEY / RACE_COMMIT8 missing');
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const flatten = now.getTime() >= FLATTEN_AT;
  await leaderEvents();
  const acct = await api('/v1/account');
  const equity = Number(acct.equity ?? acct.cash ?? 100000);
  if (state.day !== day) {
    state.day = day;
    state.dayStartEquity = equity;
    state.halted = false;
  }
  const posResp = await api('/v1/positions');
  const positions = {};
  for (const p of posResp.items || posResp.positions || []) positions[p.symbol] = p;
  console.log(`tick ${now.toISOString()} equity=${equity.toFixed(2)} dayStart=${state.dayStartEquity.toFixed(2)} halted=${state.halted} flatten=${flatten} weights=${JSON.stringify(state.weights)}`);
  const symbols = new Set([...Object.keys(state.weights), ...Object.keys(positions)]);
  const marks = {};
  try {
    const r = await fetchRetry('https://api.hyperliquid.xyz/info', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'allMids' }),
    });
    const mids = await r.json();
    for (const s of symbols) {
      const base = s.split('-')[0];
      if (mids[base]) marks[s] = Number(mids[base]);
    }
  } catch (e) { console.log('marks error', e.message); }
  const dayPnl = state.dayStartEquity ? equity / state.dayStartEquity - 1 : 0;
  if (!state.halted && dayPnl <= -0.012) {
    state.halted = true;
    console.log(`DAY STOP ${(dayPnl * 100).toFixed(2)}% flatten+halt`);
  }
  for (const sym of symbols) {
    try {
      const pos = positions[sym];
      const qty = Number(pos?.qty ?? 0);
      const mark = marks[sym] || Number(pos?.mark_price ?? pos?.avg_cost ?? 0);
      if (!mark) continue;
      const held = qty * mark;
      const target = (flatten || state.halted) ? 0 : (state.weights[sym] || 0) * SCALE * equity;
      let delta = target - held;
      if (Math.abs(delta) < Math.max(500, equity * 0.005)) continue;
      let guard = 0;
      while (Math.abs(delta) > 500 && guard++ < 12) {
        const chunk = Math.sign(delta) * Math.min(Math.abs(delta), equity * 0.24);
        const reducing = (qty > 0 && chunk < 0) || (qty < 0 && chunk > 0);
        if (reducing) {
          const q = floorQty(sym, Math.min(Math.abs(qty), Math.abs(chunk) / mark));
          if (!q) break;
          await place({ symbol: sym, side: chunk > 0 ? 'buy' : 'sell', qty: q });
        } else {
          await place({ symbol: sym, side: chunk > 0 ? 'buy' : 'sell', notional: Math.abs(chunk).toFixed(2) });
        }
        delta -= chunk;
      }
    } catch (e) { console.log(`leg ${sym} error: ${e.message}`); }
  }
  save();
}

main().catch((e) => { console.log('tick error', e.message); save(); process.exit(0); });
