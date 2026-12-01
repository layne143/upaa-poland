import { test, expect } from '@playwright/test';

test('visitors can explore fictional members without contacting Supabase', async ({ page }) => {
  const backendRequests = [];
  page.on('request', (request) => {
    if (new URL(request.url()).hostname.endsWith('.supabase.co')) backendRequests.push(request.url());
  });
  await page.goto('./#account');
  await expect(page.getByText('Trial mode: no real account is created.', { exact: false })).toBeVisible();
  await expect(page.getByLabel('Email address')).toHaveCount(0);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Member profile' })).toBeVisible();
  await expect(page.getByText('fictional, read-only profile', { exact: false })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Member profile' })).toBeVisible();
  await page.getByRole('link', { name: 'Explore the member directory' }).click();
  await expect(page.locator('.member-card')).toHaveCount(2);
  await expect(page.getByRole('heading', { name: 'Ana Santos' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Marco Reyes' })).toBeVisible();
  await page.getByRole('button', { name: 'Log out' }).click();
  await page.getByRole('link', { name: 'Directory', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Connections start with trust.' })).toBeVisible();
  expect(backendRequests).toEqual([]);
});
