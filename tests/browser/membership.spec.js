import { test, expect } from '@playwright/test';

const userId = '00000000-0000-4000-8000-000000000002';

async function mockBackend(page, { admin = false } = {}) {
  const unexpected = [];
  const saved = [];
  const profile = {
    id: userId, full_name: 'Test UP Alum', phone: '+48 123 456 789', city: 'Warsaw',
    college: 'UP Diliman', graduation_year: 2015, photo_path: null, status: 'pending',
    directory_consent: true, share_phone: false, privacy_accepted_at: new Date().toISOString(),
    submitted_at: new Date().toISOString(), review_note: '',
  };
  const payload = Buffer.from(JSON.stringify({ sub: userId, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url');
  await page.route('https://ktrywlfeqerkmvnuhsxt.supabase.co/**', async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    let response;
    if (path === '/auth/v1/token') {
      response = {
        access_token: `header.${payload}.signature`, refresh_token: 'test-refresh',
        token_type: 'bearer', expires_in: 3600,
        user: { id: userId, email: 'alum@example.test', aud: 'authenticated', role: 'authenticated', user_metadata: { full_name: profile.full_name } },
      };
    } else if (path === '/rest/v1/rpc/upaa_ensure_profile') response = null;
    else if (path === '/rest/v1/rpc/upaa_is_admin') response = admin;
    else if (path === '/rest/v1/upaa_profiles') {
      response = url.searchParams.has('id') ? profile : [profile];
    } else if (path === '/rest/v1/rpc/upaa_save_application') {
      const input = route.request().postDataJSON();
      saved.push(input);
      Object.assign(profile, {
        full_name: input.p_full_name, city: input.p_city, phone: input.p_phone,
        directory_consent: input.p_directory_consent, share_phone: input.p_share_phone,
      });
      response = profile.status;
    } else if (path === '/rest/v1/rpc/upaa_member_directory') {
      response = profile.directory_consent ? [{ ...profile, phone: profile.share_phone ? profile.phone : null }] : [];
    } else if (path === '/rest/v1/rpc/upaa_review_application') {
      profile.status = route.request().postDataJSON().p_status;
      response = null;
    } else if (path === '/auth/v1/logout') response = null;
    else {
      unexpected.push(`${route.request().method()} ${path}`);
      await route.fulfill({ status: 500, json: { message: 'Unexpected test request' } });
      return;
    }
    await route.fulfill({ status: 200, json: response });
  });
  return { profile, saved, unexpected };
}

async function login(page) {
  await page.goto('./#account');
  await page.getByLabel('Email address').fill('alum@example.test');
  await page.getByLabel('Password', { exact: true }).fill('a-test-passphrase');
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'A little about you.' })).toBeVisible();
}

test('a pending member can update their profile but cannot browse the directory until approved', async ({ page }) => {
  const backend = await mockBackend(page);
  await login(page);
  await expect(page.getByText('Your application is awaiting administrator review.', { exact: false })).toBeVisible();
  await page.getByLabel('City in Poland').fill('Krakow');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Your application is saved' })).toBeVisible();
  expect(backend.saved[0].p_city).toBe('Krakow');
  expect(backend.saved[0].p_share_phone).toBe(false);
  await page.getByRole('link', { name: 'Directory', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Connections start with trust.' })).toBeVisible();
  backend.profile.status = 'approved';
  await page.getByRole('link', { name: 'My account' }).click();
  await page.getByRole('link', { name: 'Explore the member directory' }).click();
  await expect(page.getByRole('heading', { name: 'Test UP Alum' })).toBeVisible();
  await expect(page.getByText('Krakow, Poland')).toBeVisible();
  await expect(page.getByText('Contact:', { exact: false })).toHaveCount(0);
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('button', { name: 'Log in', exact: true })).toBeVisible();
  expect(backend.unexpected).toEqual([]);
});

test('an administrator can review an application through the server review operation', async ({ page }) => {
  const backend = await mockBackend(page, { admin: true });
  await login(page);
  await page.getByRole('link', { name: 'Manage members' }).click();
  await expect(page.getByRole('heading', { name: 'Grow a trusted community.' })).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Approve membership' }).click();
  await expect(page.getByRole('button', { name: 'Revoke membership' })).toBeVisible();
  expect(backend.profile.status).toBe('approved');
  expect(backend.unexpected).toEqual([]);
});
