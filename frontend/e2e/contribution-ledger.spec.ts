import { expect, test } from '@playwright/test';

async function registerUser(page: import('@playwright/test').Page): Promise<void> {
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  await page.goto('/auth/register');
  await page.getByLabel('Name').fill('Playwright Test');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('playwright-test-password');
  await page.getByLabel('Confirm Password').fill('playwright-test-password');
  await page.getByRole('button', { name: 'Create Account' }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

test('registers, records year-specific contribution usage, restores the session, and logs out', async ({ page }) => {
  await registerUser(page);

  await page.goto('/contribution-limits');
  await expect(page.getByRole('heading', { name: 'Contribution Limit Tracker' })).toBeVisible();

  const tfsaRow = page.locator('tbody tr').filter({ hasText: 'TFSA' });
  await tfsaRow.locator('input[name="TFSALimit"]').fill('100');
  await tfsaRow.getByRole('button', { name: 'Save' }).click();

  await page.getByLabel('Description (optional)').fill('Playwright contribution');
  await page.getByLabel('Amount').fill('125.67');
  await page.getByRole('button', { name: 'Record contribution' }).click();

  await expect(page.getByText('Playwright contribution')).toBeVisible();
  await expect(tfsaRow).toContainText('$125.67');
  await page.reload();
  await expect(page.getByText('Playwright contribution')).toBeVisible();
  await expect(page.locator('.user-name')).toContainText('Playwright Test');

  await page.getByRole('button', { name: 'Sign Out' }).click();
  await expect(page).toHaveURL(/\/auth\/login/);
});
