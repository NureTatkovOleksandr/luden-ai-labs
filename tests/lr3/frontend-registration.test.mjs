import test from 'node:test';
import assert from 'node:assert/strict';
import { validateRegistration } from '../../Luden-Front-End-main/src/shared/lib/registrationValidation.ts';

test('AC-01.1 empty registration fields stop submission', () => {
  assert.equal(validateRegistration('', 'password', 'password'), 'missing');
  assert.equal(validateRegistration('a@b.test', '', 'password'), 'missing');
});

test('AC-01.4 mismatched confirmation stops submission', () => {
  assert.equal(validateRegistration('a@b.test', 'first', 'second'), 'mismatch');
});

test('AC-01.2 matching registration fields may proceed', () => {
  assert.equal(validateRegistration('a@b.test', 'password', 'password'), null);
});
