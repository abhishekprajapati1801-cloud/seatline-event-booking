import type { Booking } from './contracts.ts';

export interface Ticket {
  booking: Booking;
  code: string;
}

export type TicketStatus = 'valid' | 'cancelled' | 'removed' | 'expired';
export interface Verification {
  eventName: string;
  eventCode: string;
  tickets: number;
  status: TicketStatus;
}

// A QR carries only a version and a random booking reference. Always check live state.
export function ticketCode(id: string) {
  return 'SL1:' + id;
}

export function parseCode(value: unknown) {
  if (typeof value !== 'string') return null;
  return /^SL1:([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/i
    .exec(value.trim())?.[1].toLowerCase() ?? null;
}

export function ticketStatus(booking: Booking, now: number): TicketStatus {
  if (booking.status === 'cancelled') return 'cancelled';
  if (booking.event.deleted) return 'removed';
  if (Date.parse(booking.event.dateTime) <= now) return 'expired';
  return 'valid';
}

export function verification(booking: Booking, now: number): Verification {
  return {
    eventName: booking.event.name,
    eventCode: booking.event.code,
    tickets: booking.tickets,
    status: ticketStatus(booking, now),
  };
}
