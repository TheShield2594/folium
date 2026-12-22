import { expect, test, type Page } from '@playwright/test';
import { ADMIN, ADVISOR, expectNoViolations, go, openAs, openReview } from './helpers';

// What WCAG 2.2 adds and what axe can't judge: focus that's never hidden, a way to every
// small PDF box, the PDF's printed text, and the contrast of control edges and placeholders.

/** Tab through the page and list the stops where nothing of the focused element can be seen (2.4.11). */
async function hiddenStops(page: Page, presses: number, key = 'Tab') {
  const hidden: string[] = [];
  for (let i = 0; i < presses; i++) {
    await page.keyboard.press(key);
    const stop = await page.evaluate(async () => {
      // Let the focus scroll and the skip link's entrance finish.
      await new Promise((r) => setTimeout(r, 60));
      const el = document.activeElement as HTMLElement;
      if (!el || el === document.body) return;
      const b = el.getBoundingClientRect();
      for (let x = 1; x <= 7; x++)
        for (let y = 1; y <= 7; y++) {
          const hit = document.elementFromPoint(b.left + (b.width * x) / 8, b.top + (b.height * y) / 8);
          if (hit && (el.contains(hit) || hit.closest('.switch')?.contains(el) || hit.closest('label')?.contains(el))) return;
        }
      return `${el.tagName} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').slice(0, 40)}" at ${Math.round(b.left)},${Math.round(b.top)}`;
    });
    if (stop) hidden.push(stop);
  }
  return hidden;
}

test.describe('narrow window', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test('the closed sidebar is out of the tab order; open, it takes focus and gives it back', async ({ page }) => {
    await openAs(page, ADVISOR);
    const inSidebar = () => page.evaluate(() => !!document.activeElement?.closest('.sidebar'));
    await page.keyboard.press('Tab'); // the skip link
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      expect(await inSidebar()).toBe(false);
    }
    const open = page.getByRole('button', { name: 'Show sidebar' });
    await open.focus();
    await page.keyboard.press('Enter');
    await expect.poll(inSidebar).toBe(true);
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => !!document.activeElement?.closest('main'))).toBe(false);
    }
    await page.locator('.sidebar a').first().focus();
    await page.keyboard.press('Escape');
    await expect(open).toBeFocused();

    // Nor can Shift+Tab reach the skip link, which has nowhere to go while it's open.
    await open.click();
    await expect.poll(inSidebar).toBe(true);
    await page.keyboard.press('Shift+Tab');
    expect(await page.evaluate(() => document.activeElement?.className)).not.toContain('skip-link');

    // The search palette closes it too, and focus goes on to the new screen.
    await page.locator('#sidebar').focus();
    await page.keyboard.press('Control+k');
    await page.getByRole('dialog').getByRole('combobox').fill('Settings');
    await page.keyboard.press('Enter');
    await expect(page.locator('main[data-route="/settings"]')).toBeFocused();
    await expect(page.locator('.app')).not.toHaveAttribute('data-sidebar', 'open');

    // A link closes it and goes on to the screen, even the one already showing.
    for (let i = 0; i < 2; i++) {
      await open.click();
      await page.getByRole('link', { name: /Drafts/ }).click();
      await expect(page.locator('main[data-route="/drafts"]')).toBeFocused();
    }
  });
});

// 1280 x 1024 at 400% zoom: short as well as narrow.
test.describe('320 x 256', () => {
  test.use({ viewport: { width: 320, height: 256 } });
  for (const [who, paths] of [
    [ADVISOR, ['/today', '/', '/packets', '/requests', '/client', '/settings', '/review', '/send']],
    [ADMIN, ['/admin/templates', '/admin/people', '/admin/feedback', '/admin/firm', '/admin/settings', '/admin/readiness', 'editor']],
  ] as const) {
    for (const path of paths) {
      test(`focus stays in view: ${path}`, async ({ page }) => {
        await openAs(page, who);
        if (path === '/review' || path === '/send') await openReview(page);
        if (path === 'editor') {
          await go(page, '/admin/templates');
          await page.locator('a.row-link').first().click();
          await expect(page.locator('.pdf-overlay').first()).toBeVisible();
        } else await go(page, path);
        expect(await hiddenStops(page, 45)).toEqual([]);
        expect(await hiddenStops(page, 20, 'Shift+Tab')).toEqual([]);
        await expectNoViolations(page);
      });
    }
  }
});

