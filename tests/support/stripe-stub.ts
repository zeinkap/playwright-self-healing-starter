import type { Page } from '@playwright/test';

export type PaymentOutcome = 'success' | 'declined' | 'insufficient_funds' | '3ds' | 'network_error';

/**
 * Replaces js.stripe.com with a stub. Stripe blocks automation of its own payment UI,
 * so UI tests check how OUR page reacts. tests/stripe covers the real API.
 */
export async function stubStripe(page: Page, outcome: PaymentOutcome) {
  await page.route('https://js.stripe.com/**', (route) =>
    route.fulfill({ contentType: 'application/javascript', body: `(${stub.toString()})(${JSON.stringify(outcome)})` }),
  );
}

function stub(initial: string) {
  let outcome = initial;
  const cardError = (decline_code: string, message: string) => ({
    error: { type: 'card_error', code: 'card_declined', decline_code, message },
  });
  const challenge = () =>
    new Promise<boolean>((resolve) => {
      const d = document.createElement('dialog');
      d.setAttribute('aria-label', '3D Secure');
      d.innerHTML = '<button>Complete authentication</button> <button>Fail authentication</button>';
      const [ok, no] = d.querySelectorAll('button');
      const end = (v: boolean) => () => { d.remove(); resolve(v); };
      ok!.onclick = end(true);
      no!.onclick = end(false);
      document.body.append(d);
      d.showModal();
    });

  Object.assign(window, {
    Stripe: () => ({
      elements: ({ clientSecret }: { clientSecret: string }) => ({
        clientSecret,
        create: () => ({
          mount: (selector: string) => { document.querySelector(selector)!.textContent = 'Stripe Payment Element (stub)'; },
        }),
      }),
      confirmPayment: async ({ elements }: { elements: { clientSecret: string } }) => {
        const id = elements.clientSecret.split('_secret')[0];
        const now = outcome;
        if (now === 'declined') { outcome = 'success'; return cardError('generic_decline', 'Your card has been declined.'); }
        if (now === 'insufficient_funds') return cardError('insufficient_funds', 'Your card has insufficient funds.');
        if (now === 'network_error') throw new Error('network');
        if (now === '3ds' && !(await challenge())) {
          return { error: { type: 'invalid_request_error', code: 'payment_intent_authentication_failure',
            message: 'We are unable to authenticate your payment method.' } };
        }
        await fetch(`/test/payments/${id}/confirm`, { method: 'POST' });
        return { paymentIntent: { id, status: 'succeeded' } };
      },
    }),
  });
}
