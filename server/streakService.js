import { queryAll, queryOne, execute, runTransaction } from './db.js';
import {
  getLocalDateStr,
  getPreviousDateStr,
  getCutoffDateStr,
  isAtOrAfter1159PM,
} from './timeUtils.js';

/**
 * Reconciles streak failures, 11:59 PM archiving, and today's streak state for a user.
 * Returns the updated user record.
 */
export async function reconcileUserState(userId, now = new Date()) {
  const todayStr = getLocalDateStr(now);
  const yesterdayStr = getPreviousDateStr(todayStr);
  const cutoffDate = getCutoffDateStr(now);
  const nowIso = now.toISOString();

  await runTransaction(async () => {
    let user = await queryOne('SELECT * FROM users WHERE id = ?', [userId]);
    if (!user) return;

    // 1. Check for any dates <= cutoffDate that still have incomplete tasks
    const failedDates = await queryAll(
      `SELECT DISTINCT due_date
       FROM tasks
       WHERE user_id = ? AND due_date <= ? AND is_done = 0 AND archived = 0`,
      [userId, cutoffDate]
    );

    let streakBroken = false;
    for (const row of failedDates) {
      const existingFail = await queryOne(
        'SELECT id FROM daily_streak_failures WHERE user_id = ? AND fail_date = ?',
        [userId, row.due_date]
      );
      if (!existingFail) {
        await execute(
          'INSERT INTO daily_streak_failures (user_id, fail_date, recorded_at) VALUES (?, ?, ?)',
          [userId, row.due_date, nowIso],
          { persist: false }
        );
        streakBroken = true;
      }
    }

    // Also break streak if user's last_streak_date was before yesterday (missed a day)
    if (
      user.last_streak_date &&
      user.last_streak_date < yesterdayStr &&
      Number(user.streak_count) > 0
    ) {
      streakBroken = true;
    }

    // If cutoffDate is today (>= 11:59 PM) and user didn't complete today
    if (
      isAtOrAfter1159PM(now) &&
      user.last_streak_date &&
      user.last_streak_date < todayStr &&
      Number(user.streak_count) > 0
    ) {
      streakBroken = true;
    }

    if (streakBroken) {
      await execute(
        `UPDATE users
         SET streak_count = 0,
             last_streak_date = NULL,
             prev_streak_count = 0,
             prev_last_streak_date = NULL
         WHERE id = ?`,
        [userId],
        { persist: false }
      );
      user = await queryOne('SELECT * FROM users WHERE id = ?', [userId]);
    }

    // 2. Archive done tasks whose date's 11:59 PM cutoff has passed
    await execute(
      `UPDATE tasks
       SET archived = 1, archived_at = ?
       WHERE user_id = ? AND is_done = 1 AND archived = 0 AND due_date <= ?`,
      [nowIso, userId, cutoffDate],
      { persist: false }
    );

    // 3. Re-evaluate today's streak credit
    const todayCounts = await queryOne(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN is_done = 0 THEN 1 ELSE 0 END) AS pending
       FROM tasks
       WHERE user_id = ? AND due_date = ?`,
      [userId, todayStr]
    );

    const totalToday = Number(todayCounts?.total || 0);
    const pendingToday = Number(todayCounts?.pending || 0);

    if (totalToday > 0 && pendingToday === 0) {
      const failedToday = await queryOne(
        'SELECT id FROM daily_streak_failures WHERE user_id = ? AND fail_date = ?',
        [userId, todayStr]
      );
      if (!failedToday && user.last_streak_date !== todayStr) {
        const nextStreak =
          user.last_streak_date === yesterdayStr
            ? Number(user.streak_count) + 1
            : 1;
        await execute(
          `UPDATE users
           SET prev_streak_count = ?,
               prev_last_streak_date = ?,
               streak_count = ?,
               last_streak_date = ?
           WHERE id = ?`,
          [
            Number(user.streak_count),
            user.last_streak_date,
            nextStreak,
            todayStr,
            userId,
          ],
          { persist: false }
        );
      }
    } else {
      if (user.last_streak_date === todayStr) {
        await execute(
          `UPDATE users
           SET streak_count = ?,
               last_streak_date = ?
           WHERE id = ?`,
          [
            Number(user.prev_streak_count || 0),
            user.prev_last_streak_date || null,
            userId,
          ],
          { persist: false }
        );
      }
    }
  });

  return queryOne('SELECT * FROM users WHERE id = ?', [userId]);
}

export async function reconcileAllUsers(now = new Date()) {
  const users = await queryAll('SELECT id FROM users');
  for (const u of users) {
    await reconcileUserState(u.id, now);
  }
}

export async function getDayCompletionSummary(userId, dateStr) {
  const row = await queryOne(
    `SELECT COUNT(*) AS total,
            SUM(CASE WHEN is_done = 1 THEN 1 ELSE 0 END) AS done
     FROM tasks
     WHERE user_id = ? AND due_date = ?`,
    [userId, dateStr]
  );
  const total = Number(row?.total || 0);
  const done = Number(row?.done || 0);
  return {
    total,
    done,
    pending: total - done,
    allDone: total > 0 && done === total,
  };
}
