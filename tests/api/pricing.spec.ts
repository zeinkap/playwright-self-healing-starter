import { test, expect } from '@playwright/test';
import { seedCart } from '../support/fixtures';

// Expected values are worked out by hand in cents. Never copy them from the app's output.
type Case = { name: string; items: Record<string, number>; coupon?: string; state: string; want: Record<string, number> };
const cases: Case[] = [
  { name: 'basic', items: { mug: 1 }, state: 'GA', want: { subtotal: 1250, discount: 0, shipping: 599, tax: 100, total: 1949 } },
  { name: 'tax rounds down', items: { tee: 1 }, state: 'CA', want: { subtotal: 2499, discount: 0, shipping: 599, tax: 181, total: 3279 } },
  { name: '3 cents under free shipping', items: { tee: 3 }, state: 'GA', want: { subtotal: 7497, discount: 0, shipping: 599, tax: 600, total: 8696 } },
  { name: 'exactly at free shipping', items: { mug: 6 }, state: 'OR', want: { subtotal: 7500, discount: 0, shipping: 0, tax: 0, total: 7500 } },
  { name: 'coupon drops below free shipping', items: { mug: 6 }, coupon: 'SAVE10', state: 'GA', want: { subtotal: 7500, discount: 750, shipping: 599, tax: 540, total: 7889 } },
  { name: 'coupon rounding', items: { tee: 1 }, coupon: 'SAVE10', state: 'GA', want: { subtotal: 2499, discount: 250, shipping: 599, tax: 180, total: 3028 } },
];

for (const c of cases) {
  test(`PRICE ${c.name}`, async ({ request }) => {
    await seedCart(request, { items: c.items, coupon: c.coupon });
    const res = await request.post('/api/checkout', { data: { email: 'a@example.com', state: c.state, zip: '30009' } });
    expect(res.status()).toBe(201);
    expect((await res.json()).totals).toMatchObject(c.want);
  });
}

for (const [qty, status] of [[10, 200], [11, 409], [-1, 400], [1.5, 400]] as const) {
  test(`QTY ${qty} returns ${status}`, async ({ request }) => {
    const res = await request.put('/api/cart/items/mug', { data: { qty } });
    expect(res.status()).toBe(status);
  });
}

test('an empty cart cannot check out', async ({ request }) => {
  const res = await request.post('/api/checkout', { data: { email: 'a@example.com', state: 'GA', zip: '30009' } });
  expect(res.status()).toBe(409);
});
