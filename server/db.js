import initSqlJs from 'sql.js';
import pg from 'pg';
import { AsyncLocalStorage } from 'node:async_hooks';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'tracker.db');

const { Pool } = pg;

const PG_CONNECTION_STRING =
  process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
const IS_POSTGRES = Boolean(PG_CONNECTION_STRING);

const txStorage = new AsyncLocalStorage();

let sqliteDb = null;
let pgPool = null;
let initPromise = null;

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function persistDb() {
  if (IS_POSTGRES || !sqliteDb) return;
  ensureDataDir();
  const data = sqliteDb.export();
  const buffer = Buffer.from(data);
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, buffer);
  fs.renameSync(tmpPath, DB_PATH);
}

function convertPlaceholders(sql) {
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
}

async function initPostgresSchema() {
  await pgPool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      streak_count INTEGER NOT NULL DEFAULT 0,
      last_streak_date TEXT,
      prev_streak_count INTEGER NOT NULL DEFAULT 0,
      prev_last_streak_date TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      due_date TEXT NOT NULL,
      is_done INTEGER NOT NULL DEFAULT 0,
      archived INTEGER NOT NULL DEFAULT 0,
      done_at TEXT,
      archived_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tasks_user_date ON tasks(user_id, due_date, archived);

    CREATE TABLE IF NOT EXISTS subtasks (
      id SERIAL PRIMARY KEY,
      task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      is_done INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_subtasks_task ON subtasks(task_id);

    CREATE TABLE IF NOT EXISTS daily_streak_failures (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      fail_date TEXT NOT NULL,
      recorded_at TEXT NOT NULL,
      UNIQUE(user_id, fail_date)
    );

    CREATE TABLE IF NOT EXISTS email_logs (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_date TEXT NOT NULL,
      recipient_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      body_text TEXT NOT NULL,
      body_html TEXT NOT NULL,
      status TEXT NOT NULL,
      info TEXT,
      sent_at TEXT NOT NULL,
      is_test INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS smtp_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      host TEXT,
      port INTEGER,
      secure INTEGER NOT NULL DEFAULT 0,
      user_name TEXT,
      pass TEXT,
      from_email TEXT
    );

    CREATE TABLE IF NOT EXISTS goal_topics (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_goal_topics_user ON goal_topics(user_id);

    CREATE TABLE IF NOT EXISTS goal_subtopics (
      id SERIAL PRIMARY KEY,
      topic_id INTEGER NOT NULL REFERENCES goal_topics(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      is_done INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_goal_subtopics_topic ON goal_subtopics(topic_id);
  `);
}

function initSqliteSchema() {
  sqliteDb.run('PRAGMA foreign_keys = ON;');
  sqliteDb.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      streak_count INTEGER NOT NULL DEFAULT 0,
      last_streak_date TEXT,
      prev_streak_count INTEGER NOT NULL DEFAULT 0,
      prev_last_streak_date TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      due_date TEXT NOT NULL,
      is_done INTEGER NOT NULL DEFAULT 0,
      archived INTEGER NOT NULL DEFAULT 0,
      done_at TEXT,
      archived_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tasks_user_date ON tasks(user_id, due_date, archived);

    CREATE TABLE IF NOT EXISTS subtasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      is_done INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_subtasks_task ON subtasks(task_id);

    CREATE TABLE IF NOT EXISTS daily_streak_failures (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      fail_date TEXT NOT NULL,
      recorded_at TEXT NOT NULL,
      UNIQUE(user_id, fail_date)
    );

    CREATE TABLE IF NOT EXISTS email_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_date TEXT NOT NULL,
      recipient_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      body_text TEXT NOT NULL,
      body_html TEXT NOT NULL,
      status TEXT NOT NULL,
      info TEXT,
      sent_at TEXT NOT NULL,
      is_test INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS smtp_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      host TEXT,
      port INTEGER,
      secure INTEGER NOT NULL DEFAULT 0,
      user_name TEXT,
      pass TEXT,
      from_email TEXT
    );

    CREATE TABLE IF NOT EXISTS goal_topics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_goal_topics_user ON goal_topics(user_id);

    CREATE TABLE IF NOT EXISTS goal_subtopics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      topic_id INTEGER NOT NULL REFERENCES goal_topics(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      is_done INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_goal_subtopics_topic ON goal_subtopics(topic_id);
  `);
}

export async function initDb() {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    if (IS_POSTGRES) {
      pgPool = new Pool({
        connectionString: PG_CONNECTION_STRING,
        ssl: PG_CONNECTION_STRING.includes('localhost')
          ? false
          : { rejectUnauthorized: false },
      });
      await initPostgresSchema();
      return pgPool;
    }

    ensureDataDir();
    const SQL = await initSqlJs();
    if (fs.existsSync(DB_PATH)) {
      const fileBuffer = fs.readFileSync(DB_PATH);
      sqliteDb = new SQL.Database(fileBuffer);
    } else {
      sqliteDb = new SQL.Database();
    }
    initSqliteSchema();

    // Migrate legacy smtp_settings.user column if it existed locally
    const cols = await queryAll("PRAGMA table_info('smtp_settings')");
    if (cols.some((c) => c.name === 'user') && !cols.some((c) => c.name === 'user_name')) {
      sqliteDb.run('ALTER TABLE smtp_settings RENAME COLUMN "user" TO user_name;');
    }

    persistDb();
    return sqliteDb;
  })().catch((err) => {
    initPromise = null;
    throw err;
  });

  return initPromise;
}

export async function queryAll(sql, params = []) {
  if (IS_POSTGRES) {
    const runner = txStorage.getStore() || pgPool;
    const res = await runner.query(convertPlaceholders(sql), params);
    return res.rows;
  }

  const stmt = sqliteDb.prepare(sql);
  try {
    stmt.bind(params);
    const rows = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject());
    }
    return rows;
  } finally {
    stmt.free();
  }
}

export async function queryOne(sql, params = []) {
  const rows = await queryAll(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

export async function execute(sql, params = [], { persist = true } = {}) {
  if (IS_POSTGRES) {
    const runner = txStorage.getStore() || pgPool;
    let pgSql = convertPlaceholders(sql).trim();
    const isInsert = /^INSERT\s+INTO\s+/i.test(pgSql);
    if (isInsert && !/\bRETURNING\b/i.test(pgSql)) {
      pgSql = `${pgSql.replace(/;$/, '')} RETURNING id`;
    }
    const res = await runner.query(pgSql, params);
    return {
      lastInsertRowid: res.rows?.[0]?.id ?? null,
      changes: res.rowCount ?? 0,
    };
  }

  sqliteDb.run(sql, params);
  const lastIdRow = await queryOne('SELECT last_insert_rowid() AS id');
  const changesRow = await queryOne('SELECT changes() AS changes');
  if (persist && !txStorage.getStore()) {
    persistDb();
  }
  return {
    lastInsertRowid: lastIdRow ? lastIdRow.id : null,
    changes: changesRow ? changesRow.changes : 0,
  };
}

export async function runTransaction(fn) {
  if (IS_POSTGRES) {
    const client = await pgPool.connect();
    try {
      await client.query('BEGIN');
      const result = await txStorage.run(client, fn);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  sqliteDb.run('BEGIN TRANSACTION;');
  try {
    const result = await txStorage.run({ sqliteTx: true }, fn);
    sqliteDb.run('COMMIT;');
    persistDb();
    return result;
  } catch (err) {
    sqliteDb.run('ROLLBACK;');
    throw err;
  }
}
