import { toDateKey, diffCalendarDays, addDaysToKey } from './dateUtils';

export const MAX_FREEZE_DAYS = 3;

export function computeStreakStatus(streak, todayKey = toDateKey()) {
  const count = Number(streak?.count || 0);
  const lastActiveDate = streak?.lastActiveDate || null;

  if (!lastActiveDate || count <= 0) {
    return {
      count: 0,
      status: 'empty', // 'empty' | 'active' | 'pending' | 'frozen' | 'broken'
      freezeUsed: 0,
      freezeRemaining: MAX_FREEZE_DAYS,
      pendingFrozenDates: [],
      isActiveToday: false,
      previousCount: 0,
    };
  }

  const gap = diffCalendarDays(lastActiveDate, todayKey);
  if (gap === null) {
    return {
      count: 0,
      status: 'empty',
      freezeUsed: 0,
      freezeRemaining: MAX_FREEZE_DAYS,
      pendingFrozenDates: [],
      isActiveToday: false,
      previousCount: 0,
    };
  }

  // Sudah aktif hari ini (atau clock mundur)
  if (gap <= 0) {
    return {
      count,
      status: 'active',
      freezeUsed: 0,
      freezeRemaining: MAX_FREEZE_DAYS,
      pendingFrozenDates: [],
      isActiveToday: true,
      previousCount: count,
    };
  }

  // Terakhir aktif kemarin — hari ini belum berakhir, belum memakai freeze
  if (gap === 1) {
    return {
      count,
      status: 'pending',
      freezeUsed: 0,
      freezeRemaining: MAX_FREEZE_DAYS,
      pendingFrozenDates: [],
      isActiveToday: false,
      previousCount: count,
    };
  }

  // Bolong 1..3 hari berturut-turut (gap 2..4) -> dibekukan
  const missedDays = gap - 1;
  if (missedDays <= MAX_FREEZE_DAYS) {
    const pendingFrozenDates = [];
    for (let i = 1; i <= missedDays; i++) {
      pendingFrozenDates.push(addDaysToKey(lastActiveDate, i));
    }
    return {
      count,
      status: 'frozen',
      freezeUsed: missedDays,
      freezeRemaining: MAX_FREEZE_DAYS - missedDays,
      pendingFrozenDates,
      isActiveToday: false,
      previousCount: count,
    };
  }

  // Bolong >= 4 hari berturut-turut -> streak pecah
  return {
    count: 0,
    status: 'broken',
    freezeUsed: 0,
    freezeRemaining: MAX_FREEZE_DAYS,
    pendingFrozenDates: [],
    isActiveToday: false,
    previousCount: count,
  };
}