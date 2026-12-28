// Trading volume for the stock screeners: today's volume for a whole list, and each stock's average
// over the 20 sessions before the latest one.
//
// Today's volume comes 20 stocks per request (Yahoo's v7 spark, the same limit as prices), with two
// minutes' cache. The averages need one small request per stock, so they are fetched once a day per
// list in the background (4 at a time, stopping if Yahoo says to slow down) and kept on disk in
// avg-volume-cache.json (left out of backups), so the screener never waits for them. Relative volume
// = today's / average; during the session today's volume is only part of a day, which is why it's
// labelled "vs 20-day average".
import * as store from "./store.js";

const TODAY_TTL = 2 * 60e3;
const today = new Map(); // chunk key -> { at, data }
let avg = store.read("avg-volume-cache", {}); // list key -> { day, v: { symbol: average } }
const running = new Set();
const tried = new Map(); // list key -> when the last fetch started (one try per half hour)
const day = () => new Date().toISOString().slice(0, 10);

async function mapLimit(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]);
  }));
}

// { symbol: volume } for today's session so far. `yahooJson` is providers.js's fetcher.
export async function todayVolumes(symbols, yahooJson) {
  const list = [...new Set(symbols)], out = {}, chunks = [];
  for (let i = 0; i < list.length; i += 20) chunks.push(list.slice(i, i + 20));
  await mapLimit(chunks, 3, async (chunk) => {
    const key = chunk.join(","), hit = today.get(key);
    let data = hit && Date.now() - hit.at < TODAY_TTL ? hit.data : null;
    if (!data) {
      try {
        const j = await yahooJson(`/v7/finance/spark?symbols=${chunk.map(encodeURIComponent).join(",")}&range=1d&interval=1d`);
        data = {};
        for (const r of j?.spark?.result || []) {
          const v = r?.response?.[0]?.meta?.regularMarketVolume;
          if (Number.isFinite(v)) data[r.symbol] = v;
        }
        today.set(key, { at: Date.now(), data });
      } catch {
        data = hit?.data || {};
      }
    }
    Object.assign(out, data);
  });
  return out;
}

// The average volume of the 20 sessions before the latest bar, from a month of daily bars.
export function averageOf(volumes) {
  const v = (volumes || []).slice(0, -1).filter((x) => Number.isFinite(x) && x > 0).slice(-20);
  return v.length >= 10 ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

// { symbol: average } kept for this list (empty until the first fetch is done). Starts a background
// fetch when the list has none for today; `available()` says whether Yahoo can be asked now.
export function averageVolumes(listKey, symbols, yahooJson, available = () => true) {
  const have = avg[listKey];
  const due = !have || have.day !== day(), recent = Date.now() - (tried.get(listKey) || 0) < 30 * 60e3;
  if (due && !recent && !running.has(listKey) && available()) { tried.set(listKey, Date.now()); refresh(listKey, symbols, yahooJson, available); }
  return have?.v || {};
}

async function refresh(listKey, symbols, yahooJson, available) {
  running.add(listKey);
  const v = { ...(avg[listKey]?.v || {}) };
  let stop = false, got = 0;
  try {
    await mapLimit([...new Set(symbols)], 4, async (s) => {
      if (stop || !available()) return (stop = true);
      try {
        const j = await yahooJson(`/v8/finance/chart/${encodeURIComponent(s)}?range=1mo&interval=1d`, { timeout: 10000 });
        const a = averageOf(j?.chart?.result?.[0]?.indicators?.quote?.[0]?.volume);
        if (a != null) { v[s] = Math.round(a); got++; }
      } catch (e) {
        if (e.status === 429) stop = true;
      }
    });
    // A run cut short keeps what it found but is tried again later today.
    if (got) { avg[listKey] = { day: stop ? avg[listKey]?.day || "" : day(), v }; store.write("avg-volume-cache", avg); }
  } finally {
    running.delete(listKey);
  }
}

// Volume fields for a screener row. `unit` turns the quoted price into the currency's main unit
// (0.01 for London's pence), so value traded is in pounds, rupees, dollars and so on.
export function volumeFields(price, vol, average, unit = 1) {
  if (!Number.isFinite(vol)) return { vol: null, avgVol: average ?? null, relVol: null, valueTraded: null };
  return {
    vol,
    avgVol: average ?? null,
    relVol: average ? Math.round((vol / average) * 100) / 100 : null,
    valueTraded: price != null ? price * unit * vol : null,
  };
}
