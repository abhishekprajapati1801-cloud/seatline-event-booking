# Architecture and booking rules

```mermaid
flowchart LR
  UI[React workspace] -->|Authenticated requests| API[Express API]
  API --> Auth[JWT and role checks]
  Auth --> Bookings[Bookings and tickets]
  Auth --> Catalog[Event management]
  Bookings --> DB[(SQLite)]
  Catalog --> DB
  UI -->|Static demo build only| Demo[Tab-local sample data]
```

The React SPA uses HTML5, CSS, Tailwind, and Vite. Express exposes the TypeScript REST API. SQLite stores users, events, and bookings in a file. `shared/contracts.ts` defines the JSON shapes the API and UI use.

- **Identity.** Registration grants attendee access. Express verifies signed bearer tokens, loads the account from SQLite, and checks its current role on organizer routes. Passwords are salted and hashed with scrypt. Tokens expire after two hours.
- **Inventory.** Booking and cancellation acquire a SQLite write lock before reading the inventory or booking status they will update. A failed write rolls back both records. Database constraints enforce unique event codes, foreign keys, valid statuses, and available seats within capacity. Two independent connections can compete for the last seat, and only one can get it.
- **Money and time.** The interface displays Indian rupees and IST. The database stores integer paise and UTC timestamps. Each booking stores its unit price and total at checkout. At the start instant the booking and cancellation windows both close. Date-only search bounds represent inclusive days in IST.
- **Event edits and deletion.** Organizer edits preserve current stock unless the API request supplies `availableSeats`. Increasing stock through `add-seats` increases capacity by the same amount. Deleting an event removes it from the catalog and reserves its code. Existing bookings retain their event reference, and the owner can cancel before its scheduled start.

## Ticket validity

The owner requests a ticket from the authenticated booking endpoint. The server checks the current reservation, including its event, before returning the booking and a versioned reference. The browser encodes that reference as a QR image and generates a downloadable PDF on demand. No third-party QR service receives ticket data.

An organizer scans or copies the code and submits it for verification. The server loads the matching booking and reports the event name, code, ticket count and status. Cancelled reservations, removed events and elapsed start times invalidate previously issued references. Verification is read-only, so two positive checks do not establish whether anybody has entered.

## Deployment boundaries

The full build runs as one Express process with a persistent SQLite file. The public demo build shares the React pages and ticket rules, replacing the HTTP client with an adapter that keeps synthetic events and bookings in the current tab. This lets visitors try organizer actions without a shared administrator password. Session storage can be cleared or changed by the visitor, so demo tickets have no real-world validity.
