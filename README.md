# Seatline

**A full-stack ticket booking app that protects the last available seat, even when two people book at once.**

[Try the live demo](https://abhishekprajapati1801-cloud.github.io/seatline-event-booking/) · [Architecture](docs/architecture.md) · [REST API](docs/api.md) · [Test report](docs/test-report.md)

React 19 · TypeScript · Tailwind CSS · Express 5 · Node.js 24 · SQLite · Playwright

![Seatline event search and upcoming events](docs/screenshots/demo.jpg)

## Try a booking

1. Open the [demo](https://abhishekprajapati1801-cloud.github.io/seatline-event-booking/), search for **Foundry**, and book two tickets to **Neon Nights Live**.
2. Open **My bookings** and select **View ticket**. Download the PDF or copy the reference below the QR code.
3. Go to **Manage events**, choose **Verify ticket**, and paste the reference.
4. Cancel the booking and check the same reference again. The ticket shows as cancelled and both seats return to inventory.

The public demo uses sample data in the current browser tab. Visitors can explore both roles without credentials. No payment is collected. Use **Reset demo** to start over. Run the full application below to test real authentication, persistent SQLite storage, and concurrent bookings.

## Engineering highlights

- **Inventory integrity.** A SQLite write transaction covers the availability check, seat update and booking record. Tests run competing requests through independent connections.
- **Ticket lifecycle.** The QR contains a versioned random reference. Organizer verification checks the current booking and event state, including after the PDF was downloaded.
- **Pricing.** Integer paise avoid floating-point arithmetic in stored totals. A booking keeps the checkout price even if an organizer changes the event.
- **Access control.** The server checks ownership for cancellations and ticket downloads. Only organizers can edit events, add seats and verify references.
- **Testing.** The suite includes 34 API tests and seven browser tests, with real QR decoding, PDF parsing, cancellation and mobile layouts.

| Ticket and QR reference | Organizer workspace |
| --- | --- |
| <img src="docs/screenshots/ticket.png" alt="Ticket for two with QR code and PDF download" width="300"> | ![Organizer view](docs/screenshots/manage.jpg) |

## Run the full application

Use Node.js 24 and npm. Clone this repository and start both servers.

~~~sh
git clone https://github.com/abhishekprajapati1801-cloud/seatline-event-booking.git
cd seatline-event-booking
npm ci
npm run setup -- --demo
npm run dev
~~~

Open [localhost on port 5173](http://127.0.0.1:5173). Vite proxies the API to Express on port 3000. Setup generates a random signing secret in `.env` and creates `data/seatline.sqlite`. These accounts are for local testing only.

| Role | Email | Local password |
| --- | --- | --- |
| Attendee | `demo@seatline.test` | `SeatlineDemo123!` |
| Organizer | `organizer@seatline.test` | `SeatlineDemo123!` |

For a fresh empty database, run `npm run setup` without the demo flag in a new checkout. See [.env.example](.env.example) for optional organizer settings. To serve the production build locally, stop the development servers, run `npm run build` and then `npm start`. Open [port 3000](http://127.0.0.1:3000).

## Project layout

| Path | Purpose |
| --- | --- |
| [server](server) | Express endpoints, authentication, SQLite transactions and validation |
| [shared](shared) | API contracts, ticket rules, catalog fixtures and input validation |
| [web/src](web/src) | React workspace, account screens, event search and organizer tools |
| [web/src/tickets](web/src/tickets) | Ticket view, organizer verification and lazy-loaded PDF generation |
| [web/src/demo](web/src/demo) | Browser-only adapter for the public interactive demo |
| [tests](tests) | HTTP integration, concurrency and browser scenarios |

## Verify the project

~~~sh
npm run check
npm run test:coverage
npx playwright install chromium --only-shell
npm run test:e2e
~~~

[GitHub Actions](.github/workflows/verify.yml) checks types, runs the API suite, builds both versions and exercises the interfaces in Chromium. On main, the workflow publishes the verified demo build to GitHub Pages. To preview the static build independently, run `npm run build:demo` and `npm run preview:demo`.

## Scope

Seatline tracks reservations and their status. It does not process payments or record one-time admission. A valid scan confirms the current reservation. Real-world check-in would also need an atomic redemption step, an operator audit trail and a policy for partial group arrivals.

## My AI Usage

This portfolio project grew from an event booking exercise. OpenAI Codex generated the implementation, tests, CI workflow, documentation and ticket features. OpenAI ImageGen produced the [event images](docs/image-prompts.md). The development history records test-first changes, AI co-authorship and subsequent refactoring.

A useful lesson from the tests was that the lifetime of a login session and the lifetime of a ticket are independent. An early expiry test advanced the clock beyond the login lifetime and tested authentication by mistake. Moving the event inside that window made the test exercise the exact booking cutoff. Private assessment conversations are excluded from this public copy.
