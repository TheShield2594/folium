import { expect, test, type Page } from '@playwright/test';
import { ADMIN, expectNoViolations, go, openAs } from './helpers';

// Two admins with the same template open, as two tabs of the demo.

const FORM = 'Charitable gift annuity application';

async function openText(page: Page) {
  await go(page, '/admin/templates');
  await page.getByRole('link', { name: FORM }).click();
  await page.getByRole('button', { name: 'Page text' }).click();
  return page.getByRole('textbox', { name: 'Page 1' });
}

async function twoAdmins(page: Page) {
  await openAs(page, ADMIN);
  const other = await page.context().newPage();
  await other.goto('./');
  await expect(other.locator('main .toolbar').first()).toBeVisible();
  const mine = await openText(page);
  const theirs = await openText(other);
  await theirs.fill('Their text');
  await other.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(other.locator('.toast')).toContainText('Mapping saved');
  await mine.fill('My text');
  return { mine, theirs, other };
}

test('a save over someone else’s stops, and their version can be opened', async ({ page }) => {
  const { mine } = await twoAdmins(page);
  const save = page.getByRole('button', { name: 'Save', exact: true });
  await save.click();
  const dialog = page.getByRole('dialog', { name: 'Changed by someone else' });
  await expect(dialog).toBeVisible();
  await expectNoViolations(page);
  // Not now keeps the edits, still unsaved.
  await dialog.getByRole('button', { name: 'Not now' }).click();
  await expect(mine).toHaveValue('My text');
  await save.click();
  await dialog.getByRole('button', { name: 'Open their version' }).click();
  await expect(mine).toHaveValue('Their text');
  await expect(save).toBeDisabled();
});

test('publishing stops too, stays in the editor, and Keep mine replaces theirs', async ({ page }) => {
  const { mine, other } = await twoAdmins(page);
  await page.getByRole('button', { name: 'Add overlay field' }).click();
  await page.getByRole('button', { name: 'Place here' }).click();
  await page.getByRole('button', { name: 'Publish…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^(Publish now|Schedule)$/ }).click();
  await page.getByRole('dialog', { name: 'Changed by someone else' }).getByRole('button', { name: 'Keep mine' }).click();
  await expect(page.locator('.toast')).toContainText('Mapping saved');
  await page.getByRole('button', { name: 'Page text' }).click();
  await expect(mine).toHaveValue('My text');
  await go(other, '/admin/people');
  await other.reload();
  await expect(await openText(other)).toHaveValue('My text');
});
