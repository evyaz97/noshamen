export const DEFAULT_RACE = '2027-03-19';
const START_HOUR = 10;   // the race starts at 10:00, phone time

// Time left until the race, or null once it has started.
export function countdown(race, now = new Date()) {
  const [y, m, d] = race.split('-').map(Number);
  const start = new Date(y, m - 1, d, START_HOUR);
  if (now >= start) return null;
  // Count whole calendar days first, so summer time changes don't shift the hours.
  const plus = (days) => { const t = new Date(now); t.setDate(t.getDate() + days); return t; };
  let days = Math.ceil((start - now) / 864e5) + 1;
  while (plus(days) > start) days--;
  const s = Math.floor((start - plus(days)) / 1000);
  return { days, hours: Math.floor(s / 3600), mins: Math.floor(s / 60) % 60, secs: s % 60 };
}
