# T2 browser protocol — Luden

Date: 08.12.2026. Executor: Codex browser automation in the in-app browser. Environment: Windows, Vite at `127.0.0.1:5174/Luden-Front-End/`, ASP.NET Core API at `127.0.0.1:5195`, in-memory fake Firebase REST at `127.0.0.1:5196`, `Payment:Mode=Demo`, four seeded products with non-empty Adventure/Puzzle categories. Test accounts `browser-final@example.test` and `browser-retry@example.test` existed only in the local fixture. No real Stripe or cloud Firebase request was made. Evidence is the observed accessibility/DOM state recorded below; no screenshots were captured.

| ID / level | Steps | Expected | Actual |
|---|---|---|---|
| AC-01/02 browser | Open Sign Up; enter matching email/password/confirmation; submit | Redirect to profile | PASS; profile showed test nickname and initially empty library. |
| AC-04.1/04.4 browser | Open store; choose Adventure; search `moon` | Only Moon Relay | PASS; Moon Relay alone was visible. |
| AC-04.3 browser | Clear search, leave genre selected | Adventure games only | PASS; Atlas Drift and Moon Relay, no Puzzle titles. |
| AC-06/07 browser | Add Atlas Drift, raise quantity to 2, open payment | 39.98 EUR in cart, bill and adapter | PASS; cart 39.98 €, demo modal subtotal/total/button 39.98 EUR. |
| AC-07.5 browser | Cancel demo intent | Cart unchanged | PASS; Atlas Drift quantity 2 and Go to payment remained. Pending bill remained in Bills by D-03. |
| AC-07.3 browser | Reopen, decline demo payment | Message, disabled Pay, cart unchanged | PASS; `Demo payment declined. Your cart is unchanged.` and Pay disabled. |
| AC-07/08 browser | Reopen and confirm demo payment | One paid bill, two licenses, product in library | PASS; Pay disabled while `Processing...`, cart cleared after success; profile showed Atlas Drift, paid bill 39.98 EUR, modal showed two license keys. API tests separately verified replay/owner isolation. |
| AC-08 / keyboard | In library press Tab after Favorites; press Enter on game card | Visible focus; modal opens | PASS; focused element was `BUTTON`, computed outline `rgb(20, 101, 192) solid 2.66667px`; Enter opened license modal. This is a selected route, not a full keyboard audit. |
| AC-03 / error | Set fake DB `{failProductsRemaining:10,productsDelayMs:800}`; enter store | Loading then error and Retry | PASS; main area showed loading state, then alert `Could not load products. Please try again.` and `Try again`. Earlier attempt revealed backend masked DB 500 as empty list; fixed before this run. |
| AC-03 / retry | Set `{failProductsRemaining:0,productsDelayMs:500}`; click Try again | Four products return | PASS; Atlas Drift, Moon Relay, O'Brien, Circuit Garden visible. |

Limitations: Chrome console reported `The given origin is not allowed for the given [Google] client ID`; Google OAuth is outside confirmed current AC-02.1 and not counted as a pass. Stripe Test Mode is unverified because test keys were unavailable. Full keyboard journey, contrast measurement, real Firebase/Stripe failure recovery and browser double-click suppression beyond the disabled `Processing...` state remain open. API tests cover ownership, concurrent/repeated demo completion and atomic fixture failures separately. Historical contributor protocol is preserved as `manual-protocol.md` and describes its earlier code/seed.
