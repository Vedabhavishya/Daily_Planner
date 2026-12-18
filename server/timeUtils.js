export function getLocalDateStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getPreviousDateStr(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() - 1);
  return getLocalDateStr(dt);
}

export function getLocalTimeMinutes(date = new Date()) {
  return date.getHours() * 60 + date.getMinutes();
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
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
