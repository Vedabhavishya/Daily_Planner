import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initDb, queryAll, queryOne, execute, runTransaction } from './db.js';
import {
  getLocalDateStr,
  getPreviousDateStr,
} from './timeUtils.js';
import {
  reconcileUserState,
  reconcileAllUsers,
  getDayCompletionSummary,
} from './streakService.js';
import {
  getSmtpConfig,
  sendPendingTasksEmail,
  process11PMReminders,
} from './emailService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT || 3001);

const app = express();
app.use(express.json());

const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

// Ensure DB schema/pool is ready on every request (essential for Vercel serverless)
app.use(
  asyncHandler(async (_req, _res, next) => {
    await initDb();
    next();
  })
);

function formatUserResponse(userRow, now = new Date()) {
  if (!userRow) return null;
  const todayStr = getLocalDateStr(now);
  const yesterdayStr = getPreviousDateStr(todayStr);
  const streakCount = Number(userRow.streak_count || 0);
  const litToday = userRow.last_streak_date === todayStr;
  const streakActive =
    streakCount > 0 &&
    (userRow.last_streak_date === todayStr ||
      userRow.last_streak_date === yesterdayStr);

  return {
    id: userRow.id,
    email: userRow.email,
    name: userRow.name,
    streakCount: streakActive ? streakCount : 0,
    lastStreakDate: userRow.last_streak_date,
    litToday,
    streakActive,
    createdAt: userRow.created_at,
  };
}

async function hydrateTasks(taskRows) {
  if (taskRows.length === 0) return [];
  const taskIds = taskRows.map((t) => t.id);
  const placeholders = taskIds.map(() => '?').join(',');
  const subRows = await queryAll(
    `SELECT * FROM subtasks WHERE task_id IN (${placeholders}) ORDER BY sort_order ASC, id ASC`,
    taskIds
  );

  const subByTask = new Map();
  for (const s of subRows) {
    if (!subByTask.has(s.task_id)) subByTask.set(s.task_id, []);
    subByTask.get(s.task_id).push({
      id: s.id,
      taskId: s.task_id,
      title: s.title,
      isDone: Boolean(s.is_done),
      sortOrder: s.sort_order,
    });
  }

  return taskRows.map((t) => ({
    id: t.id,
    userId: t.user_id,
    title: t.title,
    dueDate: t.due_date,
    isDone: Boolean(t.is_done),
    archived: Boolean(t.archived),
    doneAt: t.done_at,
    archivedAt: t.archived_at,
    createdAt: t.created_at,
    subtasks: subByTask.get(t.id) || [],
  }));
}

async function getHydratedTask(taskId) {
  const row = await queryOne('SELECT * FROM tasks WHERE id = ?', [taskId]);
  if (!row) return null;
  const list = await hydrateTasks([row]);
  return list[0];
}

// --- Auth Routes ---
app.post(
  '/api/auth/login',
  asyncHandler(async (req, res) => {
    const rawEmail = String(req.body?.email || '').trim().toLowerCase();
    const rawName = String(req.body?.name || '').trim();

    if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    let user = await queryOne('SELECT * FROM users WHERE email = ?', [rawEmail]);
    if (user) {
      user = await reconcileUserState(user.id);
      return res.json({
        status: 'logged_in',
        user: formatUserResponse(user),
        today: getLocalDateStr(),
      });
    }

    if (!rawName) {
      return res.json({
        status: 'needs_name',
        email: rawEmail,
      });
    }

    const nowIso = new Date().toISOString();
    const result = await execute(
      'INSERT INTO users (email, name, streak_count, created_at) VALUES (?, ?, 0, ?)',
      [rawEmail, rawName, nowIso]
    );
    user = await queryOne('SELECT * FROM users WHERE id = ?', [result.lastInsertRowid]);
    return res.status(201).json({
      status: 'registered',
      user: formatUserResponse(user),
      today: getLocalDateStr(),
    });
  })
);

app.get(
  '/api/auth/me',
  asyncHandler(async (req, res) => {
    const userId = Number(req.query.userId || req.headers['x-user-id']);
    if (!userId) {
      return res.status(400).json({ error: 'Missing userId.' });
    }
    const existing = await queryOne('SELECT * FROM users WHERE id = ?', [userId]);
    if (!existing) {
      return res.status(404).json({ error: 'User not found.' });
    }
    const user = await reconcileUserState(userId);
    return res.json({
      user: formatUserResponse(user),
      today: getLocalDateStr(),
    });
  })
);

