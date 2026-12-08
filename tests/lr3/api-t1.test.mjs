import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { start, stop, reset, api, seedProduct, seedFile, setBillStatus, buyer, admin, register, login, count, values } from './harness.mjs';

before(start);
after(stop);
beforeEach(reset);

const order = (userId, overrides = {}) => ({
  userId, totalAmount: 0.01, status: 'Pending', currency: 'EUR', bonusPointsUsed: 0,
  items: [{ productId: 1, quantity: 2, price: 0.01 }], ...overrides,
});

test('AC-01.2 valid registration creates one account', async () => {
  await register();
  assert.equal(count('users'), 1);
});

test('AC-01.3 duplicate email is rejected', async () => {
  await register();
  assert.equal((await api('/Authorization/register', { method: 'POST', body: { name: 'Other', email: 'buyer@example.test', password: 'password' } })).status, 400);
  assert.equal(count('users'), 1);
});

test('AC-02.1 correct password signs in', async () => {
  await register();
  assert.ok(await login());
});

test('AC-02.3 wrong password is rejected', async () => {
  await register();
  assert.equal((await api('/Authorization/login', { method: 'POST', body: { email: 'buyer@example.test', password: 'wrong' } })).status, 400);
});

test('BR-01 public catalog lists current games', async () => {
  seedProduct({ id: 7, name: 'Atlas Drift' });
  const response = await api('/Product');
  assert.equal(response.status, 200);
  assert.deepEqual(response.data.map(x => x.id), [7]);
});

test('AC-05 details identify the selected product', async () => {
  seedProduct({ id: 7, name: 'Atlas Drift' });
  seedProduct({ id: 8, name: 'Moon Relay' });
  assert.equal((await api('/Product/8')).data.name, 'Moon Relay');
});

test('BR-02 buyer cannot update a product', async () => {
  seedProduct();
  const { token } = await buyer();
  assert.equal((await api('/Product/1', { method: 'PUT', token, body: { name: 'Tampered' } })).status, 403);
  assert.equal((await api('/Product/1')).data.name, "O'Brien");
});

test('BR-02 administrator can update a product', async () => {
  seedProduct();
  const { token } = await admin();
  assert.equal((await api('/Product/1', { method: 'PUT', token, body: { name: 'Updated' } })).status, 200);
  assert.equal((await api('/Product/1')).data.name, 'Updated');
});

test('AC-05 product name with apostrophe survives update and read', async () => {
  seedProduct({ name: 'Original' });
  const { token } = await admin();
  assert.equal((await api('/Product/1', { method: 'PUT', token, body: { name: "O'Brien" } })).status, 200);
  assert.equal((await api('/Product/1')).data.name, "O'Brien");
});

test('NFR invalid product price leaves old product unchanged', async () => {
  seedProduct({ name: 'Original', price: 19.99 });
  const { token } = await admin();
  assert.equal((await api('/Product/1', { method: 'PUT', token, body: { name: 'Changed', price: -1 } })).status, 400);
  const product = (await api('/Product/1')).data;
  assert.equal(product.name, 'Original');
  assert.equal(product.price, 19.99);
});

test('AC-07 empty order is rejected without persistence', async () => {
  const { user, token } = await buyer();
  assert.equal((await api('/Bill', { method: 'POST', token, body: order(user.Id, { items: [] }) })).status, 400);
  assert.equal(count('bills'), 0);
});

test('AC-07 missing items are rejected', async () => {
  const { user, token } = await buyer();
  assert.equal((await api('/Bill', { method: 'POST', token, body: order(user.Id, { items: null }) })).status, 400);
  assert.equal(count('bills'), 0);
});

test('AC-07 zero quantity is rejected', async () => {
  seedProduct();
  const { user, token } = await buyer();
  assert.equal((await api('/Bill', { method: 'POST', token, body: order(user.Id, { items: [{ productId: 1, quantity: 0, price: 19.99 }] }) })).status, 400);
  assert.equal(count('bills'), 0);
});

test('AC-07 unknown product is rejected without partial bill', async () => {
  seedProduct();
  const { user, token } = await buyer();
  assert.equal((await api('/Bill', { method: 'POST', token, body: order(user.Id, { items: [{ productId: 1, quantity: 1, price: 19.99 }, { productId: 999, quantity: 1, price: 1 }] }) })).status, 400);
  assert.equal(count('bills'), 0);
  assert.equal(count('billitems'), 0);
});

test('BR-01 order belongs to token owner, not supplied userId', async () => {
  seedProduct();
  const { token } = await buyer();
  const other = await register('other@example.test');
  const response = await api('/Bill', { method: 'POST', token, body: order(other.Id) });
  assert.equal(response.status, 201);
  assert.equal(values('bills')[0].UserId, values('users').find(x => x.Email === 'buyer@example.test').Id);
});

test('AC-07 client cannot create Paid order or library access', async () => {
  seedProduct();
  const { user, token } = await buyer();
  const response = await api('/Bill', { method: 'POST', token, body: order(user.Id, { status: 'Paid' }) });
  assert.equal(response.status, 201);
  assert.equal(response.data.status, 'Pending');
  assert.deepEqual((await api('/User/products', { token })).data, []);
});

test('AC-07 server computes total and prices from catalog', async () => {
  seedProduct({ price: 19.99 });
  const { user, token } = await buyer();
  const response = await api('/Bill', { method: 'POST', token, body: order(user.Id) });
  assert.equal(response.status, 201, JSON.stringify(response));
  assert.equal(response.data.totalAmount, 39.98);
  assert.equal(values('billitems')[0].PriceAtPurchase, 19.99);
});

