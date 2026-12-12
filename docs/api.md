# REST API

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
| `GET /api/bookings/:id/ticket` | Booking owner | Live QR reference and booking details for an active reservation |
| `POST /api/bookings/verify` | Organizer | `{ "code": "SL1:<booking UUID>" }` → event name, event code, quantity and status |
| `POST /api/bookings/:id/cancel` | Booking owner | Booking marked cancelled with seats restored |

An event body uses `code`, `name`, `venue`, `category`, `dateTime`, `price`, and `availableSeats`. Event codes are trimmed and uppercased. Use an explicit time zone for `dateTime`, such as `2027-01-23T19:30:00+05:30`, and a numeric price with up to two decimal places. Capacity and price are each bounded at 1,000,000 in their stated units. Ticket and seat addition requests require positive JSON integers.

The search route combines `q` (name or venue), `name`, `venue`, `category`, `from`, `to`, `minPrice`, and `maxPrice`. Text search is case-insensitive. Category matches an entire category name. Date and price ranges include their endpoints.