// --- Task Routes ---
app.get(
  '/api/tasks',
  asyncHandler(async (req, res) => {
    const userId = Number(req.query.userId);
    const view = String(req.query.view || 'dashboard');
    if (!userId) {
      return res.status(400).json({ error: 'Missing userId.' });
    }

    const existing = await queryOne('SELECT * FROM users WHERE id = ?', [userId]);
    if (!existing) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const now = new Date();
    const todayStr = getLocalDateStr(now);
    const user = await reconcileUserState(userId, now);

    let taskRows = [];
    if (view === 'today') {
      taskRows = await queryAll(
        `SELECT * FROM tasks
         WHERE user_id = ? AND due_date = ? AND archived = 0
         ORDER BY is_done ASC, id ASC`,
        [userId, todayStr]
      );
    } else if (view === 'completed') {
      const sortDir = req.query.sort === 'asc' ? 'ASC' : 'DESC';
      taskRows = await queryAll(
        `SELECT * FROM tasks
         WHERE user_id = ? AND archived = 1
         ORDER BY due_date ${sortDir}, id ASC`,
        [userId]
      );
    } else {
      taskRows = await queryAll(
        `SELECT * FROM tasks
         WHERE user_id = ? AND archived = 0
         ORDER BY due_date ASC, is_done ASC, id ASC`,
        [userId]
      );
    }

    return res.json({
      tasks: await hydrateTasks(taskRows),
      user: formatUserResponse(user, now),
      today: todayStr,
    });
  })
);

