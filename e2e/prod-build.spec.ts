// Production build e2e (T-080; spec AC-14, constitution III; contracts/rehab-test-api.md "Activation" (production build);
// ADR 0008; plan v3 "Privacy CSP" and row AC-14). Runs against `vite preview` of `dist/` (PREVIEW_URL), so `npm run build` must
// run first. Strings are the real dictionary values of src/i18n/uk.ts.
import { expect, PREVIEW_URL, test } from './fixtures';

const MARKER = 'ТЕСТОВИЙ РЕЖИМ';
const CHECK_ENTRY = 'Перевірочне завдання (тестовий режим)';
const APP_TITLE = 'Космічна майстерня';

test.describe('production build (vite preview)', () => {
  test('AC-14: ?input=sim on the production build gives normal use: no marker, no check entry, no window.__rehabTest', async ({
    page,
  }) => {
    await page.goto(PREVIEW_URL + '/?input=sim');
    await expect(
      page.getByRole('heading', { level: 1, name: APP_TITLE }),
      'AC-14: the production station renders',
    ).toBeVisible();
    // T-901 (AC-1): the production tab title is the dictionary value app.title, set at boot.
    await expect(page, 'AC-1: the production document title comes from the dictionary').toHaveTitle(
      APP_TITLE,
    );
    await expect(page.getByText(MARKER), 'AC-14: no test-mode marker in production').toHaveCount(0);
    await expect(
      page.getByRole('button', { name: CHECK_ENTRY, exact: true }),
      'AC-14: no check entry in production',
    ).toHaveCount(0);
    expect(
      await page.evaluate(() => typeof window.__rehabTest),
      'AC-14: window.__rehabTest is undefined in production',
    ).toBe('undefined');
  });

  test("AC-14: the production page carries a Content-Security-Policy meta with default-src 'self'", async ({
    page,
  }) => {
    await page.goto(PREVIEW_URL + '/');
    await expect(page.getByRole('heading', { level: 1, name: APP_TITLE })).toBeVisible();
    const csp = page.locator('meta[http-equiv="Content-Security-Policy"]');
    await expect(csp, 'AC-14 (constitution III): one CSP meta in the production page').toHaveCount(1);
    await expect(csp, "AC-14 (constitution III): the CSP restricts every source to 'self'").toHaveAttribute(
      'content',
      /(^|;)\s*default-src 'self'\s*(;|$)/,
    );
  });
});
