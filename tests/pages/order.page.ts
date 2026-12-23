import type { Page } from '@playwright/test';

export class OrderPage {
  constructor(private readonly page: Page) {}

  get confirmed() { return this.page.getByRole('heading', { name: 'Order confirmed' }); }
  get receipt() { return this.page.getByText('Receipt sent to'); }
  get total() { return this.page.getByTestId('total'); }
}
