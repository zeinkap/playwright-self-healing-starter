import { test, expect } from '../support/fixtures';

test.describe('Cart', () => {
  test('CART-1 adds a product to an empty cart', async ({ cartPage }) => {
    await cartPage.goto();
    await expect(cartPage.emptyMessage).toBeVisible();
    await cartPage.addButton('Stoneware mug').click();
    await expect(cartPage.lineTotal('Stoneware mug')).toHaveText('$12.50');
    await expect(cartPage.total).toHaveText('$18.49');
  });

  test('CART-2 sold-out product cannot be added', async ({ cartPage }) => {
    await cartPage.goto();
    await expect(cartPage.soldOutButton('Zip hoodie')).toBeDisabled();
  });

  test.describe('with items', () => {
    test.use({ cart: { items: { mug: 1, poster: 1 } } });

    test('CART-3 changing quantity updates the line and total', async ({ cartPage }) => {
      await cartPage.goto();
      await cartPage.setQuantity('Stoneware mug', 2);
      await expect(cartPage.lineTotal('Stoneware mug')).toHaveText('$25.00');
      await expect(cartPage.total).toHaveText('$70.99');
    });

    test('CART-4 cannot exceed stock', async ({ cartPage }) => {
      await cartPage.goto();
      await cartPage.setQuantity('Limited poster', 3);
      await expect(cartPage.error).toHaveText('Only 2 left in stock');
      await expect(cartPage.quantity('Limited poster')).toHaveValue('1');
    });

    test('CART-5 removing an item survives a reload', async ({ cartPage }) => {
      await cartPage.goto();
      await cartPage.removeButton('Limited poster').click();
      await expect(cartPage.line('Limited poster')).toHaveCount(0);
      await cartPage.goto();
      await expect(cartPage.line('Stoneware mug')).toBeVisible();
      await expect(cartPage.line('Limited poster')).toHaveCount(0);
    });

    test('CART-6 valid coupon shows the discount', async ({ cartPage }) => {
      await cartPage.goto();
      await cartPage.useCoupon('save10');
      await expect(cartPage.discount).toHaveText('-$5.25');
      await expect(cartPage.total).toHaveText('$53.24');
    });

    test('CART-7 expired coupon is refused', async ({ cartPage }) => {
      await cartPage.goto();
      await cartPage.useCoupon('SUMMER');
      await expect(cartPage.error).toHaveText('That code has expired');
      await expect(cartPage.total).toHaveText('$58.49');
    });
  });
});