test('AC-08 Pending order does not unlock purchased game', async () => {
  seedProduct();
  const { user, token } = await buyer();
  const response = await api('/Bill', { method: 'POST', token, body: order(user.Id) });
  assert.equal(response.status, 201);
  assert.deepEqual((await api('/User/products', { token })).data, []);
});

for (const status of ['Paid', 'Completed']) {
  test(`AC-08 ${status} order unlocks the purchased game for its owner`, async () => {
    seedProduct({ name: 'Atlas Drift' });
    const { user, token } = await buyer();
    const created = await api('/Bill', { method: 'POST', token, body: order(user.Id) });
    assert.equal(created.status, 201);
    setBillStatus(created.data.id, status);
    const response = await api('/User/products', { token });
    assert.equal(response.status, 200);
    assert.deepEqual(response.data.map(product => product.name), ['Atlas Drift']);
  });
}

test('AC-08 paid game remains absent from another buyer library', async () => {
  seedProduct({ name: 'Atlas Drift' });
  const { user, token } = await buyer();
  const created = await api('/Bill', { method: 'POST', token, body: order(user.Id) });
  assert.equal(created.status, 201);
  setBillStatus(created.data.id, 'Paid');
  const otherToken = await register('other@example.test').then(() => login('other@example.test'));
  assert.deepEqual((await api('/User/products', { token: otherToken })).data, []);
});

test('BR-01 unauthenticated user cannot list bills', async () => {
  assert.equal((await api('/Bill')).status, 401);
});

test('BR-01 buyer cannot read another buyer bill by ID', async () => {
  seedProduct();
  const { user, token } = await buyer();
  const otherToken = await register('other@example.test').then(() => login('other@example.test'));
  const created = await api('/Bill', { method: 'POST', token, body: order(user.Id) });
  assert.equal(created.status, 201);
  assert.equal((await api(`/Bill/${created.data.id}`, { token: otherToken })).status, 403);
});

test('BR-04 buyer cannot forge Paid status through PUT', async () => {
  seedProduct();
  const { user, token } = await buyer();
  const created = await api('/Bill', { method: 'POST', token, body: order(user.Id) });
  assert.equal(created.status, 201);
  assert.equal((await api(`/Bill/${created.data.id}`, { method: 'PUT', token, body: { id: created.data.id, userId: user.Id, status: 'Paid', totalAmount: 0.01, currency: 'EUR' } })).status, 403);
  assert.deepEqual((await api('/User/products', { token })).data, []);
});

test('BR-04 buyer cannot delete order history', async () => {
  seedProduct();
  const { user, token } = await buyer();
  const created = await api('/Bill', { method: 'POST', token, body: order(user.Id) });
  assert.equal(created.status, 201);
  assert.equal((await api(`/Bill/${created.data.id}`, { method: 'DELETE', token })).status, 403);
});

test('BR-01 buyer cannot list all user accounts', async () => {
  const { token } = await buyer();
  assert.equal((await api('/User', { token })).status, 403);
});

test('BR-01 buyer cannot read another user by ID', async () => {
  const { token } = await buyer();
  const other = await register('other@example.test');
  assert.equal((await api(`/User/${other.Id}`, { token })).status, 403);
});

test('BR-01 buyer cannot read another full profile', async () => {
  const { token } = await buyer();
  const other = await register('other@example.test');
  assert.equal((await api(`/User/profile/${other.Id}`, { token })).status, 403);
});

test('BR-01 buyer cannot delete another account', async () => {
  const { token } = await buyer();
  const other = await register('other@example.test');
  assert.equal((await api(`/User/${other.Id}`, { method: 'DELETE', token })).status, 403);
  assert.equal(count('users'), 2);
});

test('BR-02 buyer cannot delete product file', async () => {
  const { token } = await buyer();
  assert.equal((await api('/File/product/987', { method: 'DELETE', token })).status, 403);
});

test('BR-01 another buyer cannot read avatar metadata', async () => {
  const { user } = await buyer();
  const otherToken = await register('other@example.test').then(() => login('other@example.test'));
  seedFile({ userId: user.Id });
  assert.equal((await api('/File/photo/44', { token: otherToken })).status, 403);
});

test('BR-01 another buyer cannot delete avatar', async () => {
  const { user } = await buyer();
  const otherToken = await register('other@example.test').then(() => login('other@example.test'));
  seedFile({ userId: user.Id });
  assert.equal((await api('/File/photo/44', { method: 'DELETE', token: otherToken })).status, 403);
  assert.equal(count('files'), 1);
});

test('BR-01 public product metadata does not disclose avatar metadata', async () => {
  const { user } = await buyer();
  seedFile({ userId: user.Id });
  assert.equal((await api('/File/product/file/44')).status, 404);
});

// Manual contributor scenario (observed during browser protocol on 08.12.2026):
// UI default country is Ukraine/UAH, while checkout currently accepts only EUR.
test('AC-07 unsupported currency is rejected without creating a bill', async () => {
  seedProduct({ id: 1, price: 24.99 });
  const { user, token } = await buyer();
  const response = await api('/Bill', {
    method: 'POST',
    token,
    body: order(user.Id, { currency: 'UAH', totalAmount: 24.99, items: [{ productId: 1, quantity: 1, price: 24.99 }] }),
  });
  assert.equal(response.status, 400);
  assert.equal(count('bills'), 0);
  assert.equal(count('billitems'), 0);
});
