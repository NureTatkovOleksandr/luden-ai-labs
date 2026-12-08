import test from 'node:test';
import assert from 'node:assert/strict';
import { filterCatalog } from '../../Luden-Front-End-main/src/shared/lib/catalogFilter.ts';

const games = [
  { title: 'Atlas Drift', genre: 'Adventure' },
  { title: 'Moon Relay', genre: 'Adventure' },
  { title: 'Atlas Arena', genre: 'Action' },
];

test('AC-04.1 search narrows the catalog without case sensitivity', () => {
  assert.deepEqual(filterCatalog(games, 'aTlAs', null).map(x => x.title), ['Atlas Drift', 'Atlas Arena']);
});

test('AC-04.2 unmatched query returns an empty result', () => {
  assert.deepEqual(filterCatalog(games, 'zz-no-match', 'Adventure'), []);
});

test('AC-04.3 clearing query keeps the active genre', () => {
  assert.deepEqual(filterCatalog(games, '', 'Adventure').map(x => x.title), ['Atlas Drift', 'Moon Relay']);
});

test('AC-04.4 search and genre filters intersect', () => {
  assert.deepEqual(filterCatalog(games, 'atlas', 'Adventure').map(x => x.title), ['Atlas Drift']);
});
