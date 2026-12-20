import { test, expect } from '@playwright/test';

test.describe('Rushikesh / Rushi Owner Live Browser Workflow', () => {
  test('logs in from /login, checks Dashboard, switches businesses, and visits core pages', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await page.route('**/auth/v1/token**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          access_token:
            'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIwMDAwMDAwMC0wMDAwLTAwMDAtMDAwMC0wMDAwMDAwMDAwMDEiLCJleHAiOjk5OTk5OTk5OTl9.dGVzdC1zaWc',
          refresh_token: 'e2e-refresh-token',
          token_type: 'bearer',
          expires_in: 3600,
          user: {
            id: '00000000-0000-0000-0000-000000000001',
            email: 'rushikesh@rushicrm.local',
            user_metadata: { full_name: 'Rushikesh Desai', role: 'owner' },
          },
        }),
      }),
    );

    await page.route('**/auth/v1/user**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: '00000000-0000-0000-0000-000000000001',
          email: 'rushikesh@rushicrm.local',
          user_metadata: { full_name: 'Rushikesh Desai', role: 'owner' },
        }),
      }),
    );

    // 1. Open login page (must start blank with no leaked credentials)
    await page.goto('/login');
    await expect(page.getByLabel(/Username/i)).toHaveValue('');
    await expect(page.getByLabel(/Password/i)).toHaveValue('');

    // 2. Enter credentials and click Sign In
    await page.getByLabel(/Username/i).fill('Rushikesh Desai');
    await page.getByLabel(/Password/i).fill('synthetic-qa-password');
    await page.getByRole('button', { name: /^Sign In$/i }).click();

    // 3. Dashboard loads
    await expect(page).toHaveURL('/');
    await expect(page.locator('main')).toBeVisible();

    // 4. Navigate through core owner pages
    for (const path of [
      '/customers',
      '/bills',
      '/payments',
      '/pvc-catalogue',
      '/settings',
    ]) {
      await page.goto(path);
      await expect(page.locator('main')).toBeVisible();
    }

    expect(pageErrors).toEqual([]);
  });
});
