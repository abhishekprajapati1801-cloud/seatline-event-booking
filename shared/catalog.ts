const demoEvents = [
  { code: 'NEON-01', name: 'Neon Nights Live', venue: 'The Foundry, Ahmedabad', category: 'concert', offset: 7, time: '19:30', price: 799, availableSeats: 42 },
  { code: 'DESIGN-01', name: 'Design Assembly', venue: 'Riverfront Centre, Ahmedabad', category: 'conference', offset: 14, time: '10:00', price: 1299, availableSeats: 68 },
  { code: 'MONO-01', name: 'The Last Monologue', venue: 'Scrapyard Theatre, Ahmedabad', category: 'theatre', offset: 15, time: '18:00', price: 499, availableSeats: 12 },
  { code: 'FIVE-01', name: 'Five-a-Side Finals', venue: 'Arena 27, Ahmedabad', category: 'sports', offset: 21, time: '17:30', price: 349, availableSeats: 0 },
  { code: 'INDIE-01', name: 'Indie After Hours', venue: 'The Courtyard, Ahmedabad', category: 'concert', offset: 27, time: '20:00', price: 599, availableSeats: 26 },
  { code: 'IDEAS-01', name: 'Ideas in Motion', venue: 'Design Commons, Ahmedabad', category: 'conference', offset: 33, time: '11:00', price: 949, availableSeats: 18 },
];

export function sampleCatalog(now: number) {
  return demoEvents.map(({ offset, time, ...event }) => {
    const calendarDay = new Date(now + 330 * 60_000);
    calendarDay.setUTCDate(calendarDay.getUTCDate() + offset);
    const dateTime = `${calendarDay.toISOString().slice(0, 10)}T${time}:00+05:30`;
    return { ...event, dateTime };
  });
}
