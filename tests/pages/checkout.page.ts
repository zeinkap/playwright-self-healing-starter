import type { Page } from '@playwright/test';

export class CheckoutPage {
  constructor(private readonly page: Page) {}

  get email() { return this.page.getByLabel('Email'); }
  get state() { return this.page.getByLabel('State'); }
  get zip() { return this.page.getByLabel('ZIP code'); }
  get continueButton() { return this.page.getByRole('button', { name: 'Continue to payment' }); }
  get placeOrder() { return this.page.getByRole('button', { name: 'Place order' }); }
  get complete3ds() { return this.page.getByRole('button', { name: 'Complete authentication' }); }
  get fail3ds() { return this.page.getByRole('button', { name: 'Fail authentication' }); }
  get error() { return this.page.getByRole('alert'); }
  get tax() { return this.page.getByTestId('tax'); }
  get total() { return this.page.getByTestId('total'); }

  async goto() {
    await this.page.goto('/checkout.html');
  }
  async fillDetails({ email = 'shopper@example.com', state = 'GA', zip = '30009' } = {}) {
    await this.email.fill(email);
    await this.state.selectOption(state);
    await this.zip.fill(zip);
    await this.continueButton.click();
  }
}
