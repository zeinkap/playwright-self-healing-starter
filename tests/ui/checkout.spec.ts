import { test, expect } from '../support/fixtures';

test.use({ cart: { items: { mug: 1 } } });

test('CHK-1 guest buys from cart to confirmation', async ({ cartPage, checkoutPage, orderPage }) => {
  await cartPage.goto();
  await cartPage.checkoutLink.click();
  await checkoutPage.fillDetails();
  await expect(checkoutPage.tax).toHaveText('$1.00');
  await expect(checkoutPage.total).toHaveText('$19.49');
  await checkoutPage.placeOrder.click();
  await expect(orderPage.confirmed).toBeVisible();
  await expect(orderPage.receipt).toHaveText('Receipt sent to shopper@example.com');
  await expect(orderPage.total).toHaveText('$19.49');
  await cartPage.goto();
  await expect(cartPage.emptyMessage).toBeVisible();
});

test('CHK-2 bad details are rejected before payment', async ({ checkoutPage }) => {
  await checkoutPage.goto();
  await checkoutPage.fillDetails({ zip: '123' });
  await expect(checkoutPage.error).toHaveText('Enter a 5-digit ZIP code');
  await expect(checkoutPage.placeOrder).toBeHidden();
});

test('PAY-1 double-clicking Place order charges once', async ({ page, checkoutPage, orderPage }) => {
  await checkoutPage.goto();
  const created = page.waitForResponse('**/api/checkout');
  await checkoutPage.fillDetails();
  const { intentId } = await (await created).json();
  await checkoutPage.placeOrder.dblclick();
  await expect(orderPage.confirmed).toBeVisible();
  const payment = await (await page.request.get(`/test/payments/${intentId}`)).json();
  expect(payment.charges).toBe(1);
  expect(payment.amount).toBe(1949);
});

test.describe('declined card', () => {
  test.use({ payment: 'declined' });
  test('PAY-2 shows the reason, then a retry succeeds', async ({ checkoutPage, orderPage }) => {
    await checkoutPage.goto();
    await checkoutPage.fillDetails();
    await checkoutPage.placeOrder.click();
    await expect(checkoutPage.error).toHaveText('Your card has been declined.');
    await checkoutPage.placeOrder.click();
    await expect(orderPage.confirmed).toBeVisible();
  });
});

test.describe('insufficient funds', () => {
  test.use({ payment: 'insufficient_funds' });
  test('PAY-3 shows the reason and keeps the cart', async ({ cartPage, checkoutPage }) => {
    await checkoutPage.goto();
    await checkoutPage.fillDetails();
    await checkoutPage.placeOrder.click();
    await expect(checkoutPage.error).toHaveText('Your card has insufficient funds.');
    await cartPage.goto();
    await expect(cartPage.line('Stoneware mug')).toBeVisible();
  });
});

test.describe('3D Secure', () => {
  test.use({ payment: '3ds' });
  test('PAY-4 completing the challenge confirms the order', async ({ checkoutPage, orderPage }) => {
    await checkoutPage.goto();
    await checkoutPage.fillDetails();
    await checkoutPage.placeOrder.click();
    await checkoutPage.complete3ds.click();
    await expect(orderPage.confirmed).toBeVisible();
  });
  test('PAY-5 failing the challenge does not confirm', async ({ checkoutPage }) => {
    await checkoutPage.goto();
    await checkoutPage.fillDetails();
    await checkoutPage.placeOrder.click();
    await checkoutPage.fail3ds.click();
    await expect(checkoutPage.error).toHaveText('We are unable to authenticate your payment method.');
    await expect(checkoutPage.placeOrder).toBeEnabled();
  });
});

test.describe('payment service unreachable', () => {
  test.use({ payment: 'network_error' });
  test('PAY-6 tells the shopper and allows a retry', async ({ checkoutPage }) => {
    await checkoutPage.goto();
    await checkoutPage.fillDetails();
    await checkoutPage.placeOrder.click();
    await expect(checkoutPage.error).toHaveText('We could not reach the payment service. Try again.');
    await expect(checkoutPage.placeOrder).toBeEnabled();
  });
});
