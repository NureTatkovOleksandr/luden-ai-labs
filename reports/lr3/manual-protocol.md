# LR3 manual UI protocol — Luden

Date: 08.12.2026. Environment: Windows, Chrome (Cursor browser), local stack
`tools/lr3-manual-stack.mjs` (fake Firebase + API `:5195`) and Vite
`http://localhost:5173/Luden-Front-End/`. No live Stripe / Google OAuth / real Firebase.

Executor: local browser automation on the contributor machine for the manual
share of LR3 (teammate already delivered automated T0/T1 + mutation matrix).

| ID | Steps | Expected | Result | Notes |
|---|---|---|---|---|
| M-UI-01 | Open login; password starts hidden; show then hide | `type=password` → `text` → `password`; value unchanged | **PASS** | AC-02.4 |
| M-UI-02 | Login with unknown email / wrong password | Stay on login; error shown; no profile | **PASS** | AC-02.3; message text is weak (`❌ Error: ❌ Error:`) |
| M-UI-03 | Open Sign Up | Email, password, confirm fields present | **PASS** | AC-01.1 |
| M-UI-04 | Register with mismatched passwords | Form error `Passwords do not match.`; no `/Authorization/register` request | **PASS** | AC-01.4; fetch spy `[]` |
| M-UI-05 | Register `manual.tester@example.test` / matching passwords | Account created; redirect to `/profile` | **PASS** | AC-01.2 / AC-02.2 |
| M-UI-06 | Profile library with no purchases | Empty library copy visible | **PASS** | AC-08.3 |
| M-UI-07 | Back to store | Catalog cards with name + price; `O'Brien` exact | **PASS** | AC-03.1; apostrophe intact |
| M-UI-08 | Search `zz-no-match` | `No games found.` empty state | **PASS** | AC-04.2 |
| M-UI-09 | Clear search | All seeded games return | **PASS** | AC-04.3 partial (genre not exercised in UI seed) |
| M-UI-10 | Categories genre filter | Genre options from product.category | **BLOCKED** | Seeded demo rows initially lacked `Category`; UI menu empty |
| M-UI-11 | Open Atlas Drift details | Modal title `Atlas Drift` | **PASS** | AC-05.1/05.2 |
| M-UI-12 | Add from details → cart | Cart shows Atlas Drift; payment enabled | **PASS** | AC-05.4 / AC-06.1 / AC-07.1 |
| M-UI-13 | Empty cart before add | `Your cart is empty`; `Go to payment` disabled | **PASS** | AC-06.3 |
| M-UI-14 | Quantity + to 2 | `localStorage.cartItems` quantity=2; total 49.98 | **PASS** | AC-06.2 |
| M-UI-15 | Go to payment with Ukraine/UAH | Payment modal; API 400 `Only EUR checkout is currently supported.` | **PASS*** | AC-07.1 open + negative checkout; *live Stripe not reached |
| M-UI-16 | Cancel payment | Cart still contains Atlas Drift | **PASS** | AC-07.5 |
| M-UI-17 | Delete last item | Empty cart; payment disabled | **PASS** | AC-06.4 |
| M-UI-18 | Buyer `PUT /api/Product/1` from session token | HTTP 403; product name remains `O'Brien` | **PASS** | BR-02 / security boundary |
| M-UI-19 | Successful Stripe charge / library unlock after pay | Paid game in library | **NOT RUN** | Needs Stripe test keys + EUR path |
| M-UI-20 | Google Sign-In | OAuth login | **NOT RUN** | Needs Google client credentials |

## Security checklist (manual, Luden adaptation of methodology §5)

| Check | Result |
|---|---|
| Apostrophe in product name survives catalog read | PASS (`O'Brien`) |
| Invalid / unauthorized write leaves prior data | PASS (buyer product update 403) |
| Trust boundary: JWT buyer is not admin | PASS |
| Secrets in tracked UI session | PASS for this run (no `.env` pasted; local fake Firebase) |
| API error does not dump stack trace in UI | PASS (localized 400 text only) |

## Own automated scenario added after this protocol

`AC-07 unsupported currency is rejected without creating a bill` in
`tests/lr3/api-t1.test.mjs` — encodes the UAH/EUR mismatch found in M-UI-15.
