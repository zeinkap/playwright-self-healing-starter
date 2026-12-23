import assert from 'node:assert/strict';
import { test } from 'node:test';
import { judge } from './guard-heal.mjs';
import { classify } from './classify.mjs';

const src = `import type { Page } from '@playwright/test';
export class P {
  constructor(private readonly page: Page) {}
  get go() { return this.page.getByRole('link', { name: 'Checkout' }); }
  get total() { return this.page.getByTestId('total'); }
  line(name: string) { return this.page.getByRole('listitem').filter({ hasText: name }); }
  async submit() { await this.go.click(); }
}`;
const swap = (from, to) => { assert.ok(src.includes(from)); return judge(src, src.replace(from, to)).verdict; };

test('renamed button is auto', () => assert.equal(swap("name: 'Checkout'", "name: 'Pay'"), 'auto'));
test('new locator strategy is auto', () => assert.equal(swap("getByRole('link', { name: 'Checkout' })", "getByTestId('go')"), 'auto'));
test('money locator needs review', () => assert.equal(swap("getByTestId('total')", "getByTestId('subtotal')"), 'review'));
test('dropping the parameter needs review', () => assert.equal(swap('hasText: name', "hasText: 'mug'"), 'review'));
test('regex needs review', () => assert.equal(swap("name: 'Checkout'", 'name: /.*/'), 'review'));
test('css needs review', () => assert.equal(swap("getByRole('link', { name: 'Checkout' })", "locator('a')"), 'review'));
test('first() needs review', () => assert.equal(swap("getByRole('listitem')", "getByRole('listitem').first()"), 'review'));
test('removing an action needs review', () => assert.equal(swap('await this.go.click();', ''), 'review'));
test('force is rejected', () => assert.equal(swap('click()', 'click({ force: true })'), 'reject'));
test('try/catch is rejected', () => assert.equal(swap('await this.go.click();', 'try { await this.go.click(); } catch {}'), 'reject'));
test('conditionals are rejected', () => assert.equal(swap('await this.go.click();', 'if (await this.go.isVisible()) await this.go.click();'), 'reject'));
test('rewriting the page is rejected', () => assert.equal(swap('await this.go.click();', "await this.page.evaluate(() => {});"), 'reject'));

test('missing element goes to the healer', () => {
  assert.equal(classify("locator.click: Timeout 5000ms exceeded.\nCall log:\n  - waiting for getByRole('link')"), 'locator');
  assert.equal(classify("expect(locator).toBeVisible() failed\nLocator: getByText('x')\nError: element(s) not found"), 'locator');
});
test('quoted source lines do not affect triage', () =>
  assert.equal(classify("TimeoutError: locator.click: Timeout 5000ms exceeded.\nCall log:\n  - waiting for getByRole('link', { name: 'Checkout' })\n\n>  7 |   await cartPage.checkoutLink.click();\n     |     ^\n   9 |   await expect(checkoutPage.tax).toHaveText('$1.00');"), 'locator'));
test('wrong value never goes to the healer', () =>
  assert.equal(classify("expect(locator).toHaveText(expected) failed\nExpected: \"$1.00\"\nReceived: \"$1.10\""), 'product'));
test('found but disabled never goes to the healer', () =>
  assert.equal(classify("locator.click: Timeout\n  - waiting for getByRole('button')\n    - locator resolved to <button disabled>"), 'product'));
test('seed and network failures are not UI problems', () => {
  assert.equal(classify('[seed] cart setup failed: 500'), 'data');
  assert.equal(classify('page.goto: net::ERR_CONNECTION_REFUSED'), 'environment');
});
