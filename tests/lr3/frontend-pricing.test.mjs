import test from 'node:test';
import assert from 'node:assert/strict';
import { getUnitPrice, getCartTotal, canCheckout } from '../../Luden-Front-End-main/src/shared/lib/cartPricing.ts';

test('AC-06 catalog numeric price is used for cart arithmetic', () => {
  assert.equal(getUnitPrice({ price: '19.99 €', priceValue: 19.99 }), 19.99);
});

test('AC-06 decimal text is not truncated', () => {
  assert.equal(getUnitPrice({ price: '19,99 €' }), 19.99);
});

test('AC-06 changing quantity updates total in cents', () => {
  assert.equal(getCartTotal([{ game: { priceValue: 19.99 }, quantity: 2 }]), 39.98);
});

test('AC-06 removing last item yields zero total', () => {
  assert.equal(getCartTotal([]), 0);
});

test('AC-06.3 empty cart disables checkout', () => {
  assert.equal(canCheckout([]), false);
  assert.equal(canCheckout([{ game: { priceValue: 19.99 }, quantity: 1 }]), true);
});

test('AC-06 invalid quantity disables checkout', () => {
  assert.equal(canCheckout([{ game: { priceValue: 19.99 }, quantity: 0 }]), false);
});
