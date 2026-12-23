import type { Page } from '@playwright/test';

export class CartPage {
  constructor(private readonly page: Page) {}

  get checkoutLink() { return this.page.getByRole('link', { name: 'Checkout' }); }
  get couponInput() { return this.page.getByLabel('Coupon code'); }
  get applyCoupon() { return this.page.getByRole('button', { name: 'Apply coupon' }); }
  get emptyMessage() { return this.page.getByText('Your cart is empty'); }
  get error() { return this.page.getByRole('alert'); }
  get discount() { return this.page.getByTestId('discount'); }
  get shipping() { return this.page.getByTestId('shipping'); }
  get total() { return this.page.getByTestId('total'); }

  line(name: string) {
    return this.page.getByRole('list', { name: 'Your cart' }).getByRole('listitem').filter({ hasText: name });
  }
  lineTotal(name: string) {
    return this.line(name).getByTestId('line-total');
  }
  quantity(name: string) {
    return this.page.getByLabel(`Quantity of ${name}`);
  }
  addButton(name: string) {
    return this.page.getByRole('button', { name: `Add ${name}` });
  }
  soldOutButton(name: string) {
    return this.page.getByRole('button', { name: `Sold out: ${name}` });
  }
  removeButton(name: string) {
    return this.page.getByRole('button', { name: `Remove ${name}` });
  }

  async goto() {
    await this.page.goto('/');
  }
  async setQuantity(name: string, qty: number) {
    await this.quantity(name).fill(String(qty));
    await this.quantity(name).press('Tab');
  }
  async useCoupon(code: string) {
    await this.couponInput.fill(code);
    await this.applyCoupon.click();
  }
}
