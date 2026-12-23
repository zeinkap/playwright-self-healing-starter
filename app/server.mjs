import { randomUUID } from 'node:crypto';
import express from 'express';
import Stripe from 'stripe';
import { MAX_QTY, PRODUCTS, TAX_RATES, findCoupon, price, stockError } from './pricing.mjs';
import { mockGateway, stripeGateway } from './payments.mjs';

const TEST_MODE = process.env.NODE_ENV === 'test';
const gateway = process.env.PAYMENTS === 'stripe' ? stripeGateway(process.env.STRIPE_SECRET_KEY) : mockGateway();
const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET ?? (gateway.mode === 'mock' ? 'whsec_local_mock' : '');

const carts = new Map();
const orders = new Map();
const app = express();

function markPaid(order, intent) {
  if (intent.status !== 'succeeded' || intent.amount !== order.totals.total || intent.currency !== 'usd') return;
  if (order.status === 'paid') return;
  order.status = 'paid';
  if (carts.get(order.sid) === order.cart) carts.set(order.sid, { items: {} });
}

// Needs the raw body for signature checking, so it goes before express.json().
app.post('/api/stripe/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  let event;
  try {
    event = Stripe.webhooks.constructEvent(req.body, req.get('stripe-signature') ?? '', webhookSecret);
  } catch {
    return res.status(400).json({ error: 'Bad signature' });
  }
  if (event.type === 'payment_intent.succeeded') {
    const order = [...orders.values()].find((o) => o.intentId === event.data.object.id);
    if (order) markPaid(order, event.data.object);
  }
  res.json({ received: true });
});

app.use(express.json());
app.use((req, res, next) => {
  let sid = /(?:^|;\s*)sid=([\w-]+)/.exec(req.headers.cookie ?? '')?.[1];
  if (!sid) {
    sid = randomUUID();
    res.cookie('sid', sid, { httpOnly: true, sameSite: 'lax' });
  }
  if (!carts.has(sid)) carts.set(sid, { items: {} });
  req.sid = sid;
  req.cart = carts.get(sid);
  next();
});

app.get('/health', (_req, res) => res.json({ ok: true }));
app.get('/flags.js', (_req, res) => res.type('js').send(
  `window.FLAGS=${JSON.stringify({ bug: process.env.BUG ?? '', drift: process.env.UI_DRIFT === '1' })};`));
app.get('/api/products', (_req, res) => res.json(PRODUCTS));
app.get('/api/cart', (req, res) => res.json(price(req.cart)));

app.put('/api/cart/items/:id', (req, res) => {
  const product = PRODUCTS.find((p) => p.id === req.params.id);
  const { qty } = req.body ?? {};
  if (!product) return res.status(404).json({ error: 'No such product' });
  if (!Number.isInteger(qty) || qty < 0) return res.status(400).json({ error: 'Quantity must be a whole number' });
  if (qty > MAX_QTY) return res.status(409).json({ error: `Limit ${MAX_QTY} per customer` });
  if (qty === 0) delete req.cart.items[product.id];
  else {
    const error = stockError(product, qty);
    if (error) return res.status(409).json({ error });
    req.cart.items[product.id] = qty;
  }
  res.json(price(req.cart));
});

app.post('/api/cart/coupon', (req, res) => {
  const code = String(req.body?.code ?? '').trim().toUpperCase();
  const { error } = findCoupon(code);
  if (error) return res.status(422).json({ error });
  req.cart.coupon = code;
  res.json(price(req.cart));
});

app.post('/api/checkout', async (req, res) => {
  const { email, state, zip } = req.body ?? {};
  if (Object.keys(req.cart.items).length === 0) return res.status(409).json({ error: 'Your cart is empty' });
  if (!/^\S+@\S+\.\S+$/.test(email ?? '')) return res.status(422).json({ error: 'Enter a valid email' });
  if (!Object.hasOwn(TAX_RATES, state ?? '')) return res.status(422).json({ error: 'Choose a state' });
  if (!/^\d{5}$/.test(zip ?? '')) return res.status(422).json({ error: 'Enter a 5-digit ZIP code' });
  const id = randomUUID();
  const totals = price(req.cart, state);
  const intent = await gateway.createIntent({ amount: totals.total, orderId: id });
  orders.set(id, { id, sid: req.sid, cart: req.cart, email, totals, intentId: intent.id, status: 'pending' });
  res.status(201).json({
    orderId: id, totals, intentId: intent.id, clientSecret: intent.client_secret,
    publishableKey: process.env.STRIPE_PUBLISHABLE_KEY ?? 'pk_test_mock',
  });
});

app.get('/api/orders/:id', async (req, res) => {
  const order = orders.get(req.params.id);
  if (!order || order.sid !== req.sid) return res.status(404).json({ error: 'No such order' });
  if (order.status !== 'paid') markPaid(order, await gateway.retrieve(order.intentId));
  res.json({ id: order.id, email: order.email, status: order.status, totals: order.totals });
});

// Test-only controls. Never registered outside NODE_ENV=test.
if (TEST_MODE) {
  app.post('/test/seed', (req, res) => {
    const { items = {}, coupon } = req.body ?? {};
    carts.set(req.sid, { items: { ...items }, ...(coupon && { coupon }) });
    res.json({ ok: true });
  });
  if (gateway.mode === 'mock') {
    app.post('/test/payments/:id/confirm', (req, res) => res.json(gateway.confirm(req.params.id)));
    app.get('/test/payments/:id', async (req, res) => res.json(await gateway.retrieve(req.params.id)));
  }
}

app.use(express.static(new URL('./public', import.meta.url).pathname));
const port = Number(process.env.PORT ?? 4173);
app.listen(port, () => console.log(`Shop on http://localhost:${port} (payments: ${gateway.mode})`));
