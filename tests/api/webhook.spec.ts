import { test, expect, type APIRequestContext } from '@playwright/test';
import Stripe from 'stripe';
import { seedCart } from '../support/fixtures';

async function newOrder(request: APIRequestContext) {
  await seedCart(request, { items: { mug: 1 } });
  const res = await request.post('/api/checkout', { data: { email: 'a@example.com', state: 'GA', zip: '30009' } });
  return res.json();
}

function send(request: APIRequestContext, intentId: string, amount: number, secret = 'whsec_local_mock') {
  const payload = JSON.stringify({
    id: 'evt_test', object: 'event', type: 'payment_intent.succeeded',
    data: { object: { id: intentId, object: 'payment_intent', amount, currency: 'usd', status: 'succeeded' } },
  });
  return request.post('/api/stripe/webhook', {
    headers: {
      'content-type': 'application/json',
      'stripe-signature': Stripe.webhooks.generateTestHeaderString({ payload, secret }),
    },
    data: Buffer.from(payload),
  });
}

const status = async (request: APIRequestContext, id: string) => (await (await request.get(`/api/orders/${id}`)).json()).status;

test('HOOK-1 signed webhook marks the order paid, and replays are safe', async ({ request }) => {
  const order = await newOrder(request);
  expect(await status(request, order.orderId)).toBe('pending');
  expect((await send(request, order.intentId, 1949)).status()).toBe(200);
  expect((await send(request, order.intentId, 1949)).status()).toBe(200);
  expect(await status(request, order.orderId)).toBe('paid');
});

test('HOOK-2 a forged signature is refused', async ({ request }) => {
  const order = await newOrder(request);
  expect((await send(request, order.intentId, 1949, 'whsec_wrong')).status()).toBe(400);
  expect(await status(request, order.orderId)).toBe('pending');
});

test('HOOK-3 a wrong amount does not mark the order paid', async ({ request }) => {
  const order = await newOrder(request);
  await send(request, order.intentId, 1);
  expect(await status(request, order.orderId)).toBe('pending');
});
