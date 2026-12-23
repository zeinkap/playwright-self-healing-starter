# Test conventions

- Specs live in `tests/ui` and `tests/api`. Start from `tests/seed.spec.ts` and import `test` from `tests/support/fixtures`.
- Every locator goes in a page object in `tests/pages`, as a getter or method. Specs contain no raw locators. `npm run check:tests` enforces this, because the healer can only edit page objects.
- Set up carts with `test.use({ cart })` and card results with `test.use({ payment })`. Do not click through setup.
- Expected prices are worked out by hand from the rules in `specs/checkout.md`. Never copy them from the running app.
- Give each test the ID from the plan (CART-1, PAY-2).
- No `skip`, `fixme`, `only`, `force: true` or `waitForTimeout`.
- Never automate Stripe's own UI or call live mode. UI tests use the stub, `tests/stripe` uses the test-mode API.
- To repair a broken test use the `locator-healer` agent, not Playwright's stock healer.
