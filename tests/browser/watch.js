// Shared by the browser tests: every page is watched for errors and for requests to other websites.
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test as base } from '@playwright/test';

export { expect };

/** The one message that is always fine: index.html asks Android to make room for the keyboard, in a word that Safari does not know yet. */
const HARMLESS = 'Viewport argument key "interactive-widget" not recognized and ignored.';

export const test = base.extend({
  /** Problems that a test causes on purpose, such as a recording that cannot be loaded. */
  onPurpose: [undefined, { option: true }],
  page: async ({ page, baseURL, onPurpose }, use) => {
    const problems = [];
    const home = new URL(baseURL).origin;
    page.on('console', (message) => { if (['error', 'warning'].includes(message.type()) && message.text() !== HARMLESS) problems.push(message.text()); });
    page.on('pageerror', (error) => problems.push(String(error)));
    page.on('request', (request) => {
      const { origin, protocol } = new URL(request.url());
      if (origin !== home && !['data:', 'blob:'].includes(protocol)) problems.push(`Request to another website: ${request.url()}`);
    });
    page.on('response', (response) => { if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`); });
    await use(page);
    expect(problems.filter((problem) => !onPurpose?.test(problem)), 'errors, warnings or outside requests').toEqual([]);
  },
});

const axe = (page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();

/** Accessibility: axe finds nothing wrong, and nothing is wider than the screen. */
export async function expectAccessible(page) {
  let { violations } = await axe(page);
  if (violations.length > 0 && violations.every(({ id }) => id === 'target-size')) {
    // On a long page, a button may just now be half covered by the fixed buttons at the bottom. So look at the end of the page, too.
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    ({ violations } = await axe(page));
  }
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => `${node.target} ${node.failureSummary}`).join(' | ')}`)).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, 'pixels wider than the screen').toBe(0);
}
