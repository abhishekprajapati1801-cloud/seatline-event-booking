# Seatline

Seatline is a full-stack event ticket booking system for the Incubyte Software Craftsperson Apprenticeship kata. Attendees can register, find upcoming events, book several tickets at once, and cancel their bookings before the event starts. Organizers can create and edit events, add seats, and delete events from the public catalog.

![Seatline event catalog with the search bar, category filters, and event cards](docs/screenshots/events.jpg)

## Run locally

Use Node.js 24 LTS, npm, and Git. If you received the Git bundle, clone it first. Run the remaining commands from the repository root.

~~~bash
git clone Abhishek-Prajapati.bundle seatline
cd seatline
npm ci
npm run setup -- --demo
npm run dev
~~~

Open **http://127.0.0.1:5173**. Vite proxies API requests to Express on **http://127.0.0.1:3000**. Setup generates a random JWT secret in a local `.env` file and initializes `data/seatline.sqlite`. The demo events are dated relative to the first setup so the catalog opens with upcoming events.

| Local demo account | Email | Password |
| --- | --- | --- |
| Attendee | `demo@seatline.test` | `SeatlineDemo123!` |
| Organizer | `organizer@seatline.test` | `SeatlineDemo123!` |

Start as the attendee. Search for **Foundry**, book two tickets for **Neon Nights Live**, then cancel from **My bookings** and check that the seats are available again. Next, sign in as the organizer to create an event, update its details, add seats, and delete it. **Five-a-Side Finals** starts sold out so its disabled booking control is visible immediately.

To run a built copy from one process, stop the development servers, then run `npm run build` and `npm start`. Express serves the API and React build at **http://127.0.0.1:3000**. For an empty database, run `npm run setup` on a fresh checkout without `--demo`. See [the environment template](.env.example) for the optional organizer account fields and database path.

## Screenshots

| [Booking two tickets](docs/screenshots/booking.jpg) | [My bookings](docs/screenshots/my-bookings.jpg) | [Organizer workspace](docs/screenshots/manage.jpg) | [Mobile catalog](docs/screenshots/mobile.jpg) |
| --- | --- | --- | --- |
| Quantity, live availability, and the total before confirmation | Confirmed and cancelled tickets with their original prices | Event editing, seat additions, and deletion controls | Search and booking controls on a narrow screen |

## Design and business rules

The React SPA uses HTML5, CSS, Tailwind, and Vite. Express exposes the TypeScript REST API. SQLite stores users, events, and bookings in a file. `shared/contracts.ts` defines the JSON shapes the API and UI use.

- **Identity.** Registration grants attendee access. Express verifies signed bearer tokens, loads the account from SQLite, and checks its current role on organizer routes. Passwords are salted and hashed with scrypt. Tokens expire after two hours.
- **Inventory.** Booking and cancellation acquire a SQLite write lock before reading the inventory or booking status they will update. A failed write rolls back both records. Database constraints enforce unique event codes, foreign keys, valid statuses, and available seats within capacity. Two independent connections can compete for the last seat, and only one can get it.
- **Money and time.** The interface displays Indian rupees and IST. The database stores integer paise and UTC timestamps. Each booking stores its unit price and total at checkout. At the start instant the booking and cancellation windows both close. Date-only search bounds represent inclusive days in IST.
- **Event edits and deletion.** Organizer edits preserve current stock unless the API request supplies `availableSeats`. Increasing stock through `add-seats` increases capacity by the same amount. Deleting an event removes it from the catalog and reserves its code. Existing bookings retain their event reference, and the owner can cancel before its scheduled start.

## REST API

Use JSON request bodies and send `Authorization: Bearer <token>` for authenticated requests. Errors use `{ "error": { "code": "...", "message": "...", "fields": {} } }`, with `fields` included for errors tied to particular inputs.

| Method and path | Access | Request or result |
| --- | --- | --- |
| `POST /api/auth/register` | Public | `name`, `email`, `password` → user and token, `201` |
| `POST /api/auth/login` | Public | `email`, `password` → user and token |
| `GET /api/auth/me` | Authenticated | Current user |
| `GET /api/events` | Authenticated | Upcoming events in start order |
| `GET /api/events/search` | Authenticated | Upcoming events that match the supplied filters |
| `POST /api/events` | Organizer | Event details → created event, `201` |
| `GET /api/events/manage` | Organizer | All non-deleted events, including past events |
| `PUT /api/events/:id` | Organizer | Updated event details, with optional `availableSeats` |
| `DELETE /api/events/:id` | Organizer | Removes the event from listings, `204` |
| `POST /api/events/:id/add-seats` | Organizer | `{ "seats": 50 }` → updated event |
| `POST /api/events/:id/book` | Authenticated | `{ "tickets": 2 }` → confirmed booking, `201` |
| `GET /api/bookings/me` | Authenticated | Current user's bookings |
| `POST /api/bookings/:id/cancel` | Booking owner | Booking marked cancelled with seats restored |

An event body uses `code`, `name`, `venue`, `category`, `dateTime`, `price`, and `availableSeats`. Event codes are trimmed and uppercased. Use an explicit time zone for `dateTime`, such as `2027-01-23T19:30:00+05:30`, and a numeric price with up to two decimal places. Capacity and price are each bounded at 1,000,000 in their stated units. Ticket and seat addition requests require positive JSON integers.

The search route combines `q` (name or venue), `name`, `venue`, `category`, `from`, `to`, `minPrice`, and `maxPrice`. Text search is case-insensitive. Category matches an entire category name. Date and price ranges include their endpoints.

## Tests and TDD

~~~bash
npm run typecheck
npm run test:coverage
npm run build
npx playwright install chromium --only-shell
npm run test:e2e
~~~

See the [test report](docs/test-report.md) for the recorded results. The API suite uses HTTP requests and isolated SQLite files, including separate server threads for concurrency checks. The Playwright suite serves the built React application against its own seeded SQLite file. The [GitHub Actions workflow](.github/workflows/verify.yml) defines the same checks for a hosted repository.

The Git history shows failing authentication, event, and booking tests before their implementations. The event catalog refactor reuses one listing query and moves filter parsing into its own module while the contract tests stay green.

## My AI Usage

I used **OpenAI Codex** to implement the assessment in a fresh repository. Codex translated the brief into API contract tests, ran each test group against the missing behavior, generated the Express and SQLite implementation, built the React interface, and prepared the documentation, CI workflow, and Git bundle. It also ran the verification commands and captured the application screenshots. The implementation and verification work in this project is AI-generated, and every assisted commit includes a Codex co-author trailer.

**OpenAI ImageGen** generated the original event photography used in the demo. The [image prompts](docs/image-prompts.md) identify the assets and their generation requests. The [Codex chat history](prompts/openai-codex.jsonl) preserves the original saved conversation records in JSONL. The candidate name and local file paths are redacted.

The test-first workflow made the expected behavior explicit before implementation. For example, the rollback tests force a write to fail after the first update and check that stock and booking status agree. The browser suite then follows the attendee and organizer workflows using the built app and a real database. These checks provide concrete evidence for reviewing the AI-generated changes.
