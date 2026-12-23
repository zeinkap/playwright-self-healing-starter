# Cart and checkout test plan

**Seed:** `tests/seed.spec.ts`

## Rules
- Prices are integer cents. Mug 1250, tee 2499, poster 4000 (2 in stock), hoodie 5500 (sold out). Maximum 10 per product.
- SAVE10 takes 10% off the subtotal. SUMMER has expired.
- Shipping is 599, or free when subtotal minus discount is 7500 or more.
- Tax applies to subtotal minus discount, not shipping. Demo rates: GA 8%, CA 7.25%, OR 0%.

## Cart
- CART-1 add to empty cart
- CART-2 sold-out product cannot be added
- CART-3 quantity change updates totals
- CART-4 stock limit is enforced
- CART-5 removal survives a reload
- CART-6 valid coupon
- CART-7 expired coupon

## Checkout and payment
- CHK-1 guest purchase, cart to confirmation
- CHK-2 invalid details stop before payment
- PAY-1 double click charges once
- PAY-2 declined, then retry succeeds
- PAY-3 insufficient funds keeps the cart
- PAY-4 3D Secure completed
- PAY-5 3D Secure failed
- PAY-6 payment service unreachable

## API
- PRICE totals at each rounding and threshold boundary
- QTY quantity limits
- HOOK-1 webhook marks paid, replay safe
- HOOK-2 forged signature refused
- HOOK-3 wrong amount ignored

## Not covered yet
- Accounts and saved cards, refunds, two shoppers racing for the last item, mobile viewports
