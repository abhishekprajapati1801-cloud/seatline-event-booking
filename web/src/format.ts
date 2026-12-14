export const categories = ['concert', 'conference', 'theatre', 'sports'];

const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2,
});
const day = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', weekday: 'short', month: 'short', day: 'numeric',
});
const time = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true,
});
const dayNumber = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit' });
const month = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', month: 'short' });

export const money = (amount: number) => rupees.format(amount);
export const dateLabel = (iso: string) => day.format(new Date(iso));
export const timeLabel = (iso: string) => time.format(new Date(iso)).toUpperCase();
export const dayLabel = (iso: string) => dayNumber.format(new Date(iso));
export const monthLabel = (iso: string) => month.format(new Date(iso));
export const hasStarted = (iso: string, now: number) => Date.parse(iso) <= now;
export const categoryLabel = (name: string) => name.slice(0, 1).toUpperCase() + name.slice(1);
export const localInput = (iso: string) => new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 16);

export function categoryImage(category: string) {
  return import.meta.env.BASE_URL + 'images/' + (categories.includes(category) ? category : 'hero') + '.webp';
}
