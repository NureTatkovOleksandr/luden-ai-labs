import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { start, stop, reset, failNextPatch, failNextProductRead, api, buyer, register, login, seedProduct, setBillStatus, count, values } from './harness.mjs';

before(start);
after(stop);
beforeEach(reset);

const order = (items, currency = 'EUR') => ({ currency, bonusPointsUsed: 0, items });
const createBill = async (token, productId = 1, quantity = 1) => {
  const response = await api('/Bill', { method: 'POST', token, body: order([{ productId, quantity }]) });
  assert.equal(response.status, 201, JSON.stringify(response));
  return response.data;
};
const createIntent = async (token, billId) => {
  const response = await api('/Payment/stripe/create', { method: 'POST', token, body: billId });
  assert.equal(response.status, 200, JSON.stringify(response));
  return response.data.paymentIntentId;
};
const completeIntent = (token, intentId) => api('/Payment/stripe/complete', { method: 'POST', token, body: intentId });

test('AC-03 catalog storage error is not mistaken for an empty catalog and retry succeeds', async () => {
  seedProduct({ name: 'Atlas Drift' });
  failNextProductRead();
  const failure = await api('/Product');
  assert.equal(failure.status, 503);
  assert.doesNotMatch(String(failure.data), /Injected catalog read failure|Exception|stack trace/i);
  const retried = await api('/Product');
  assert.equal(retried.status, 200);
  assert.deepEqual(retried.data.map(product => product.name), ['Atlas Drift']);
});

test('NFR-03 failed atomic Firebase write leaves no bill or bill items', async () => {
  seedProduct({ price: 19.99 });
  const { token } = await buyer();
  failNextPatch();
  const result = await api('/Bill', { method: 'POST', token, body: order([{ productId: 1, quantity: 2 }]) });
  assert.equal(result.status, 503);
  assert.equal(count('bills'), 0);
  assert.equal(count('billitems'), 0);
  assert.doesNotMatch(String(result.data), /Injected Firebase failure|Exception|stack trace/i);
});

test('AC-07 atomic order writes every item with the server EUR total', async () => {
  seedProduct({ id: 1, price: 19.99 });
  seedProduct({ id: 2, price: 2.50 });
  const { token } = await buyer();
  const result = await api('/Bill', { method: 'POST', token, body: order([
    { productId: 1, quantity: 2, price: 0.01 },
    { productId: 2, quantity: 2, price: 0.01 },
  ]) });
  assert.equal(result.status, 201, JSON.stringify(result));
  assert.equal(result.data.currency, 'EUR');
  assert.equal(result.data.totalAmount, 44.98);
  assert.equal(count('bills'), 1);
  assert.equal(count('billitems'), 2);
  assert.deepEqual(values('billitems').map(item => item.PriceAtPurchase).sort((a, b) => a - b), [2.5, 19.99]);
});

test('AC-07 legacy fractional product price is rounded once per unit in Demo', async () => {
  seedProduct({ price: 19.994 });
  const { token } = await buyer();
  const bill = await createBill(token, 1, 2);
  assert.equal(bill.totalAmount, 39.98);
  assert.equal(values('billitems')[0].PriceAtPurchase, 19.99);
  const intent = await createIntent(token, bill.id);
  assert.equal((await completeIntent(token, intent)).status, 200);
  assert.equal(values('paymentorders')[0].AmountInMinorUnits, 3998);
});

test('security new password hashes use a random salt and verify', async () => {
  const first = await register('first@example.test');
  const second = await register('second@example.test');
  assert.notEqual(first.PasswordHash, second.PasswordHash);
  assert.ok(first.PasswordHash.length > 64);
  assert.ok(await login('first@example.test'));
});

test('security legacy SHA-256 hash migrates only after correct login', async () => {
  const user = await register('legacy@example.test');
  const legacy = createHash('sha256').update('correct-password').digest('hex');
  user.PasswordHash = legacy;
  assert.equal((await api('/Authorization/login', { method: 'POST', body: {
    email: 'legacy@example.test', password: 'wrong',
  } })).status, 400);
  assert.equal(user.PasswordHash, legacy);
  assert.ok(await login('legacy@example.test'));
  assert.notEqual(values('users')[0].PasswordHash, legacy);
  assert.ok(values('users')[0].PasswordHash.length > 64);
  assert.ok(await login('legacy@example.test'));
});