function splitCommaSubtasks(raw) {
  return String(raw || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

app.post(
  '/api/tasks',
  asyncHandler(async (req, res) => {
    const userId = Number(req.body?.userId);
    const dueDate = String(req.body?.dueDate || '').trim();
    const items = Array.isArray(req.body?.tasks) ? req.body.tasks : [];

    if (!userId || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      return res
        .status(400)
        .json({ error: 'Valid userId and dueDate (YYYY-MM-DD) are required.' });
    }

    const validItems = items
      .map((item) => ({
        title: String(item?.title || '').trim(),
        subtasks: Array.isArray(item?.subtasks)
          ? item.subtasks.flatMap(splitCommaSubtasks)
          : [],
      }))
      .filter((item) => item.title.length > 0);

    if (validItems.length === 0) {
      return res.status(400).json({ error: 'Please add at least one task title.' });
    }

    const nowIso = new Date().toISOString();
    const createdIds = await runTransaction(async () => {
      const ids = [];
      for (const item of validItems) {
        const taskRes = await execute(
          `INSERT INTO tasks (user_id, title, due_date, is_done, archived, created_at)
           VALUES (?, ?, ?, 0, 0, ?)`,
          [userId, item.title, dueDate, nowIso],
          { persist: false }
        );
        const taskId = taskRes.lastInsertRowid;
        ids.push(taskId);
        for (let idx = 0; idx < item.subtasks.length; idx++) {
          await execute(
            `INSERT INTO subtasks (task_id, title, is_done, sort_order)
             VALUES (?, ?, 0, ?)`,
            [taskId, item.subtasks[idx], idx],
            { persist: false }
          );
        }
      }
      return ids;
    });

    const user = await reconcileUserState(userId);
    const placeholders = createdIds.map(() => '?').join(',');
    const createdRows = await queryAll(
      `SELECT * FROM tasks WHERE id IN (${placeholders}) ORDER BY id ASC`,
      createdIds
    );

    return res.status(201).json({
      createdTasks: await hydrateTasks(createdRows),
      user: formatUserResponse(user),
      today: getLocalDateStr(),
    });
  })
);

app.patch(
  '/api/tasks/:taskId/toggle',
  asyncHandler(async (req, res) => {
    const taskId = Number(req.params.taskId);
    const userId = Number(req.body?.userId);
    if (!taskId || !userId) {
      return res.status(400).json({ error: 'Missing taskId or userId.' });
    }

    const task = await queryOne('SELECT * FROM tasks WHERE id = ? AND user_id = ?', [
      taskId,
      userId,
    ]);
    if (!task) {
      return res.status(404).json({ error: 'Task not found.' });
    }

    const subCountRow = await queryOne(
      'SELECT COUNT(*) AS cnt FROM subtasks WHERE task_id = ?',
      [taskId]
    );
    if (Number(subCountRow?.cnt || 0) > 0) {
      return res.status(400).json({
        error:
          'This task has subtasks. Complete all subtasks to automatically mark it done.',
      });
    }

    const beforeSummary = await getDayCompletionSummary(userId, task.due_date);
    const nextDone = task.is_done ? 0 : 1;
    const now = new Date();
    const doneAt = nextDone ? now.toISOString() : null;

    await execute('UPDATE tasks SET is_done = ?, done_at = ? WHERE id = ?', [
      nextDone,
      doneAt,
      taskId,
    ]);

    const afterSummary = await getDayCompletionSummary(userId, task.due_date);
    const user = await reconcileUserState(userId, now);
    const updatedTask = await getHydratedTask(taskId);

    return res.json({
      task: updatedTask,
      user: formatUserResponse(user, now),
      dayJustCompleted: !beforeSummary.allDone && afterSummary.allDone,
      completedDate: task.due_date,
      today: getLocalDateStr(now),
    });
  })
);

app.post(
  '/api/tasks/:taskId/subtasks',
  asyncHandler(async (req, res) => {
    const taskId = Number(req.params.taskId);
    const userId = Number(req.body?.userId);
    const subtaskTitles = splitCommaSubtasks(req.body?.title);

    if (!taskId || !userId || subtaskTitles.length === 0) {
      return res
        .status(400)
        .json({ error: 'taskId, userId, and subtask title are required.' });
    }

    const task = await queryOne('SELECT * FROM tasks WHERE id = ? AND user_id = ?', [
      taskId,
      userId,
    ]);
    if (!task) {
      return res.status(404).json({ error: 'Task not found.' });
    }

    const maxOrderRow = await queryOne(
      'SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM subtasks WHERE task_id = ?',
      [taskId]
    );
    const baseOrder = Number(maxOrderRow?.max_order ?? -1) + 1;

    await runTransaction(async () => {
      for (let i = 0; i < subtaskTitles.length; i++) {
        await execute(
          'INSERT INTO subtasks (task_id, title, is_done, sort_order) VALUES (?, ?, 0, ?)',
          [taskId, subtaskTitles[i], baseOrder + i],
          { persist: false }
        );
      }
      await execute(
        'UPDATE tasks SET is_done = 0, done_at = NULL WHERE id = ?',
        [taskId],
        { persist: false }
      );
    });

    const user = await reconcileUserState(userId);
    return res.status(201).json({
      task: await getHydratedTask(taskId),
      user: formatUserResponse(user),
    });
  })
);

app.patch(
  '/api/subtasks/:subtaskId/toggle',
  asyncHandler(async (req, res) => {
    const subtaskId = Number(req.params.subtaskId);
    const userId = Number(req.body?.userId);
    if (!subtaskId || !userId) {
      return res.status(400).json({ error: 'Missing subtaskId or userId.' });
    }

    const subtask = await queryOne('SELECT * FROM subtasks WHERE id = ?', [
      subtaskId,
    ]);
    if (!subtask) {
      return res.status(404).json({ error: 'Subtask not found.' });
    }

    const task = await queryOne('SELECT * FROM tasks WHERE id = ? AND user_id = ?', [
      subtask.task_id,
      userId,
    ]);
    if (!task) {
      return res.status(404).json({ error: 'Task not found.' });
    }

    const beforeSummary = await getDayCompletionSummary(userId, task.due_date);
    const now = new Date();
    const nextSubDone = subtask.is_done ? 0 : 1;

    await runTransaction(async () => {
      await execute(
        'UPDATE subtasks SET is_done = ? WHERE id = ?',
        [nextSubDone, subtaskId],
        { persist: false }
      );
      const stats = await queryOne(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN is_done = 1 THEN 1 ELSE 0 END) AS done
         FROM subtasks WHERE task_id = ?`,
        [task.id]
      );
      const total = Number(stats?.total || 0);
      const done = Number(stats?.done || 0);
      const allSubsDone = total > 0 && done === total;
      await execute(
        'UPDATE tasks SET is_done = ?, done_at = ? WHERE id = ?',
        [allSubsDone ? 1 : 0, allSubsDone ? now.toISOString() : null, task.id],
        { persist: false }
      );
    });

    const afterSummary = await getDayCompletionSummary(userId, task.due_date);
    const user = await reconcileUserState(userId, now);

    return res.json({
      task: await getHydratedTask(task.id),
      user: formatUserResponse(user, now),
      dayJustCompleted: !beforeSummary.allDone && afterSummary.allDone,
      completedDate: task.due_date,
      today: getLocalDateStr(now),
    });
  })
);

app.delete(
  '/api/subtasks/:subtaskId',
  asyncHandler(async (req, res) => {
    const subtaskId = Number(req.params.subtaskId);
    const userId = Number(req.query.userId || req.body?.userId);
    const subtask = await queryOne('SELECT * FROM subtasks WHERE id = ?', [
      subtaskId,
    ]);
    if (!subtask) {
      return res.status(404).json({ error: 'Subtask not found.' });
    }
    const task = await queryOne('SELECT * FROM tasks WHERE id = ? AND user_id = ?', [
      subtask.task_id,
      userId,
    ]);
    if (!task) {
      return res.status(404).json({ error: 'Task not found.' });
    }

    const beforeSummary = await getDayCompletionSummary(userId, task.due_date);
    const now = new Date();

    await runTransaction(async () => {
      await execute('DELETE FROM subtasks WHERE id = ?', [subtaskId], {
        persist: false,
      });
      const stats = await queryOne(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN is_done = 1 THEN 1 ELSE 0 END) AS done
         FROM subtasks WHERE task_id = ?`,
        [task.id]
      );
      const total = Number(stats?.total || 0);
      const done = Number(stats?.done || 0);
      if (total > 0) {
        const allSubsDone = done === total;
        await execute(
          'UPDATE tasks SET is_done = ?, done_at = ? WHERE id = ?',
          [allSubsDone ? 1 : 0, allSubsDone ? now.toISOString() : null, task.id],
          { persist: false }
        );
      }
    });

    const afterSummary = await getDayCompletionSummary(userId, task.due_date);
    const user = await reconcileUserState(userId, now);

    return res.json({
      task: await getHydratedTask(task.id),
      user: formatUserResponse(user, now),
      dayJustCompleted: !beforeSummary.allDone && afterSummary.allDone,
      completedDate: task.due_date,
    });
  })
);

app.post(
  '/api/tasks/:taskId/restore',
  asyncHandler(async (req, res) => {
    const taskId = Number(req.params.taskId);
    const userId = Number(req.body?.userId);
    const task = await queryOne('SELECT * FROM tasks WHERE id = ? AND user_id = ?', [
      taskId,
      userId,
    ]);
    if (!task) {
      return res.status(404).json({ error: 'Task not found.' });
    }

    await runTransaction(async () => {
      await execute(
        `UPDATE tasks
         SET archived = 0, archived_at = NULL, is_done = 0, done_at = NULL
         WHERE id = ?`,
        [taskId],
        { persist: false }
      );
      await execute('UPDATE subtasks SET is_done = 0 WHERE task_id = ?', [taskId], {
        persist: false,
      });
    });

    const user = await reconcileUserState(userId);
    return res.json({
      task: await getHydratedTask(taskId),
      user: formatUserResponse(user),
      today: getLocalDateStr(),
    });
  })
);

app.delete(
  '/api/tasks/:taskId',
  asyncHandler(async (req, res) => {
    const taskId = Number(req.params.taskId);
    const userId = Number(req.query.userId || req.body?.userId);
    const task = await queryOne('SELECT * FROM tasks WHERE id = ? AND user_id = ?', [
      taskId,
      userId,
    ]);
    if (!task) {
      return res.status(404).json({ error: 'Task not found.' });
    }

    await execute('DELETE FROM tasks WHERE id = ?', [taskId]);
    const user = await reconcileUserState(userId);
    return res.json({
      ok: true,
      user: formatUserResponse(user),
      today: getLocalDateStr(),
    });
  })
);

// --- Email Reminders & SMTP Settings ---
app.get(
  '/api/emails',
  asyncHandler(async (req, res) => {
    const userId = Number(req.query.userId);
    if (!userId) {
      return res.status(400).json({ error: 'Missing userId.' });
    }
    const logs = await queryAll(
      'SELECT * FROM email_logs WHERE user_id = ? ORDER BY id DESC LIMIT 30',
      [userId]
    );
    const smtp = await getSmtpConfig();
    return res.json({
      logs,
      smtpConfigured: smtp.configured,
    });
  })
);

app.post(
  '/api/emails/test',
  asyncHandler(async (req, res) => {
    const userId = Number(req.body?.userId);
    const targetDate = String(req.body?.targetDate || getLocalDateStr()).trim();
    const user = await queryOne('SELECT * FROM users WHERE id = ?', [userId]);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const result = await sendPendingTasksEmail(user, targetDate, { isTest: true });
    return res.json(result);
  })
);

// --- Goal Tracker Routes ---
async function hydrateGoalTopics(topicRows) {
  if (topicRows.length === 0) return [];
  const topicIds = topicRows.map((t) => t.id);
  const placeholders = topicIds.map(() => '?').join(',');
  const subRows = await queryAll(
    `SELECT * FROM goal_subtopics WHERE topic_id IN (${placeholders}) ORDER BY sort_order ASC, id ASC`,
    topicIds
  );

  const subByTopic = new Map();
  for (const s of subRows) {
    if (!subByTopic.has(s.topic_id)) subByTopic.set(s.topic_id, []);
    subByTopic.get(s.topic_id).push({
      id: s.id,
      topicId: s.topic_id,
      title: s.title,
      isDone: Boolean(s.is_done),
      sortOrder: s.sort_order,
    });
  }

  return topicRows.map((t) => {
    const subtopics = subByTopic.get(t.id) || [];
    const totalCount = subtopics.length;
    const doneCount = subtopics.filter((s) => s.isDone).length;
    const progressPct =
      totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
    return {
      id: t.id,
      userId: t.user_id,
      title: t.title,
      createdAt: t.created_at,
      subtopics,
      totalCount,
      doneCount,
      progressPct,
    };
  });
}

async function getHydratedGoalTopic(topicId) {
  const row = await queryOne('SELECT * FROM goal_topics WHERE id = ?', [topicId]);
  if (!row) return null;
  const list = await hydrateGoalTopics([row]);
  return list[0];
}

app.get(
  '/api/goals',
  asyncHandler(async (req, res) => {
    const userId = Number(req.query.userId);
    if (!userId) {
      return res.status(400).json({ error: 'Missing userId.' });
    }
    const sortDir = req.query.sort === 'desc' ? 'DESC' : 'ASC';
    const rows = await queryAll(
      `SELECT * FROM goal_topics WHERE user_id = ? ORDER BY id ${sortDir}`,
      [userId]
    );
    return res.json({ topics: await hydrateGoalTopics(rows) });
  })
);

app.post(
  '/api/goals',
  asyncHandler(async (req, res) => {
    const userId = Number(req.body?.userId);
    const title = String(req.body?.title || '').trim();
    const rawSubtopics = req.body?.subtopics;
    const subtopics = Array.isArray(rawSubtopics)
      ? rawSubtopics.flatMap(splitCommaSubtasks)
      : splitCommaSubtasks(rawSubtopics);

    if (!userId || !title) {
      return res
        .status(400)
        .json({ error: 'Topic name is required.' });
    }
    if (subtopics.length === 0) {
      return res
        .status(400)
        .json({ error: 'Please enter at least one comma-separated subtopic.' });
    }

    const nowIso = new Date().toISOString();
    const topicId = await runTransaction(async () => {
      const topicRes = await execute(
        'INSERT INTO goal_topics (user_id, title, created_at) VALUES (?, ?, ?)',
        [userId, title, nowIso],
        { persist: false }
      );
      const id = topicRes.lastInsertRowid;
      for (let i = 0; i < subtopics.length; i++) {
        await execute(
          'INSERT INTO goal_subtopics (topic_id, title, is_done, sort_order) VALUES (?, ?, 0, ?)',
          [id, subtopics[i], i],
          { persist: false }
        );
      }
      return id;
    });

    return res.status(201).json({ topic: await getHydratedGoalTopic(topicId) });
  })
);

app.post(
  '/api/goals/:topicId/subtopics',
  asyncHandler(async (req, res) => {
    const topicId = Number(req.params.topicId);
    const userId = Number(req.body?.userId);
    const subtopicTitles = splitCommaSubtasks(req.body?.title);

    if (!topicId || !userId || subtopicTitles.length === 0) {
      return res
        .status(400)
        .json({ error: 'Please enter at least one subtopic.' });
    }

    const topic = await queryOne(
      'SELECT * FROM goal_topics WHERE id = ? AND user_id = ?',
      [topicId, userId]
    );
    if (!topic) {
      return res.status(404).json({ error: 'Topic not found.' });
    }

    const maxOrderRow = await queryOne(
      'SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM goal_subtopics WHERE topic_id = ?',
      [topicId]
    );
    const baseOrder = Number(maxOrderRow?.max_order ?? -1) + 1;

    await runTransaction(async () => {
      for (let i = 0; i < subtopicTitles.length; i++) {
        await execute(
          'INSERT INTO goal_subtopics (topic_id, title, is_done, sort_order) VALUES (?, ?, 0, ?)',
          [topicId, subtopicTitles[i], baseOrder + i],
          { persist: false }
        );
      }
    });

    return res.status(201).json({ topic: await getHydratedGoalTopic(topicId) });
  })
);

app.patch(
  '/api/goal-subtopics/:subtopicId/toggle',
  asyncHandler(async (req, res) => {
    const subtopicId = Number(req.params.subtopicId);
    const userId = Number(req.body?.userId);
    if (!subtopicId || !userId) {
      return res.status(400).json({ error: 'Missing subtopicId or userId.' });
    }

    const sub = await queryOne('SELECT * FROM goal_subtopics WHERE id = ?', [
      subtopicId,
    ]);
    if (!sub) {
      return res.status(404).json({ error: 'Subtopic not found.' });
    }

    const topic = await queryOne(
      'SELECT * FROM goal_topics WHERE id = ? AND user_id = ?',
      [sub.topic_id, userId]
    );
    if (!topic) {
      return res.status(404).json({ error: 'Topic not found.' });
    }

    const nextDone = sub.is_done ? 0 : 1;
    await execute('UPDATE goal_subtopics SET is_done = ? WHERE id = ?', [
      nextDone,
      subtopicId,
    ]);

    return res.json({ topic: await getHydratedGoalTopic(topic.id) });
  })
);

app.delete(
  '/api/goal-subtopics/:subtopicId',
  asyncHandler(async (req, res) => {
    const subtopicId = Number(req.params.subtopicId);
    const userId = Number(req.query.userId || req.body?.userId);

    const sub = await queryOne('SELECT * FROM goal_subtopics WHERE id = ?', [
      subtopicId,
    ]);
    if (!sub) {
      return res.status(404).json({ error: 'Subtopic not found.' });
    }

    const topic = await queryOne(
      'SELECT * FROM goal_topics WHERE id = ? AND user_id = ?',
      [sub.topic_id, userId]
    );
    if (!topic) {
      return res.status(404).json({ error: 'Topic not found.' });
    }

    await execute('DELETE FROM goal_subtopics WHERE id = ?', [subtopicId]);
    return res.json({ topic: await getHydratedGoalTopic(topic.id) });
  })
);

app.delete(
  '/api/goals/:topicId',
  asyncHandler(async (req, res) => {
    const topicId = Number(req.params.topicId);
    const userId = Number(req.query.userId || req.body?.userId);

    const topic = await queryOne(
      'SELECT * FROM goal_topics WHERE id = ? AND user_id = ?',
      [topicId, userId]
    );
    if (!topic) {
      return res.status(404).json({ error: 'Topic not found.' });
    }

    await execute('DELETE FROM goal_topics WHERE id = ?', [topicId]);
    return res.json({ ok: true });
  })
);

// --- Vercel Cron Endpoints ---
function verifyCronAuth(req) {
  if (!process.env.CRON_SECRET) return true;
  return req.headers.authorization === `Bearer ${process.env.CRON_SECRET}`;
}

app.get(
  '/api/cron/reminders',
  asyncHandler(async (req, res) => {
    if (!verifyCronAuth(req)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const now = new Date();
    await reconcileAllUsers(now);
    const result = await process11PMReminders(now, { force: true });
    return res.json(result);
  })
);

app.get(
  '/api/cron/rollover',
  asyncHandler(async (req, res) => {
    if (!verifyCronAuth(req)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const now = new Date();
    await reconcileAllUsers(now);
    return res.json({ ok: true, reconciledAt: now.toISOString() });
  })
);

// Global JSON error handler
app.use((err, _req, res, _next) => {
  console.error('API error:', err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

// Serve built frontend when running standalone Express server
if (!process.env.VERCEL && fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

async function startStandaloneServer() {
  await initDb();
  await reconcileAllUsers();

  setInterval(async () => {
    try {
      const now = new Date();
      await reconcileAllUsers(now);
      await process11PMReminders(now);
    } catch (err) {
      console.error('Scheduler error:', err);
    }
  }, 20000);

  app.listen(PORT, () => {
    console.log(`Schedule Tracker server running at http://localhost:${PORT}`);
  });
}

if (!process.env.VERCEL && process.env.DISABLE_AUTO_LISTEN !== 'true') {
  startStandaloneServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

export default app;
