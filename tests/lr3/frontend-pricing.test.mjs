import test from 'node:test';
import assert from 'node:assert/strict';
import { getUnitPrice, getCartTotal, canCheckout, priceInCents } from '../../Luden-Front-End-main/src/shared/lib/cartPricing.ts';
import { COUNTRIES } from '../../Luden-Front-End-main/src/shared/const/countries.ts';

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

test('AC-07 supported countries use the backend EUR price without conversion', () => {
  assert.ok(COUNTRIES.length > 0);
  assert.ok(COUNTRIES.every(country => country.currency === 'EUR' && country.rate === 1));
});

test('AC-07 fractional EUR price and two copies total exactly 39.98', () => {
  const items = [{ game: { priceValue: 19.99 }, quantity: 2 }];
  assert.equal(getCartTotal(items), 39.98);
  assert.equal(canCheckout(items), true);
});

test('AC-06 invalid or zero product price disables checkout', () => {
  assert.equal(canCheckout([{ game: { priceValue: 0 }, quantity: 1 }]), false);
  assert.equal(canCheckout([{ game: { priceValue: -1 }, quantity: 1 }]), false);
});

test('AC-06 quantity over 100 disables checkout', () => {
  assert.equal(canCheckout([{ game: { priceValue: 19.99 }, quantity: 101 }]), false);
});

test('AC-07 legacy fractional unit prices match server cents before checkout', () => {
  const items = [{ game: { priceValue: 19.994 }, quantity: 2 }];
  assert.equal(priceInCents(19.994), 1999);
  assert.equal(getCartTotal(items), 39.98);
  assert.equal(canCheckout(items), true);
});

test('AC-07 multi-item cart uses per-unit half-away-from-zero cents', () => {
  assert.equal(getCartTotal([
    { game: { priceValue: 19.994 }, quantity: 2 },
    { game: { priceValue: 2.505 }, quantity: 1 },
  ]), 42.49);
});
