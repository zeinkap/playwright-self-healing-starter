import { test as base, expect, type APIRequestContext } from '@playwright/test';
import { CartPage } from '../pages/cart.page';
import { CheckoutPage } from '../pages/checkout.page';
import { OrderPage } from '../pages/order.page';
import { stubStripe, type PaymentOutcome } from './stripe-stub';

export type Cart = { items?: Record<string, number>; coupon?: string };

export async function seedCart(request: APIRequestContext, cart: Cart) {
  const res = await request.post('/test/seed', { data: cart });
  // The [seed] prefix tells the classifier this is a data problem, not a UI one.
  if (!res.ok()) throw new Error(`[seed] cart setup failed: ${res.status()}`);
}

type Fixtures = {
  /** Set with test.use({ cart: { items: { mug: 1 } } }) */
  cart: Cart;
  /** Set with test.use({ payment: 'declined' }) */
  payment: PaymentOutcome;
  cartPage: CartPage;
  checkoutPage: CheckoutPage;
  orderPage: OrderPage;
};

export const test = base.extend<Fixtures>({
  cart: [{}, { option: true }],
  payment: ['success', { option: true }],
  // Cookies are shared between context.request and page, so the seeded cart is this browser's cart.
  page: async ({ page, cart, payment }, use) => {
    await stubStripe(page, payment);
    await seedCart(page.context().request, cart);
    await use(page);
  },
  cartPage: async ({ page }, use) => use(new CartPage(page)),
  checkoutPage: async ({ page }, use) => use(new CheckoutPage(page)),
  orderPage: async ({ page }, use) => use(new OrderPage(page)),
});

export { expect };
