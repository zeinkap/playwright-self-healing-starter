import { $, api, money, summary } from './common.js';
let cart;
const products = await api('/api/products');
$('#products').innerHTML = products.map((p) => `<li><span>${p.name} · ${money(p.price)}</span>
  <button data-add="${p.id}" ${p.stock ? '' : 'disabled'} aria-label="${p.stock ? 'Add' : 'Sold out:'} ${p.name}">${p.stock ? 'Add to cart' : 'Sold out'}</button></li>`).join('');

function render(next) {
  cart = next;
  $('#empty').hidden = cart.lines.length > 0;
  $('#cart-tools').hidden = cart.lines.length === 0;
  $('#cart').innerHTML = cart.lines.map((l) => `<li><span>${l.name}</span>
    <label>Qty <input type="number" min="1" value="${l.qty}" data-qty="${l.id}" aria-label="Quantity of ${l.name}"></label>
    <span data-testid="line-total">${money(l.total)}</span>
    <button data-remove="${l.id}" aria-label="Remove ${l.name}">Remove</button></li>`).join('');
  summary(cart, false);
}
async function run(work) {
  $('#error').textContent = '';
  try { render(await work()); } catch (e) { render(cart); $('#error').textContent = e.message; }
}
const setQty = (id, qty) => run(() => api(`/api/cart/items/${id}`, 'PUT', { qty }));

render(await api('/api/cart'));
$('#products').addEventListener('click', (e) => {
  const id = e.target.dataset.add;
  if (id) setQty(id, (cart.lines.find((l) => l.id === id)?.qty ?? 0) + 1);
});
$('#cart').addEventListener('click', (e) => { if (e.target.dataset.remove) setQty(e.target.dataset.remove, 0); });
$('#cart').addEventListener('change', (e) => { if (e.target.dataset.qty) setQty(e.target.dataset.qty, Number(e.target.value)); });
$('#coupon').addEventListener('submit', (e) => {
  e.preventDefault();
  run(() => api('/api/cart/coupon', 'POST', { code: e.target.code.value }));
});
if (window.FLAGS.drift) $('#go').textContent = 'Proceed to payment'; // simulated redesign
