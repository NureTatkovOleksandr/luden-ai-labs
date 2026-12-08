import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { start, stop, reset, api, seedProduct, buyer } from './harness.mjs';

before(start);
after(stop);
beforeEach(reset);

test('T0-01 visitor can read the catalog', async () => {
  seedProduct();
  const response = await api('/Product');
  assert.equal(response.status, 200);
  assert.equal(response.data[0].name, "O'Brien");
});

test('T0-02 buyer registers and signs in', async () => {
  const { token } = await buyer();
  assert.ok(token);
  assert.equal((await api('/User/profile', { token })).status, 200);
});

test('T0-03 catalog details match the chosen game', async () => {
  seedProduct({ id: 23, name: 'Atlas Drift', price: 29.99 });
  const response = await api('/Product/23');
  assert.equal(response.status, 200);
  assert.equal(response.data.name, 'Atlas Drift');
  assert.equal(response.data.price, 29.99);
});

test('T0-04 profile requires authentication', async () => {
  assert.equal((await api('/User/profile')).status, 401);
});

test('T0-05 an account without purchases has an empty library', async () => {
  const { token } = await buyer();
  const response = await api('/User/products', { token });
  assert.equal(response.status, 200);
  assert.deepEqual(response.data, []);
});
