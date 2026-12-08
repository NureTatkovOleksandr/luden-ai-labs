import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { start, stop, reset, failNextPatch, api, buyer, admin, seedProduct, setBillStatus, count, values } from './harness.mjs';

before(start);
after(stop);
beforeEach(reset);

async function billAndIntent(token, items) {
  const created = await api('/Bill', { method: 'POST', token, body: { currency: 'EUR', items } });
  assert.equal(created.status, 201, JSON.stringify(created));
  const intent = await api('/Payment/stripe/create', { method: 'POST', token, body: created.data.id });
  assert.equal(intent.status, 200, JSON.stringify(intent));
  return { bill: created.data, intentId: intent.data.paymentIntentId };
}

const confirm = (token, intentId, paymentMethod = '') => api('/Payment/stripe/update-status', {
  method: 'POST', token, body: { paymentIntentId: intentId, paymentMethod, action: 'confirm' },
});
const complete = (token, intentId) => api('/Payment/stripe/complete', { method: 'POST', token, body: intentId });

test('EUR unit cents are shared by legacy product, multi-item bill and Stripe boundary', async () => {
  seedProduct({ id: 1, price: 19.994 });
  seedProduct({ id: 2, price: 2.505 });
  const { token } = await buyer();
  assert.equal((await api('/Product/1')).data.price, 19.99);
  assert.equal((await api('/Product/2')).data.price, 2.51);
  const { bill, intentId } = await billAndIntent(token, [
    { productId: 1, quantity: 2 }, { productId: 2, quantity: 1 },
  ]);
  assert.equal(bill.totalAmount, 42.49);
  assert.match(intentId, /^pi_stub_4249_/);
  assert.deepEqual(values('billitems').map(x => x.PriceAtPurchase).sort((a, b) => a - b), [2.51, 19.99]);
  assert.equal((await confirm(token, intentId)).status, 200);
  assert.equal(values('paymentorders')[0].AmountInMinorUnits, 4249);
  assert.equal(values('paymentorders')[0].Currency, 'EUR');
  assert.equal(count('licenses'), 3);
});

test('admin edit canonicalizes a fractional input price before new orders', async () => {
  seedProduct({ price: 19.99 });
  const { token } = await admin();
  const changed = await api('/Product/1', { method: 'PUT', token, body: { price: 19.994 } });
  assert.equal(changed.status, 200, JSON.stringify(changed));
  assert.equal(changed.data.price, 19.99);
  assert.equal((await api('/Product/1')).data.price, 19.99);
});

test('admin create canonicalizes fractional product price', async () => {
  const { token } = await admin();
  const form = new FormData();
  for (const [key, value] of Object.entries({ name: 'Fractional', description: 'Test', price: '19.994', stock: '10', regionId: '1' }))
    form.set(key, value);
  const created = await api('/Product', { method: 'POST', token, body: form });
  assert.equal(created.status, 201, JSON.stringify(created));
  assert.equal(created.data.price, 19.99);
  assert.equal(values('products')[0].Price, 19.99);
});

test('confirmed Stripe-stub payment survives failed delivery and concurrent retry', async () => {
  seedProduct({ price: 19.99 });
  const { token } = await buyer();
  const { bill, intentId } = await billAndIntent(token, [{ productId: 1, quantity: 2 }]);
  assert.match(intentId, /^pi_stub_3998_/);
  failNextPatch();
  assert.equal((await confirm(token, intentId)).status, 503);
  assert.equal(count('paymentorders'), 1);
  assert.equal(values('paymentorders')[0].BillId, bill.id);
  assert.equal(values('paymentorders')[0].Success, false);
  assert.equal(count('licenses'), 0);
  assert.equal((await api(`/Bill/${bill.id}`, { token })).data.status, 'Pending');
  const attempts = await Promise.all([complete(token, intentId), complete(token, intentId)]);
  assert.deepEqual(attempts.map(x => x.status), [200, 200]);
  assert.equal(attempts[0].data.paymentId, attempts[1].data.paymentId);
  assert.equal(count('paymentorders'), 1);
  assert.equal(values('paymentorders')[0].Success, true);
  assert.equal(count('licenses'), 2);
  assert.equal((await api(`/Bill/${bill.id}`, { token })).data.status, 'Paid');
});

test('Stripe-stub refuses changed bill amount before delivery', async () => {
  seedProduct();
  const { token } = await buyer();
  const { bill, intentId } = await billAndIntent(token, [{ productId: 1, quantity: 1 }]);
  values('bills')[0].TotalAmount = 1;
  assert.equal((await confirm(token, intentId)).status, 400);
  assert.equal(count('paymentorders'), 0);
  assert.equal((await api(`/Bill/${bill.id}`, { token })).data.status, 'Pending');
});

test('Stripe-stub refuses changed bill items after intent creation', async () => {
  seedProduct();
  const { token } = await buyer();
  const { intentId } = await billAndIntent(token, [{ productId: 1, quantity: 1 }]);
  values('billitems')[0].PriceAtPurchase = 1;
  assert.equal((await confirm(token, intentId)).status, 400);
  assert.equal(count('paymentorders'), 0);
  assert.equal(count('licenses'), 0);
});

test('Stripe-stub decline and cancel do not add games or disturb earlier paid bill', async () => {
  seedProduct({ id: 1, name: 'Owned' });
  seedProduct({ id: 2, name: 'New' });
  const { token } = await buyer();
  const earlier = await api('/Bill', { method: 'POST', token, body: { currency: 'EUR', items: [{ productId: 1, quantity: 1 }] } });
  setBillStatus(earlier.data.id, 'Paid');
  const decline = await billAndIntent(token, [{ productId: 2, quantity: 1 }]);
  assert.equal((await confirm(token, decline.intentId, 'decline')).status, 200);
  assert.equal((await complete(token, decline.intentId)).status, 400);
  const canceled = await billAndIntent(token, [{ productId: 2, quantity: 1 }]);
  assert.equal((await api('/Payment/stripe/update-status', { method: 'POST', token, body: {
    paymentIntentId: canceled.intentId, paymentMethod: '', action: 'cancel',
  } })).status, 200);
  assert.equal((await complete(token, canceled.intentId)).status, 400);
  assert.deepEqual((await api('/User/products', { token })).data.map(x => x.name), ['Owned']);
  assert.equal(count('paymentorders'), 0);
  assert.equal(count('licenses'), 0);
});
