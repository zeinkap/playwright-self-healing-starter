export const $ = (s) => document.querySelector(s);
export const money = (c) => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
export async function api(path, method = 'GET', body) {
  const res = await fetch(path, {
    method, headers: body ? { 'content-type': 'application/json' } : {}, body: body && JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}
export function summary(t, withTax) {
  const rows = [['Subtotal', 'subtotal', t.subtotal]];
  if (t.discount) rows.push([`Discount (${t.coupon})`, 'discount', -t.discount]);
  rows.push(['Shipping', 'shipping', t.shipping]);
  if (withTax) rows.push(['Tax', 'tax', t.tax]);
  rows.push([withTax ? 'Total' : 'Total before tax', 'total', t.total]);
  $('#summary').innerHTML = rows
    .map(([label, id, v]) => `<dt>${label}</dt><dd data-testid="${id}">${id === 'shipping' && v === 0 ? 'Free' : money(v)}</dd>`)
    .join('');
}
