import { $, api, summary } from './common.js';
let stripe, elements, orderId, busy = false;
const fail = (m) => { $('#error').textContent = m; };

$('#details').addEventListener('submit', async (e) => {
  e.preventDefault();
  fail('');
  const button = e.submitter;
  button.disabled = true;
  try {
    const f = new FormData(e.target);
    const order = await api('/api/checkout', 'POST', Object.fromEntries(f));
    orderId = order.orderId;
    summary(order.totals, true);
    stripe = window.Stripe(order.publishableKey);
    elements = stripe.elements({ clientSecret: order.clientSecret });
    elements.create('payment').mount('#payment-element');
    $('#details').hidden = true;
    $('#pay').hidden = false;
  } catch (err) { fail(err.message); } finally { button.disabled = false; }
});

$('#place').addEventListener('click', async () => {
  const bug = window.FLAGS.bug;
  if (busy && bug !== 'double-charge') return;
  busy = true;
  if (bug !== 'double-charge') $('#place').disabled = true;
  fail('');
  const return_url = `${location.origin}/order.html?id=${orderId}`;
  let error;
  try {
    ({ error } = await stripe.confirmPayment({ elements, confirmParams: { return_url }, redirect: 'if_required' }));
  } catch { error = { message: 'We could not reach the payment service. Try again.' }; }
  if (!error) return location.assign(return_url);
  if (bug !== 'decline') fail(error.message);
  busy = false;
  $('#place').disabled = false;
});
