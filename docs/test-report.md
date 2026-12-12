# Verification report

Verified on 12 December 2026 (IST) with Node.js 24.14.1, SQLite 3.51.2, and Playwright 1.66.0. Browser tests ran in local Chrome 158.0.8127.108 against the production build and a fresh SQLite file.

| Check | Result |
| --- | --- |
| `npm run typecheck` | Passed |
| `npm run test:coverage` | 29 passed, 0 failed |
| `npm run build` | Passed |
| `npm run test:e2e` | 5 passed, 0 failed |
| `npm run setup -- --demo` | Passed twice on the same local database |

## API coverage

Figures are from Node's coverage runner for the server modules exercised by the HTTP suite.

| Module | Lines | Branches | Functions |
| --- | ---: | ---: | ---: |
| `app.ts` | 97.78% | 71.43% | 66.67% |
| `auth.ts` | 100.00% | 87.50% | 100.00% |
| `bookings.ts` | 100.00% | 100.00% | 100.00% |
| `db.ts` | 95.65% | 90.00% | 100.00% |
| `event-filters.ts` | 100.00% | 97.67% | 100.00% |
| `events.ts` | 98.82% | 94.12% | 100.00% |
| `http.ts` | 92.86% | 77.78% | 100.00% |
| `validation.ts` | 100.00% | 87.50% | 100.00% |
| **Total** | **98.50%** | **91.63%** | **97.10%** |

## Evidence from the suites

- **Authentication.** A reopened server accepts the persisted account. The suite checks hashed passwords, duplicate registration races, invalid and expired tokens, and attendee-only public registration.
- **Event catalog.** The API checks administrator permissions and unique codes, combines search filters, and verifies the inclusive date and price boundaries.
- **Inventory and bookings.** Two separate server threads race for the last ticket and for the same cancellation. The tests verify the winning outcome, stock, and booking history. Two additional cases inject a database write error and check rollback of both booking and inventory changes.
- **Browser.** All five checks passed for registration and sign-in, combined filtering and sold-out events, multi-ticket booking and cancellation, organizer event management, and keyboard dismissal at a 390-pixel viewport.

To repeat the final browser run using local Chrome, set `SEATLINE_E2E_CHROME` to `1` before `npm run test:e2e`. The repository workflow uses Playwright's managed Chromium.
