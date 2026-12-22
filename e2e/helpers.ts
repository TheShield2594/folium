import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/** WCAG 2.0, 2.1 and 2.2, levels A and AA: the bar in docs/ACCESSIBILITY.md. */
export const WCAG_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

export const ADVISOR = 'usr-advisor-1';
export const ADMIN = 'usr-admin-1';

/** Open the demo as someone (it remembers who in localStorage), with fresh sample data. */
export async function openAs(page: Page, userId: string, scheme: 'light' | 'dark' = 'light') {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
  await page.goto('./');
  await expect(page.locator('main .toolbar').first()).toBeVisible(); // the sidebar is hidden in a narrow window
  await page.evaluate((id) => {
    const state = JSON.parse(localStorage.getItem('folium.demo.v1') ?? '{}');
    localStorage.setItem('folium.demo.v1', JSON.stringify({ ...state, currentUserId: id }));
  }, userId);
  await page.reload();
  await expect(page.locator('main .toolbar').first()).toBeVisible(); // the sidebar is hidden in a narrow window
}

/** Move to a screen by its hash route, without reloading, and wait for its toolbar. */
export async function go(page: Page, path: string) {
  await page.evaluate((p) => (location.hash = `#${p}`), path);
  // The old screen's toolbar is still up while the new one renders: wait for the route itself.
  const main = page.locator(`main[data-route="${path}"]`);
  await expect(main).toBeVisible();
  await expect(main.locator('.toolbar').first()).toBeVisible();
}

/** Run axe against the page (or part of it) and fail with a readable list of what's wrong. */
export async function expectNoViolations(page: Page, include?: string) {
  // Let fades and slides finish, so axe measures colors at rest (spinners loop forever; skip them).
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
  let builder = new AxeBuilder({ page }).withTags(WCAG_AA);
  if (include) builder = builder.include(include);
  const { violations, incomplete } = await builder.analyze();
  // axe leaves these to a person ("needs review"). Here they've always meant a name that isn't read out.
  violations.push(...incomplete.filter((i) => ['aria-prohibited-attr', 'aria-valid-attr-value', 'duplicate-id-aria'].includes(i.id)));
  // The boxes on a PDF are the size the form prints them. Each also has a full-size control
  // (2.5.8's "equivalent" exception), which wcag22.spec.ts checks.
  const counts = (id: string, target: string) => !(id === 'target-size' && target.includes('.hl'));
  const report = violations.flatMap((v) => v.nodes.filter((n) => counts(v.id, `${n.target.join(' ')} ${n.html.match(/class="([^"]*)"/)?.[1].split(' ').map((c) => `.${c}`).join('')}`)).map((n) => `${v.impact} ${v.id}: ${v.help}\n    ${n.target.join(' ')}\n    ${n.failureSummary?.replace(/\n/g, '\n    ')}`));
  expect(report, report.join('\n')).toEqual([]);
}

/** Put two forms in the packet and open Review with the PDF drawn. */
export async function openReview(page: Page) {
  await go(page, '/');
  const add = page.getByRole('button', { name: /^Add .* to packet$/ });
  await add.first().click();
  await add.first().click();
  await go(page, '/review');
  await expect(page.locator('.pdf-overlay .hl').first()).toBeVisible();
}
