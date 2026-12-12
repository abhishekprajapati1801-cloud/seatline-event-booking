# Verification report

Verified on 12 December 2026 (IST) with Node.js 24.14.1, SQLite 3.51.2, and Playwright 1.66.0. Browser tests ran in local Chrome 158.0.8127.108 against the production build and a fresh SQLite file.

| Check | Result |
| --- | --- |
| `npm run typecheck` | Passed |
| `npm run test:coverage` | 34 passed, 0 failed |
| `npm run build` | Passed |
| `npm run build:demo` | Passed |
| `npm run test:e2e` | 7 passed, 0 failed |
| `npm run setup -- --demo` | Passed twice on the same local database |

## API coverage

Figures cover the server and shared modules exercised by the HTTP suite. They exclude client rendering and startup scripts.

| Module | Lines | Branches | Functions |
| --- | ---: | ---: | ---: |
| `app.ts` | 97.78% | 71.43% | 66.67% |
| `auth.ts` | 100.00% | 87.50% | 100.00% |
| `bookings.ts` | 100.00% | 100.00% | 100.00% |
| `db.ts` | 95.65% | 90.00% | 100.00% |
| `event-filters.ts` | 100.00% | 97.67% | 100.00% |
| `events.ts` | 98.82% | 94.12% | 100.00% |
| `http.ts` | 92.86% | 77.78% | 100.00% |
| `shared/tickets.ts` | 100.00% | 92.31% | 100.00% |
| `validation.ts` | 100.00% | 87.50% | 100.00% |
| **Total** | **98.61%** | **91.95%** | **97.33%** |

## Evidence from the suites

- **Authentication.** A reopened server accepts the persisted account. The suite checks hashed passwords, duplicate registration races, invalid and expired tokens, and attendee-only public registration.
- **Event catalog.** The API checks administrator permissions and unique codes, combines search filters, and verifies the inclusive date and price boundaries.
- **Inventory and bookings.** Two separate server threads race for the last ticket and for the same cancellation. The tests verify the winning outcome, stock, and booking history. Two additional cases inject a database write error and check rollback of both booking and inventory changes.
- **Tickets.** Tests enforce private attendee access and organizer verification. A browser test decodes a real QR, parses a downloaded PDF and verifies the same ticket before and after cancellation.
- **Browser.** Six full-stack checks cover registration, sign-in, searching, ticket verification, multi-ticket booking, cancellation, event management and keyboard dismissal on mobile. A seventh test runs the static demo, checks tab isolation and refresh behavior, and resets the catalog.

To repeat the final browser run using local Chrome, set `SEATLINE_E2E_CHROME` to `1` before `npm run test:e2e`. The repository workflow uses Playwright's managed Chromium.
