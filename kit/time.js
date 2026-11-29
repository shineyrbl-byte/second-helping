// Local date/time helpers for a fixed time zone (shops publish in their own zone, not the visitor's).
export const ZONE = 'Europe/London'; // Marrow Point, the demo town, keeps UK time.

function parts(date, zone) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' });
  return Object.fromEntries(f.formatToParts(date).map((p) => [p.type, p.value]));
}
/** "YYYY-MM-DD" in the zone. */
export function today(zone = ZONE, now = new Date()) { const p = parts(now, zone); return `${p.year}-${p.month}-${p.day}`; }
/** "HH:MM" in the zone. */
export function clock(zone = ZONE, now = new Date()) { const p = parts(now, zone); return `${p.hour}:${p.minute}`; }
/** "Tue 1 Dec 2026" in the zone. */
export function longDate(zone = ZONE, now = new Date()) { const p = parts(now, zone); return `${p.weekday} ${Number(p.day)} ${new Date(Date.UTC(+p.year, +p.month - 1, +p.day)).toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' })} ${p.year}`; }
/** Add days to a YYYY-MM-DD date. */
export function addDays(ymd, n) { const d = new Date(`${ymd}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
