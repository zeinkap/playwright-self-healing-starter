import { $, api, summary } from './common.js';
const id = new URLSearchParams(location.search).get('id');
for (let i = 0; i < 20; i++) {
  try {
    const order = await api(`/api/orders/${id}`);
    if (order.status === 'paid') {
      $('#title').textContent = 'Order confirmed';
      $('#detail').textContent = `Receipt sent to ${order.email}`;
      summary(order.totals, true);
      break;
    }
  } catch (e) { $('#title').textContent = e.message; break; }
  await new Promise((r) => setTimeout(r, 500));
}
