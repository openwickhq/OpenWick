// Yahoo's sectors put into NSE's industry names, for stocks outside NSE's own index lists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nseSector } from '../lib/nse-sectors.js';

test('industries first, then the sector, else nothing', () => {
  assert.equal(nseSector('Healthcare', 'Drug Manufacturers—Specialty & Generic'), 'Healthcare');
  assert.equal(nseSector('Basic Materials', 'Building Materials'), 'Construction Materials');
  assert.equal(nseSector('Basic Materials', 'Steel'), 'Metals & Mining');
  assert.equal(nseSector('Consumer Cyclical', 'Auto Parts'), 'Automobile and Auto Components');
  assert.equal(nseSector('Technology', 'Communication Equipment'), 'Capital Goods');
  assert.equal(nseSector('Utilities', 'Utilities—Regulated Electric'), 'Power');
  assert.equal(nseSector('Energy', 'Coking Coal'), 'Oil Gas & Consumable Fuels');
  assert.equal(nseSector('Industrials', 'Something new'), 'Capital Goods');
  assert.equal(nseSector(null, null), '');
});
