import { randomUUID } from 'node:crypto';
import Stripe from 'stripe';

// Real Stripe, test mode only. This starter refuses live keys.
export function stripeGateway(secretKey) {
  if (!/^(sk|rk)_test_/.test(secretKey ?? '')) {
    throw new Error('STRIPE_SECRET_KEY must be a test key (sk_test_ or rk_test_)');
  }
  const stripe = new Stripe(secretKey);
  return {
    mode: 'stripe',
    createIntent: ({ amount, orderId }) =>
      stripe.paymentIntents.create(
        { amount, currency: 'usd', metadata: { orderId }, automatic_payment_methods: { enabled: true } },
        { idempotencyKey: `order_${orderId}` },
      ),
    retrieve: (id) => stripe.paymentIntents.retrieve(id),
  };
}

// In-memory stand-in with the same shape. Counts every confirmation as a charge,
// which is what lets a test prove the shopper was charged once.
export function mockGateway() {
  const intents = new Map();
  return {
    mode: 'mock',
    async createIntent({ amount, orderId }) {
      const id = `pi_mock_${randomUUID().replaceAll('-', '')}`;
      const pi = {
        id, amount, currency: 'usd', status: 'requires_payment_method',
        metadata: { orderId }, client_secret: `${id}_secret_mock`, charges: 0,
      };
      intents.set(id, pi);
      return pi;
    },
    async retrieve(id) { return intents.get(id); },
    confirm(id) {
      const pi = intents.get(id);
      pi.charges += 1;
      pi.status = 'succeeded';
      return pi;
    },
  };
}