test('AC-07 demo EUR payment uses the bill amount and unlocks only the owner library', async () => {
  seedProduct({ price: 19.99, name: 'Atlas Drift' });
  const { token } = await buyer();
  const otherToken = await register('other@example.test').then(() => login('other@example.test'));
  const bill = await createBill(token, 1, 2);
  assert.equal(bill.currency, 'EUR');
  assert.equal(bill.totalAmount, 39.98);
  assert.deepEqual((await api('/User/products', { token })).data, []);
  const intent = await createIntent(token, bill.id);
  assert.match(intent, /^demo_/);
  assert.equal((await completeIntent(token, intent)).status, 200);
  assert.equal((await api(`/Bill/${bill.id}`, { token })).data.status, 'Paid');
  assert.deepEqual((await api('/User/products', { token })).data.map(game => game.name), ['Atlas Drift']);
  assert.deepEqual((await api('/User/products', { token: otherToken })).data, []);
  assert.equal(count('paymentorders'), 1);
  assert.equal(count('licenses'), 2);
  assert.equal(values('paymentorders')[0].AmountInMinorUnits, 3998);
  assert.equal(values('paymentorders')[0].Currency, 'EUR');
});

test('AC-07.3 declined demo payment keeps earlier purchases but not the new game', async () => {
  seedProduct({ id: 1, name: 'Owned' });
  seedProduct({ id: 2, name: 'Not paid' });
  const { token } = await buyer();
  const earlier = await createBill(token, 1);
  setBillStatus(earlier.id, 'Paid');
  const pending = await createBill(token, 2);
  const intent = await createIntent(token, pending.id);
  const declined = await api('/Payment/stripe/update-status', { method: 'POST', token, body: {
    paymentIntentId: intent, paymentMethod: '', action: 'decline',
  } });
  assert.equal(declined.status, 200);
  assert.equal((await completeIntent(token, intent)).status, 400);
  assert.deepEqual((await api('/User/products', { token })).data.map(game => game.name), ['Owned']);
  assert.equal(count('paymentorders'), 0);
  assert.equal(count('licenses'), 0);
});

test('AC-07.5 cancelled demo intent does not grant a game', async () => {
  seedProduct();
  const { token } = await buyer();
  const bill = await createBill(token);
  const intent = await createIntent(token, bill.id);
  assert.equal((await api('/Payment/stripe/update-status', { method: 'POST', token, body: {
    paymentIntentId: intent, paymentMethod: '', action: 'cancel',
  } })).status, 200);
  assert.equal((await completeIntent(token, intent)).status, 400);
  assert.equal((await api(`/Bill/${bill.id}`, { token })).data.status, 'Pending');
  assert.deepEqual((await api('/User/products', { token })).data, []);
});

test('AC-07.4 repeated demo completion has one payment and one license per copy', async () => {
  seedProduct({ price: 19.99 });
  const { token } = await buyer();
  const bill = await createBill(token, 1, 2);
  const intent = await createIntent(token, bill.id);
  const [first, second] = await Promise.all([completeIntent(token, intent), completeIntent(token, intent)]);
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal(first.data.paymentId, second.data.paymentId);
  assert.equal(count('paymentorders'), 1);
  assert.equal(count('licenses'), 2);
});

test('security another buyer cannot complete the demo intent', async () => {
  seedProduct();
  const { token } = await buyer();
  const otherToken = await register('other@example.test').then(() => login('other@example.test'));
  const bill = await createBill(token);
  const intent = await createIntent(token, bill.id);
  assert.equal((await completeIntent(otherToken, intent)).status, 400);
  assert.equal(count('paymentorders'), 0);
  assert.equal(count('licenses'), 0);
});

test('security a buyer sees only license keys from their own paid bill items', async () => {
  seedProduct();
  const { token: firstToken } = await buyer();
  const secondToken = await register('second@example.test').then(() => login('second@example.test'));
  const firstBill = await createBill(firstToken);
  const secondBill = await createBill(secondToken);
  assert.equal((await completeIntent(firstToken, await createIntent(firstToken, firstBill.id))).status, 200);
  assert.equal((await completeIntent(secondToken, await createIntent(secondToken, secondBill.id))).status, 200);
  const firstLibrary = (await api('/User/products', { token: firstToken })).data;
  const secondLibrary = (await api('/User/products', { token: secondToken })).data;
  assert.equal(firstLibrary[0].licenses.length, 1);
  assert.equal(secondLibrary[0].licenses.length, 1);
  assert.notEqual(firstLibrary[0].licenses[0].licenseKey, secondLibrary[0].licenses[0].licenseKey);
});

test('NFR-03 failed demo delivery patch leaves bill pending and can retry once', async () => {
  seedProduct();
  const { token } = await buyer();
  const bill = await createBill(token);
  const intent = await createIntent(token, bill.id);
  failNextPatch();
  assert.equal((await completeIntent(token, intent)).status, 503);
  assert.equal((await api(`/Bill/${bill.id}`, { token })).data.status, 'Pending');
  assert.equal(count('paymentorders'), 0);
  assert.equal(count('licenses'), 0);
  assert.equal((await completeIntent(token, intent)).status, 200);
  assert.equal(count('paymentorders'), 1);
  assert.equal(count('licenses'), 1);
});
