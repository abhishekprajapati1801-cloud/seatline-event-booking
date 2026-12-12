export type Role = 'attendee' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface Session {
  user: User;
  token: string;
}

export interface Event {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  price: number;
  availableSeats: number;
}

export type EventInput = Omit<Event, 'id'>;

export interface Booking {
  id: string;
  event: Event & { deleted: boolean };
  userId: string;
  tickets: number;
  ticketPrice: number;
  totalPrice: number;
  bookedAt: string;
  status: 'confirmed' | 'cancelled';
}
