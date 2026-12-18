export function getLocalTodayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTomorrowStr(todayStr) {
  const [y, m, d] = todayStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function getYesterdayStr(todayStr) {
  const [y, m, d] = todayStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() - 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function formatDateHeading(dateStr, todayStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const formatted = dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  if (dateStr === todayStr) {
    return { label: 'Today', sublabel: formatted, status: 'today' };
  }
  if (dateStr === getTomorrowStr(todayStr)) {
    return { label: 'Tomorrow', sublabel: formatted, status: 'upcoming' };
  }
  if (dateStr === getYesterdayStr(todayStr)) {
    return { label: 'Yesterday', sublabel: formatted, status: 'overdue' };
  }
  if (dateStr < todayStr) {
    return { label: formatted, sublabel: 'Overdue', status: 'overdue' };
  }
  return { label: formatted, sublabel: 'Upcoming', status: 'upcoming' };
}
