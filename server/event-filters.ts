import type { SQLInputValue } from 'node:sqlite';
import { invalid } from './http.ts';
import { dateBoundary, priceMinor } from '../shared/validation.ts';

export function eventFilters(query: Record<string, unknown>) {
  const conditions: string[] = [];
  const args: SQLInputValue[] = [];
  const errors: Record<string, string> = {};
  const read = (key: string) => {
    const value = query[key];
    if (value === undefined) return '';
    if (typeof value !== 'string' || value.length > 120) {
      errors[key] = 'Use one filter value of up to 120 characters.';
      return '';
    }
    return value.trim();
  };
  const add = (condition: string, ...values: SQLInputValue[]) => {
    conditions.push(condition);
    args.push(...values);
  };

  const q = read('q').toLowerCase();
  if (q) add('(instr(fold_text(name), ?) > 0 OR instr(fold_text(venue), ?) > 0)', q, q);
  for (const key of ['name', 'venue'] as const) {
    const value = read(key).toLowerCase();
    if (value) add(`instr(fold_text(${key}), ?) > 0`, value);
  }
  const category = read('category').toLowerCase();
  if (category) add('category = ?', category);

  const from = read('from');
  const to = read('to');
  const start = from ? dateBoundary(from) : null;
  const end = to ? dateBoundary(to, true) : null;
  if (from && start === null) errors.from = 'Enter a valid start date.';
  if (to && end === null) errors.to = 'Enter a valid end date.';
  if (start !== null) add('starts_at_ms >= ?', start);
  if (end !== null) add('starts_at_ms <= ?', end);
  if (start !== null && end !== null && start > end) errors.to = 'Choose an end date on or after the start date.';

  const min = read('minPrice');
  const max = read('maxPrice');
  const minimum = min && /^\d+(\.\d{1,2})?$/.test(min) ? priceMinor(Number(min)) : null;
  const maximum = max && /^\d+(\.\d{1,2})?$/.test(max) ? priceMinor(Number(max)) : null;
  if (min && minimum === null) errors.minPrice = 'Enter a valid minimum price.';
  if (max && maximum === null) errors.maxPrice = 'Enter a valid maximum price.';
  if (minimum !== null) add('price_minor >= ?', minimum);
  if (maximum !== null) add('price_minor <= ?', maximum);
  if (minimum !== null && maximum !== null && minimum > maximum) errors.maxPrice = 'Enter a maximum at least as high as the minimum.';
  if (Object.keys(errors).length) invalid(errors);

  return { conditions, args };
}
