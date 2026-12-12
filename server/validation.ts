export const MAX_SEATS = 1_000_000;
export const MAX_PRICE = 1_000_000;

export function textValue(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

export function wholeNumber(value: unknown, min: number, max: number): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
    ? value
    : null;
}

export function priceMinor(value: unknown): number | null {
  if (typeof value !== 'number' || value < 0 || value > MAX_PRICE || !/^\d+(\.\d{1,2})?$/.test(String(value))) {
    return null;
  }
  return Math.round(value * 100);
}

function isCalendarDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function instant(value: unknown): number | null {
  const format = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;
  if (typeof value !== 'string' || !format.test(value) || !isCalendarDay(value.slice(0, 10))) return null;
  const millis = Date.parse(value);
  return Number.isFinite(millis) ? millis : null;
}

export function dateBoundary(value: string, endOfDay = false) {
  if (!isCalendarDay(value)) return instant(value);
  return Date.parse(value + (endOfDay ? 'T23:59:59.999+05:30' : 'T00:00:00+05:30'));
}
