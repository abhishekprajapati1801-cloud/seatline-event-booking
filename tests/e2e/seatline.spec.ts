import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { demoAccounts } from '../../server/demo';
import { startBrowserServer } from '../e2e-server';

let server: Awaited<ReturnType<typeof startBrowserServer>>;
test.beforeAll(async () => { server = await startBrowserServer(); });
test.afterAll(async () => { await server?.close(); });

async function signIn(page: Page, credentials = demoAccounts.attendee) {
  await page.goto(server.url);
  await page.getByLabel('Email address').fill(credentials.email);
  await page.getByLabel('Password', { exact: true }).fill(credentials.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeVisible();
}

function eventCard(page: Page, name: string) {
  return page.getByRole('article').filter({ has: page.getByRole('heading', { name, exact: true }) });
}

test('creates an attendee account and supports sign-out and sign-in', async ({ page }) => {
  await page.goto(server.url);
  await page.getByRole('button', { name: 'Create an account' }).click();
  await page.getByLabel('Full name').fill('New Attendee');
  await page.getByLabel('Email address').fill('new-attendee@example.test');
  await page.getByLabel('Password', { exact: true }).fill('TestPassword123!');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Manage events' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.getByLabel('Email address').fill('new-attendee@example.test');
  await page.getByLabel('Password', { exact: true }).fill('TestPassword123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('link', { name: 'My bookings' }).click();
  await expect(page.getByRole('heading', { name: 'No bookings yet' })).toBeVisible();
});

test('combines search with category and price filters and shows sold-out events', async ({ page }) => {
  await signIn(page);
  await expect(eventCard(page, 'Five-a-Side Finals').getByRole('button', { name: 'Sold out' })).toBeDisabled();
  await page.getByRole('button', { name: 'Concerts', exact: true }).click();
  await expect(eventCard(page, 'Design Assembly')).toHaveCount(0);
  await expect(eventCard(page, 'Indie After Hours')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search events or venues' }).fill('Foundry');
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.getByLabel('Min price (₹)').fill('799');
  await page.getByLabel('Max price (₹)').fill('799');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(eventCard(page, 'Neon Nights Live')).toBeVisible();
  await expect(eventCard(page, 'Indie After Hours')).toHaveCount(0);
  await page.getByLabel('Min price (₹)').fill('800');
  await page.getByLabel('Max price (₹)').fill('850');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No matching events' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).first().click();
  await expect(eventCard(page, 'Design Assembly')).toBeVisible();
});

test('books multiple tickets, lists the total, and releases seats on cancellation', async ({ page }) => {
  await signIn(page);
  const card = eventCard(page, 'Neon Nights Live');
  await expect(card.getByText('42 seats left')).toBeVisible();
  await card.getByRole('button', { name: 'Book Neon Nights Live' }).click();
  const dialog = page.getByRole('dialog', { name: 'Book tickets' });
  await dialog.getByRole('button', { name: 'Increase tickets' }).click();
  await expect(dialog.getByRole('spinbutton', { name: 'Tickets' })).toHaveValue('2');
  await expect(dialog.getByText('₹1,598')).toBeVisible();
  await dialog.getByRole('button', { name: 'Confirm booking' }).click();
  await expect(page.getByText('Booked 2 tickets for Neon Nights Live.')).toBeVisible();
  await expect(card.getByText('40 seats left')).toBeVisible();

  await page.getByRole('link', { name: 'My bookings' }).click();
  const booking = eventCard(page, 'Neon Nights Live');
  await expect(booking.getByText('Confirmed', { exact: true })).toBeVisible();
  await expect(booking.getByText('2 tickets', { exact: true })).toBeVisible();
  await expect(booking.getByText('₹1,598')).toBeVisible();
  await booking.getByRole('button', { name: 'Cancel booking' }).click();
  await page.getByRole('dialog', { name: 'Cancel booking?' }).getByRole('button', { name: 'Cancel booking' }).click();
  await expect(booking.getByText('Cancelled', { exact: true })).toBeVisible();
  await expect(booking.getByRole('button', { name: 'Cancel booking' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Events', exact: true }).click();
  await expect(card.getByText('42 seats left')).toBeVisible();
});

test('lets an organizer create, edit, add seats, and delete an event', async ({ page }) => {
  await signIn(page, demoAccounts.admin);
  await page.getByRole('link', { name: 'Manage events' }).click();
  await page.getByRole('button', { name: 'Create event' }).click();
  const create = page.getByRole('dialog', { name: 'Create event' });
  await create.getByLabel('Event name').fill('Browser Demo Final');
  await create.getByLabel('Event code').fill('E2E-SPORT');
  await create.getByLabel('Category').fill('sports');
  await create.getByLabel('Venue').fill('Courtyard Arena');
  await create.getByLabel('Date and time (IST)').fill(new Date(Date.now() + 2_592_000_000).toISOString().slice(0, 16));
  await create.getByLabel('Ticket price (₹)').fill('250.75');
  await create.getByLabel('Available seats').fill('10');
  await create.getByRole('button', { name: 'Create event' }).click();

  const row = page.getByRole('article', { name: 'Browser Demo Final', exact: true });
  await expect(row.getByText('10 seats')).toBeVisible();
  await row.getByRole('button', { name: 'Edit Browser Demo Final' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit event' });
  await edit.getByLabel('Event name').fill('Browser Demo Finals');
  await edit.getByRole('button', { name: 'Save changes' }).click();
  const updated = page.getByRole('article', { name: 'Browser Demo Finals', exact: true });
  await expect(updated.getByText('₹250.75 / ticket')).toBeVisible();
  await updated.getByRole('button', { name: 'Add seats to Browser Demo Finals' }).click();
  const stock = page.getByRole('dialog', { name: 'Add seats' });
  await stock.getByLabel('Seats to add').fill('3');
  await stock.getByRole('button', { name: 'Add seats' }).click();
  await expect(updated.getByText('13 seats')).toBeVisible();
  await updated.getByRole('button', { name: 'Delete Browser Demo Finals' }).click();
  await page.getByRole('dialog', { name: 'Delete event?' }).getByRole('button', { name: 'Delete event' }).click();
  await expect(updated).toHaveCount(0);
  await page.getByRole('link', { name: 'Events', exact: true }).click();
  await expect(eventCard(page, 'Browser Demo Finals')).toHaveCount(0);
});

test('keeps navigation, search and keyboard-closeable booking controls usable on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await page.getByRole('button', { name: 'Browse events' }).click();
  await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeFocused();
  await page.getByRole('searchbox', { name: 'Search events or venues' }).fill('Monologue');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(eventCard(page, 'Design Assembly')).toHaveCount(0);
  const book = eventCard(page, 'The Last Monologue').getByRole('button', { name: 'Book The Last Monologue' });
  await book.click();
  await expect(page.getByRole('dialog', { name: 'Book tickets' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Book tickets' })).toHaveCount(0);
  await expect(book).toBeFocused();
  const overflows = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflows).toBe(false);
});
