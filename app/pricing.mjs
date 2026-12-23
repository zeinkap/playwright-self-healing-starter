// All money is integer cents. The server is the only place prices are calculated.
const BUG = process.env.BUG ?? ''; // planted bugs, see scripts/bug-check.mjs

export const PRODUCTS = [
  { id: 'mug', name: 'Stoneware mug', price: 1250, stock: 50 },
  { id: 'tee', name: 'Cotton tee', price: 2499, stock: 50 },
  { id: 'poster', name: 'Limited poster', price: 4000, stock: 2 },
  { id: 'hoodie', name: 'Zip hoodie', price: 5500, stock: 0 },
];
export const MAX_QTY = 10;
export const FREE_SHIPPING_AT = 7500;
export const SHIPPING = 599;
// Demo rates only. Not real tax rates.
export const TAX_RATES = { GA: 0.08, CA: 0.0725, OR: 0 };
const COUPONS = { SAVE10: { percent: 10 }, SUMMER: { percent: 20, expired: true } };

export function findCoupon(code) {
  const coupon = COUPONS[String(code).trim().toUpperCase()];
  if (!coupon) return { error: 'That code is not valid' };
  if (coupon.expired && BUG !== 'coupon') return { error: 'That code has expired' };
  return { coupon };
}

export function stockError(product, qty) {
  if (BUG === 'stock') return null;
  if (product.stock === 0) return `${product.name} is sold out`;
  if (qty > product.stock) return `Only ${product.stock} left in stock`;
  return null;
}

export function price(cart, state) {
  const lines = Object.entries(cart.items).map(([id, qty]) => {
    const p = PRODUCTS.find((x) => x.id === id);
    return { id, name: p.name, qty, unit: p.price, total: p.price * qty };
  });
  const subtotal = lines.reduce((sum, l) => sum + l.total, 0);
  const { coupon } = cart.coupon ? findCoupon(cart.coupon) : {};
  const discount = coupon ? Math.round((subtotal * coupon.percent) / 100) : 0;
  const goods = subtotal - discount;
  const free = BUG === 'shipping' ? goods > FREE_SHIPPING_AT : goods >= FREE_SHIPPING_AT;
  const shipping = lines.length === 0 || free ? 0 : SHIPPING;
  let tax = state ? Math.round(goods * TAX_RATES[state]) : 0;
  if (BUG === 'tax') tax = Math.round(tax * 1.1);
  return { lines, coupon: cart.coupon ?? null, subtotal, discount, shipping, tax, total: goods + shipping + tax };
}
