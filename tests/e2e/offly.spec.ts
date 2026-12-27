import { expect, test } from '@playwright/test';

test.describe('OFFLY End-to-End Flow & Genuine Screenshots', () => {
  test('verifies full workspace, explorer, word, sheets, pdf, settings, update, and saves screenshots', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    // Wait for splash screen to transition to welcome screen
    await expect(page.getByRole('button', { name: /Create New Workspace/i })).toBeVisible({
      timeout: 10_000,
    });

    // 1. Welcome Screen screenshot
    await page.screenshot({ path: 'screenshots/welcome.png' });

    // 2. Workspace Creation Modal screenshot
    await page.getByRole('button', { name: /Create New Workspace/i }).click();
    await expect(page.getByRole('dialog', { name: /Create New Workspace/i })).toBeVisible();
    await page.screenshot({ path: 'screenshots/workspace-selection.png' });

    // Create the workspace
    await page.getByRole('button', { name: /^Create Workspace$/i }).click();
    await expect(page.getByRole('heading', { name: 'OFFLY_Workspace' })).toBeVisible({
      timeout: 15_000,
    });
    // Dismiss transient creation toast for clean product screenshots
    const dismissBtn = page.getByRole('button', { name: 'Dismiss notification' }).first();
    if (await dismissBtn.isVisible().catch(() => false)) await dismissBtn.click();
    await page.waitForTimeout(300);

    // 3. Main Dashboard screenshot
    await page.screenshot({ path: 'screenshots/dashboard.png' });

    // 4. File Explorer screenshot (navigate into Documents -> Word)
    await page.getByText('Documents', { exact: true }).first().dblclick();
    await page.waitForTimeout(200);
    await page.screenshot({ path: 'screenshots/explorer.png' });

    // 5. Open Word Studio document
    await page.getByRole('button', { name: 'Word', exact: true }).click();
    await page.getByText('Getting Started.html').first().click();
    await expect(page.locator('.offly-prose')).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: 'screenshots/word-studio.png' });

    // 6. Open Sheets Studio workbook
    await page.getByRole('button', { name: 'Sheets', exact: true }).click();
    await page.getByText('Quarterly Budget.offlysheet').first().click();
    await page.waitForTimeout(1800);
    await page.screenshot({ path: 'screenshots/sheets-studio.png' });

    // 7. Open PDF Studio document
    await page.getByRole('button', { name: 'PDF', exact: true }).click();
    await page.getByText('OFFLY Product Brief.pdf').first().click();
    await expect(page.locator('.offly-print-area canvas')).toBeVisible({ timeout: 12_000 });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: 'screenshots/pdf-studio.png' });

    // 8. Open Settings modal (Storage & Backup tab)
    await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
    await page.getByRole('button', { name: 'Storage & Backup' }).click();
    await page.getByRole('button', { name: 'Create Backup' }).click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: 'screenshots/settings.png' });
    await page.getByRole('button', { name: 'Close dialog' }).click();

    // 9. Open Update dialog
    await page.getByRole('button', { name: 'Tools', exact: true }).click();
    await page.getByRole('button', { name: 'Check for Updates' }).click();
    await expect(page.getByRole('dialog', { name: 'OFFLY Updates' })).toBeVisible();
    await page.waitForTimeout(800);
    await page.screenshot({ path: 'screenshots/update-dialog.png' });
    await page.getByRole('button', { name: 'Close dialog' }).click();

    // 10. Trigger a real validation error dialog to capture save/error recovery UX
    await page.getByRole('button', { name: 'Explorer', exact: true }).click();
    await page.getByRole('button', { name: 'New folder' }).click();
    await page.getByPlaceholder('Folder name').fill('invalid:name*');
    await page.getByRole('button', { name: /^Create$/i }).click();
    await expect(page.getByRole('dialog', { name: /Action Could Not Be Completed/i })).toBeVisible();
    await page.screenshot({ path: 'screenshots/error-dialog.png' });

    // Assert zero uncaught runtime errors
    expect(errors).toEqual([]);
  });
});
