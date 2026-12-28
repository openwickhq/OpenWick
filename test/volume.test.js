// Screener volume: today's volume per list, 20-session averages kept per list, relative volume.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.OW_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ow-volume-'));
const v = await import('../lib/volume.js');

test('averageOf leaves out the latest bar and empty days, and needs 10 sessions', () => {
  const vols = [...Array(25).fill(100), null, 0, 9999];
  assert.equal(v.averageOf(vols), 100);
  assert.equal(v.averageOf([...Array(9).fill(50), 1]), null);
  assert.equal(v.averageOf([...Array(10).fill(50), 1]), 50);
  assert.equal(v.averageOf(undefined), null);
});

test('volumeFields: relative volume to two places, value traded in the main unit', () => {
  assert.deepEqual(v.volumeFields(250, 3000, 1000), { vol: 3000, avgVol: 1000, relVol: 3, valueTraded: 750000 });
  // London quotes in pence: value traded in pounds
  assert.equal(v.volumeFields(1234, 1000, 900, 0.01).valueTraded, 12340);
  assert.equal(v.volumeFields(10, 1000, 3000).relVol, 0.33);
  assert.deepEqual(v.volumeFields(10, 1000, undefined), { vol: 1000, avgVol: null, relVol: null, valueTraded: 10000 });
  assert.deepEqual(v.volumeFields(10, undefined, 500), { vol: null, avgVol: 500, relVol: null, valueTraded: null });
});

test('todayVolumes asks 20 symbols at a time and keeps them two minutes', async () => {
  const syms = Array.from({ length: 45 }, (_, i) => `S${i}`);
  const asked = [];
  const fake = async (url) => {
    const list = decodeURIComponent(url.match(/symbols=([^&]+)/)[1]).split(',');
    asked.push(list.length);
    return { spark: { result: list.map((s, i) => ({ symbol: s, response: [{ meta: { regularMarketVolume: i === 0 ? undefined : 1000 + i } }] })) } };
  };
  const out = await v.todayVolumes(syms, fake);
  assert.deepEqual(asked.sort((a, b) => a - b), [5, 20, 20]);
  assert.equal(out.S1, 1001);
  assert.equal('S0' in out, false);
  await v.todayVolumes(syms, fake);
  assert.equal(asked.length, 3, 'second call within two minutes comes from the cache');
});

test('averageVolumes fetches in the background once, then serves from disk', async () => {
  let calls = 0;
  const bars = { chart: { result: [{ indicators: { quote: [{ volume: [...Array(20).fill(200), 5] }] } }] } };
  const fake = async () => (calls++, bars);
  assert.deepEqual(v.averageVolumes('t1', ['A', 'B'], fake), {});
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(calls, 2);
  assert.deepEqual(v.averageVolumes('t1', ['A', 'B'], fake), { A: 200, B: 200 });
  assert.equal(calls, 2, 'no new fetch the same day');
  const saved = JSON.parse(fs.readFileSync(path.join(process.env.OW_DATA_DIR, 'avg-volume-cache.json'), 'utf8'));
  assert.equal(Object.keys(saved.t1.v).length, 2);
});

test('averageVolumes stops when Yahoo says to slow down, and waits before trying again', async () => {
  let calls = 0;
  const fake = async () => { calls++; throw Object.assign(new Error('busy'), { status: 429 }); };
  v.averageVolumes('t2', ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], fake);
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(calls <= 4, `stopped after the first round, asked ${calls}`);
  v.averageVolumes('t2', ['A'], fake);
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(calls <= 4, 'no new try within half an hour');
});
