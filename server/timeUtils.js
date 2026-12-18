const APP_TIMEZONE = process.env.APP_TIMEZONE || 'Asia/Kolkata';

function getZonedParts(date = new Date(), timeZone = APP_TIMEZONE) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = fmt.formatToParts(date);
  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = Number(p.value);
  }
  const hour = map.hour === 24 ? 0 : map.hour;
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour,
    minute: map.minute,
  };
}

export function getLocalDateStr(date = new Date()) {
  const { year, month, day } = getZonedParts(date);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function getPreviousDateStr(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - 1);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

export function getLocalTimeMinutes(date = new Date()) {
  const { hour, minute } = getZonedParts(date);
  return hour * 60 + minute;
}

export function isAtOrAfter11PM(date = new Date()) {
  return getLocalTimeMinutes(date) >= 23 * 60;
}

export function isAtOrAfter1159PM(date = new Date()) {
  return getLocalTimeMinutes(date) >= 23 * 60 + 59;
}

/**
 * Returns the latest date string whose 11:59 PM cutoff has already passed.
 * Before 23:59 today, this is yesterday. At/after 23:59 today, this is today.
 */
export function getCutoffDateStr(now = new Date()) {
  const today = getLocalDateStr(now);
  return isAtOrAfter1159PM(now) ? today : getPreviousDateStr(today);
}

export function formatReadableDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
