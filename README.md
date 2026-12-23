# Self-healing Playwright starter: cart and checkout with Stripe

A small demo shop, a Playwright suite, and a GitHub Actions pipeline that repairs broken locators with AI. The AI can never change what a test asserts.

## Try it

```bash
npm ci
npx playwright install chromium
npm test                 # UI and API tests, no keys needed
npm run check:bugs       # plants 6 bugs, confirms the suite catches each one
npm run demo:drift       # renames a button, so one test fails
npm run triage           # sorts that failure as "locator"
```

To run the healer on that drift (needs [Claude Code](https://code.claude.com/docs) and an API key):

```bash
UI_DRIFT=1 PORT=4290 ANTHROPIC_API_KEY=... npm run heal
git diff tests/pages
```

## What happens when CI fails

1. **test** retries twice, then sorts each failure: locator, product, data, environment or unknown.
2. **heal** runs only for locator failures. It may edit only `tests/pages/`, and stops at $3 by default (`HEAL_BUDGET_USD`).
3. **verify** compares the patch with the original, then runs the healed tests 5 times and the full suite once.
4. **open-pr** opens a pull request against the branch that failed.

| Guard verdict | Meaning |
| --- | --- |
| auto | Only ordinary locators changed |
| review | Touched a price, payment or confirmation locator, or used CSS, regex or `first()` |
| reject | Touched a spec, fixture or script, or added skip, force, try/catch or conditionals |

The original run stays red until the heal is merged. Pull requests from forks are never healed, because they must not reach the API key.

A verdict of auto means the change is small and the tests pass. It does not prove the new element is the right one. Sample these pull requests even after you turn on auto-merge.

## GitHub setup

| Where | Name | Needed for |
| --- | --- | --- |
| Secret | `ANTHROPIC_API_KEY` | Healing |
| Secret | `STRIPE_TEST_SECRET_KEY` | Nightly Stripe checks. Must start `sk_test_` or `rk_test_` |
| Secret | `HEAL_PR_TOKEN` | Optional. Fine-grained token with contents and pull request write. Without it, heal pull requests do not trigger CI, a GitHub limit on the default token |
| Variable | `AUTO_MERGE_LOCATOR_HEALS` | Optional. `true` merges "auto" heals. Also needs `HEAL_PR_TOKEN` |

Also:
- Settings > Actions > General: allow GitHub Actions to create pull requests.
- Edit `.github/CODEOWNERS`, then require code owner review on `main`.
- Leave auto-merge off until you have reviewed enough heals to trust them.

## How Stripe is tested

Stripe blocks automated tests of its payment UI and recommends mocking it ([docs](https://docs.stripe.com/automated-testing)). So:

- **UI tests** replace Stripe.js with a stub: success, declined, insufficient funds, 3D Secure, network error.
- **Webhook tests** use real Stripe signatures, generated offline.
- **`tests/stripe`** calls the real API in test mode, nightly. The nightly job fails until its secret is set.

The Payment Element itself is not covered. Check it by hand before a release.

## Add tests with AI

Open the repo in Claude Code. `CLAUDE.md` holds the conventions.

1. "Use the playwright-test-planner agent to plan guest checkout on mobile. Seed: tests/seed.spec.ts. Save to specs/."
2. Review the plan. Work out expected prices yourself.
3. "Use the playwright-test-generator agent to generate the tests in that plan."
4. `npm run check:tests`, then `npm test -- --repeat-each=10`.

After upgrading Playwright, run `npm run agents:update`. It refreshes the planner and generator and removes the stock healer, whose instructions include fixing assertions and expected values.

## Point it at your own app

1. Replace `webServer` and `baseURL` in `playwright.config.ts`.
2. Give your app a test-only way to seed a cart, and call it from `tests/support/fixtures.ts`.
3. Rewrite the page objects in `tests/pages`, keeping locators there.
4. Update the `PROTECTED` list in `scripts/guard-heal.mjs` with your price and payment locators.
5. Match the stub in `tests/support/stripe-stub.ts` to the Stripe.js calls you use.
6. Replace the planted bugs in `scripts/bug-check.mjs` with ones that matter to you.

The demo shop keeps data in memory and uses made-up tax rates. It is a test target, not a store to deploy.
