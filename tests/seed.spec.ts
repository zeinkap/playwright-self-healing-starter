import { test, expect } from './support/fixtures';

// The planner and generator start from this test and copy its style.
test.use({ cart: { items: { mug: 1 } } });

test('seed', async ({ cartPage }) => {
  await cartPage.goto();
  await expect(cartPage.line('Stoneware mug')).toBeVisible();
});
