import { test, expect } from '@playwright/test';

test('landing page, membership navigation, and private directory work without pretending the backend is connected', async ({ page }, testInfo) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('./');
  await expect(page.getByRole('heading', { name: /Rooted in UP/ })).toBeVisible();
  await expect(page.locator('.brand-mark')).toBeVisible();
  expect(await page.locator('.brand-mark').evaluate((image) => image.complete && image.naturalWidth > 0)).toBe(true);
  await expect(page.getByRole('link', { name: 'Become a member' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('home.png'), fullPage: true });
  await page.getByRole('link', { name: 'Become a member' }).click();
  await expect(page.getByText('Member registration is not open yet.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Log in', exact: true })).toBeDisabled();
  await page.getByRole('tab', { name: 'Create account' }).click();
  await expect(page.getByLabel('Full name', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create my account' })).toBeDisabled();
  await page.getByRole('link', { name: 'Directory', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Connections start with trust.' })).toBeVisible();
  await expect(page.locator('.member-card')).toHaveCount(0);
  await page.getByRole('link', { name: 'Privacy & your data' }).click();
  await expect(page.getByRole('heading', { name: 'Your details. Your choice.' })).toBeVisible();
  expect(errors).toEqual([]);
});