test('every PDF box has a full-size way to edit it (2.5.8)', async ({ page }) => {
  await openAs(page, ADVISOR);
  await openReview(page);
  await page.getByRole('tab', { name: /Beneficiary/ }).first().click();
  await expect(page.locator('.pdf-overlay button.hl').first()).toBeVisible();
  const labels = await page.locator('.pdf-overlay button.hl').evaluateAll((els) => [...new Map(els.map((e) => [(e as HTMLElement).dataset.key!, e.getAttribute('aria-label')!])).entries()]);
  expect(labels.length).toBeGreaterThan(20);
  const side = page.locator('.review-side');
  await side.getByRole('button', { name: /^Fields/ }).click();
  await side.getByRole('button', { name: /optional fields?$/ }).click();
  const needed = await side.locator('[id^="in-"]').evaluateAll((els) => els.map((e) => e.id));
  const rows = side.locator('.prov-row');
  // One row per box that has no input of its own.
  const rest = labels.filter(([key]) => !needed.includes(`in-${key.replace(/[^a-zA-Z0-9_-]/g, '_')}`));
  expect(rest.length).toBeGreaterThan(0);
  expect(await rows.count()).toBeGreaterThanOrEqual(rest.length);
  for (const row of await rows.all()) expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(24);
  // Each row opens its own field's input and puts the keyboard there; together they reach the rest.
  const editor = page.locator('#field-editor');
  const reached: string[] = [];
  for (const row of await rows.all()) {
    await row.click();
    const key = (await row.getAttribute('data-key'))!;
    reached.push(key);
    await expect(editor).toHaveAttribute('data-key', key);
    await expect(editor.locator('input, select').first()).toBeFocused();
  }
  expect(rest.map(([key]) => key).filter((key) => !reached.includes(key))).toEqual([]);
});

test("the PDF's printed text is read in order with its fields (1.1.1)", async ({ page }) => {
  await openAs(page, ADVISOR);
  await openReview(page);
  const sheet = page.getByRole('group', { name: /^Page 1 of/ });
  await expect(sheet.locator('.pdf-text').first()).toBeAttached();
  const order = await sheet.locator('.pdf-text, .hl').evaluateAll((els) => els.map((e) => (e.matches('.hl') ? 'field' : e.textContent!)));
  const text = order.filter((x) => x !== 'field');
  expect(text.length).toBeGreaterThan(10);
  expect(text.join(' ')).toContain('Beneficiary designation');
  expect(order.indexOf('field')).toBeGreaterThan(0);
  expect(order.slice(order.indexOf('field')).some((x) => x !== 'field')).toBe(true);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`${scheme}: control edges are 3:1 and placeholders 4.5:1 (1.4.11, 1.4.3)`, async ({ page }) => {
    await openAs(page, ADVISOR, scheme);
    for (const path of ['/today', '/', '/settings', '/client', 'admin']) {
      if (path === 'admin') {
        await openAs(page, ADMIN, scheme);
        await go(page, '/admin/settings');
      } else await go(page, path);
      const bad = await page.evaluate(() => {
        const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!;
        const paint = (layers: string[]) => {
          for (const c of ['#fff', ...layers]) (ctx.fillStyle = c), ctx.fillRect(0, 0, 1, 1);
          return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
        };
        const lum = (rgb: number[]) => rgb.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
        const ratio = (a: number[], b: number[]) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
        const grounds = (el: Element | null): string[] => (el ? [...grounds(el.parentElement), getComputedStyle(el).backgroundColor] : []);
        const out: string[] = [];
        for (const el of document.querySelectorAll<HTMLInputElement>('.input, .select, .textarea, .start-input, .toolbar-search, .switch input:not(:checked) + span')) {
          if (!el.getBoundingClientRect().width || el.matches(':focus, :disabled')) continue;
          const s = getComputedStyle(el);
          const outside = paint(grounds(el.parentElement));
          const edge = parseFloat(s.borderTopWidth) ? s.borderTopColor : /^rgba?\([^)]*\)/.exec(s.boxShadow)?.[0] ?? s.backgroundColor;
          const r = ratio(paint([...grounds(el), edge]), outside);
          if (r < 3) out.push(`${el.className || el.tagName} edge ${r.toFixed(2)}`);
          if (el.placeholder) {
            const p = getComputedStyle(el, '::placeholder');
            const c = /rgba?\(([^)]*)\)/.exec(p.color)![1].split(',').map(Number);
            const t = ratio(paint([...grounds(el), `rgba(${c[0]},${c[1]},${c[2]},${(c[3] ?? 1) * Number(p.opacity)})`]), paint(grounds(el)));
            if (t < 4.5) out.push(`${el.className} placeholder ${t.toFixed(2)}`);
          }
        }
        return [...new Set(out)];
      });
      expect(bad, path).toEqual([]);
    }
  });
}

test('Escape clears a toast without moving focus', async ({ page }) => {
  await openAs(page, ADVISOR);
  await go(page, '/requests'); // the demo reports an expired envelope here
  await expect(page.locator('.toast')).toBeVisible();
  const chip = page.getByRole('button', { name: 'Finished' });
  await chip.focus();
  await page.keyboard.press('Escape');
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 1000 });
  await expect(chip).toBeFocused();
});

test('signature tabs can be placed from the keyboard (2.1.1)', async ({ page }) => {
  await openAs(page, ADMIN);
  await go(page, '/admin/templates');
  await page.locator('a.row-link').first().click();
  await page.getByRole('button', { name: /^Sign/ }).first().click();
  const tabs = page.getByRole('button', { name: 'Remove tab' });
  const before = await tabs.count();
  await page.getByRole('button', { name: 'Place on page' }).press('Enter');
  const form = page.getByRole('form', { name: 'Place by position' });
  await form.getByLabel('From left').fill('200');
  await form.getByLabel('From top').fill('300');
  await expectNoViolations(page);
  await form.getByLabel('From top').press('Enter');
  await expect(tabs).toHaveCount(before + 1);
  await expect(page.getByText('p1 · 200,300')).toBeVisible();
  await expect(page.locator('.list-row.selected .plain-select')).toBeFocused();
});
