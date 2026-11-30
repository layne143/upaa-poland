import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, isPublishableKey, validatePhoto, validateProfile } from '../src/validation.js';

const profile = {
  full_name: 'UP Alum', phone: '+48 123 456 789', city: 'Warsaw',
  college: 'UP Diliman, College of Engineering', graduation_year: '2015', privacy_accepted: true,
};

test('application validation accepts a complete profile and rejects missing consent and invalid contact details', () => {
  assert.doesNotThrow(() => validateProfile(profile));
  assert.throws(() => validateProfile({ ...profile, privacy_accepted: false }), /privacy/);
  assert.throws(() => validateProfile({ ...profile, phone: '<script>' }), /contact number/);
  assert.throws(() => validateProfile({ ...profile, phone: '-------' }), /contact number/);
  assert.throws(() => validateProfile({ ...profile, phone: '1234567890123456' }), /contact number/);
  assert.throws(() => validateProfile({ ...profile, city: ' ' }), /city/);
  assert.throws(() => validateProfile({ ...profile, graduation_year: new Date().getFullYear() + 1 }), /graduation/);
});

test('member content is escaped before it is rendered', () => {
  assert.equal(escapeHtml('<img onerror="alert(1)"> & \'text\''), '&lt;img onerror=&quot;alert(1)&quot;&gt; &amp; &#39;text&#39;');
});

test('frontend accepts public keys, not secret or service-role credentials', () => {
  const jwt = (role) => `header.${btoa(JSON.stringify({ role }))}.signature`;
  assert.equal(isPublishableKey('sb_publishable_example'), true);
  assert.equal(isPublishableKey(jwt('anon')), true);
  assert.equal(isPublishableKey(jwt('service_role')), false);
  assert.equal(isPublishableKey('sb_secret_example'), false);
  assert.equal(isPublishableKey('invalid'), false);
});

test('photo validation checks size, allowed type, and actual file signature', async () => {
  const png = new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], 'photo.png', { type: 'image/png' });
  assert.equal(await validatePhoto(png), 'png');
  const limit = new Uint8Array(2097152);
  limit.set([137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(await validatePhoto(new File([limit], 'limit.png', { type: 'image/png' })), 'png');
  await assert.rejects(() => validatePhoto(new File(['<svg/>'], 'fake.png', { type: 'image/png' })), /does not match/);
  await assert.rejects(() => validatePhoto(new File(['<svg/>'], 'photo.svg', { type: 'image/svg+xml' })), /JPEG, PNG, or WebP/);
  await assert.rejects(() => validatePhoto(new File([new Uint8Array(2097153)], 'large.png', { type: 'image/png' })), /2 MB/);
});
