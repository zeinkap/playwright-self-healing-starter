import { test, expect } from '@playwright/test';
import Stripe from 'stripe';

// Runs against Stripe's real API in test mode. Kept small and nightly because the API is rate limited.
const key = process.env.STRIPE_SECRET_KEY ?? '';
if (!/^(sk|rk)_test_/.test(key)) throw new Error('STRIPE_SECRET_KEY must be a test key');
const stripe = new Stripe(key);

const pay = (payment_method: string) =>
  stripe.paymentIntents.create({
    amount: 1949, currency: 'usd', payment_method, confirm: true,
    automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
  });

test('STRIPE-1 successful card', async () => {
  const pi = await pay('pm_card_visa');
  expect(pi.status).toBe('succeeded');
  expect(pi.amount_received).toBe(1949);
});

test('STRIPE-2 3D Secure asks for action', async () => {
  expect((await pay('pm_card_threeDSecure2Required')).status).toBe('requires_action');
});

for (const [method, decline_code] of [
  ['pm_card_visa_chargeDeclined', 'generic_decline'],
  ['pm_card_visa_chargeDeclinedInsufficientFunds', 'insufficient_funds'],
] as const) {
  test(`STRIPE-3 ${decline_code}`, async () => {
    await expect(pay(method)).rejects.toMatchObject({ code: 'card_declined', decline_code });
  });
}
