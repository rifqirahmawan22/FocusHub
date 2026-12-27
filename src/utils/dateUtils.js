export function getDaysRemaining(dateStr) {
  if (!dateStr) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(dateStr + 'T00:00:00');
  if (Number.isNaN(target.getTime())) return null;
  const diffMs = target.getTime() - today.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function getCountdownParts(dateStr, now = new Date()) {
  if (!dateStr) return { days: '--', hours: '--', isPast: false };
  const target = new Date(dateStr + 'T08:00:00');
  if (Number.isNaN(target.getTime())) return { days: '--', hours: '--', isPast: false };
  const diffMs = target.getTime() - now.getTime();
  if (diffMs <= 0) return { days: '00', hours: '00', isPast: true };
  const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  return {
    days: String(days).padStart(2, '0'),
    hours: String(hours).padStart(2, '0'),
    isPast: false,
  };
}

export function formatIndonesianDateTime(now = new Date()) {
  const daysId = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const monthsId = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const dayName = daysId[now.getDay()];
  const dateNum = String(now.getDate()).padStart(2, '0');
  const monthName = monthsId[now.getMonth()];
  const year = now.getFullYear();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return {
    dateLabel: `${dayName}, ${dateNum} ${monthName} ${year}`,
    timeLabel: `${hh}:${mm}:${ss}`,
  };
}

export function formatTargetDate(dateStr) {
  if (!dateStr) return 'Belum diatur';
  const monthsId = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const d = new Date(dateStr + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return dateStr;
  return `${String(d.getDate()).padStart(2, '0')} ${monthsId[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatCountdownLabel(days) {
  if (days === null || days === undefined) return 'Belum diatur';
  if (days > 0) return `H-${days}`;
  if (days === 0) return 'Hari Ini!';
  return `+${Math.abs(days)} hari lewat`;
}

export function formatRelativeDays(dateStr) {
  if (!dateStr) return '-';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(dateStr.includes('T') ? dateStr : dateStr + 'T00:00:00');
  if (Number.isNaN(target.getTime())) return dateStr;
  target.setHours(0, 0, 0, 0);
  const diff = Math.round((today.getTime() - target.getTime()) / (1000 * 60 * 60 * 24));
  if (diff === 0) return 'Hari ini';
  if (diff === 1) return 'Kemarin';
  if (diff > 1) return `${diff} hari lalu`;
  return `Dalam ${Math.abs(diff)} hari`;
}

export function formatSecondsToMMSS(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

// Kunci tanggal lokal (YYYY-MM-DD), bukan UTC, supaya aman di zona WIB.
export function toDateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseDateKey(dateKey) {
  if (typeof dateKey !== 'string') return null;
  const m = dateKey.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function diffCalendarDays(fromKey, toKey) {
  const a = parseDateKey(fromKey);
  const b = parseDateKey(toKey);
  if (a === null || b === null) return null;
  return Math.round((b - a) / 86400000);
}

export function addDaysToKey(dateKey, delta) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return toDateKey(new Date(y, m - 1, d + delta));
}

export function formatShortDateId(dateInput) {
  if (!dateInput) return '-';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const d =
    typeof dateInput === 'string' && !dateInput.includes('T')
      ? new Date(`${dateInput}T00:00:00`)
      : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '-';
  return `${d.getDate()} ${months[d.getMonth()]}`;
}

export function isoToDateKey(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : toDateKey(d);
}
