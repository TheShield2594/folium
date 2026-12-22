import { expect, test } from '@playwright/test';
import { ADMIN, ADVISOR, expectNoViolations, go, openAs, openReview } from './helpers';

// The screen-reader script in docs/ACCESSIBILITY.md, checked against the accessibility tree:
// the names, roles, states and live regions the browser hands to NVDA, JAWS and VoiceOver.
// It can't say how they read them, so the script still needs running by a person.

test('1. Find forms: adding and starring are toggles', async ({ page }) => {
  await openAs(page, ADVISOR);
  await go(page, '/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Forms for/);
  const add = page.getByRole('button', { name: 'Add Beneficiary designation to packet' });
  await expect(add).toHaveAttribute('aria-pressed', 'false');
  await add.click();
  await expect(page.getByRole('button', { name: 'Remove Beneficiary designation from packet' })).toHaveAttribute('aria-pressed', 'true');
});

test('2 and 3. Review: tabs, page, fields and checks say what they are', async ({ page }) => {
  await openAs(page, ADVISOR);
  await openReview(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Prefill & review' })).toBeVisible();
  await expect(page.getByRole('tab', { selected: true })).toHaveAccessibleName(/Beneficiary designation.*(to fill|to fix)/);
  await expect(page.getByRole('tabpanel').getByRole('group', { name: /^Page 1 of/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Owner name: Jordan A. Miller, Contact record' })).toBeVisible();
  const checks = page.locator('.check-item');
  expect(await checks.count()).toBeGreaterThan(1);
  for (const c of await checks.all()) await expect(c).toHaveText(/^(Passed|Note|To fix):/);
  await page.getByRole('button', { name: /share %.*needs input/ }).first().click();
  const input = page.locator('.review-side :focus');
  await expect(input).toHaveAccessibleName(/share %.*required/i);
  await expect(input).toHaveAccessibleDescription(/total 100%/);
});

test('4. Send: each signer has an order and labelled inputs', async ({ page }) => {
  await openAs(page, ADVISOR);
  await openReview(page);
  await go(page, '/send');
  const signers = page.getByRole('region', { name: 'Signers' });
  await expect(signers).toContainText('Signs in position 1');
  await expect(signers.getByRole('textbox', { name: 'Owner name', exact: true })).toBeVisible();
  await expect(signers.getByRole('textbox', { name: 'Owner email', exact: true })).toBeVisible();
});

test('5. Requests: progress is a list, and a toast is a status', async ({ page }) => {
  await openAs(page, ADVISOR);
  // The live region has to be there before the message for it to be announced.
  await expect(page.locator('.toasts[role="status"][aria-live="polite"]')).toBeAttached();
  await go(page, '/requests');
  await expect(page.locator('.toasts[role="status"] .toast')).toContainText('envelope expired');
  await expect(page.getByRole('list', { name: 'Progress' }).first()).toContainText('Signed');
});

test('6. Templates: mapping inputs are labelled with their PDF field', async ({ page }) => {
  await openAs(page, ADMIN);
  await go(page, '/admin/templates');
  await page.getByRole('link', { name: 'Address and contact change' }).first().click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/ · Rev /);
  const inputs = page.getByRole('region', { name: 'Field mapping' }).locator('tbody').locator('input, select');
  await expect(inputs.first()).toBeVisible();
  const unnamed = await inputs.evaluateAll((els) => els.filter((e) => !e.getAttribute('aria-label') && !(e as HTMLInputElement).labels?.length).length);
  expect(unnamed).toBe(0);
});

test('a scanned form reads the text typed for it (1.1.1)', async ({ page }) => {
  await openAs(page, ADMIN);
  await go(page, '/admin/templates');
  await page.getByRole('link', { name: 'Charitable gift annuity application' }).click();
  const sheet = page.getByRole('group', { name: 'Page 1 of 1' });
  await expect(sheet).toContainText('This page is a scan');
  await expect(sheet.locator('.pdf-text')).toHaveCount(0);

  await page.getByRole('button', { name: 'Page text' }).click();
  const box = page.getByRole('textbox', { name: 'Page 1' });
  await expect(box).toHaveAccessibleDescription(/scan with no text/);
  await box.fill('Charitable gift annuity application\nSection 1: Donor');
  await expect(sheet.getByRole('paragraph')).toHaveText(['Charitable gift annuity application', 'Section 1: Donor']);
  await expectNoViolations(page);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.toast')).toContainText('Mapping saved');
  await go(page, '/admin/settings');
  await go(page, '/admin/templates');
  await page.getByRole('link', { name: 'Charitable gift annuity application' }).click();
  await expect(sheet).toContainText('Section 1: Donor');
});

test('publishing a scan without its text says so', async ({ page }) => {
  await openAs(page, ADMIN);
  await go(page, '/admin/templates');
  await page.getByRole('link', { name: 'Charitable gift annuity application' }).click();
  await page.getByRole('button', { name: 'Add overlay field' }).click();
  await page.getByRole('button', { name: 'Place here' }).click();
  await page.getByRole('button', { name: 'Publish…' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Page 1 is a scan');
  await dialog.getByRole('button', { name: 'Add the text' }).click();
  await expect(page.getByRole('heading', { name: 'Page text' })).toBeVisible();
});

test('publishing says so when the PDF could not be checked for text', async ({ page }) => {
  await page.route('**/pdf.worker*', (r) => r.abort());
  await openAs(page, ADMIN);
  await go(page, '/admin/templates');
  await page.getByRole('link', { name: 'Charitable gift annuity application' }).click();
  await page.getByRole('button', { name: 'Add overlay field' }).click();
  await page.getByRole('button', { name: 'Place here' }).click();
  await page.getByRole('button', { name: 'Publish…' }).click();
  await expect(page.getByRole('dialog')).toContainText('Couldn’t check page 1 for text');
});
