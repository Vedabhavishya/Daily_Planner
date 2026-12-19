import nodemailer from 'nodemailer';
import { queryAll, queryOne, execute } from './db.js';
import {
  getLocalDateStr,
  isAtOrAfter11PM,
  isAtOrAfter1159PM,
  formatReadableDate,
} from './timeUtils.js';

export async function getSmtpConfig() {
  const dbRow = await queryOne('SELECT * FROM smtp_settings WHERE id = 1');
  const host = String(dbRow?.host || process.env.SMTP_HOST || '').trim();
  const port = Number(dbRow?.port || process.env.SMTP_PORT || 587);
  const secure = dbRow?.host
    ? Boolean(dbRow.secure)
    : process.env.SMTP_SECURE !== undefined
    ? process.env.SMTP_SECURE === 'true'
    : port === 465;
  const user = String(dbRow?.user_name || process.env.SMTP_USER || '').trim();
  const rawPass = String(dbRow?.pass || process.env.SMTP_PASS || '').trim();
  const pass = host.toLowerCase().includes('gmail.com')
    ? rawPass.replace(/\s+/g, '')
    : rawPass;
  const fromEmail = String(
    dbRow?.from_email ||
      process.env.SMTP_FROM ||
      user ||
      'noreply@scheduletracker.local'
  ).trim();

  return {
    configured: Boolean(host && user && pass),
    host,
    port,
    secure,
    user,
    pass,
    fromEmail,
  };
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildPendingEmailContent(user, targetDate, pendingTasks) {
  const readableDate = formatReadableDate(targetDate);
  const subject = `Reminder: ${pendingTasks.length} pending task${pendingTasks.length === 1 ? '' : 's'} for ${readableDate}`;

  const textLines = [
    `Hi ${user.name},`,
    '',
    `It's 11:00 PM and you still have ${pendingTasks.length} pending task${pendingTasks.length === 1 ? '' : 's'} scheduled for ${readableDate}.`,
    'Complete them before 11:59 PM to keep your streak alive!',
    '',
    'Pending Tasks:',
  ];

  const htmlItems = [];
  for (const t of pendingTasks) {
    textLines.push(`- [ ] ${t.title}`);
    let subtasksHtml = '';
    if (t.subtasks && t.subtasks.length > 0) {
      const pendingSubs = t.subtasks.filter((s) => !s.is_done);
      for (const s of pendingSubs) {
        textLines.push(`    * [ ] ${s.title}`);
      }
      if (pendingSubs.length > 0) {
        subtasksHtml = `<ul style="margin:6px 0 0 18px;padding:0;color:#64748b;font-size:13px;">${pendingSubs
          .map((s) => `<li style="margin:3px 0;">${escapeHtml(s.title)}</li>`)
          .join('')}</ul>`;
      }
    }
    htmlItems.push(
      `<li style="margin:10px 0;padding:12px 14px;background:#fff7ed;border-left:4px solid #f97316;border-radius:8px;list-style:none;">
        <div style="font-weight:600;color:#0f172a;font-size:15px;">${escapeHtml(t.title)}</div>
        ${subtasksHtml}
      </li>`
    );
  }

  textLines.push('', 'Stay focused — you have got this!', 'Daily Schedule Tracker');

  const bodyHtml = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;">
      <h2 style="margin:0 0 8px;color:#0f172a;font-size:20px;">11:00 PM Daily Goal Reminder</h2>
      <p style="margin:0 0 16px;color:#475569;font-size:14px;line-height:1.5;">
        Hi <strong>${escapeHtml(user.name)}</strong>, you still have <strong>${pendingTasks.length}</strong> pending task${pendingTasks.length === 1 ? '' : 's'} for <strong>${escapeHtml(readableDate)}</strong>. Finish before <strong>11:59 PM</strong> to protect your streak!
      </p>
      <ul style="margin:0 0 20px;padding:0;">
        ${htmlItems.join('')}
      </ul>
      <p style="margin:0;color:#94a3b8;font-size:12px;">Sent by your Daily Schedule Tracker</p>
    </div>
  `.trim();

  return {
    subject,
    bodyText: textLines.join('\n'),
    bodyHtml,
  };
}

function createSmtpTransporter(smtp) {
  if (!smtp.configured) return null;
  return nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: {
      user: smtp.user,
      pass: smtp.pass,
    },
  });
}

function isReservedTestEmail(email) {
  const lower = String(email || '').trim().toLowerCase();
  return (
    /@example\.(com|org|net)$/i.test(lower) ||
    /\.(test|invalid|localhost)$/i.test(lower)
  );
}

export async function sendPendingTasksEmail(
  user,
  targetDate,
  { isTest = false, smtpConfig = null, transporter = null } = {}
) {
  const tasks = await queryAll(
    `SELECT * FROM tasks
     WHERE user_id = ? AND due_date = ? AND is_done = 0 AND archived = 0
     ORDER BY id ASC`,
    [user.id, targetDate]
  );

  if (tasks.length === 0) {
    return { skipped: true, reason: 'No pending tasks for this date.' };
  }

  for (const task of tasks) {
    task.subtasks = await queryAll(
      'SELECT * FROM subtasks WHERE task_id = ? ORDER BY sort_order ASC, id ASC',
      [task.id]
    );
  }

  const { subject, bodyText, bodyHtml } = buildPendingEmailContent(
    user,
    targetDate,
    tasks
  );
  const smtp = smtpConfig || (await getSmtpConfig());
  const skipRealSmtp =
    process.env.DISABLE_EMAIL_SEND === 'true' || isReservedTestEmail(user.email);
  const activeTransporter =
    !skipRealSmtp ? transporter || createSmtpTransporter(smtp) : null;
  const nowIso = new Date().toISOString();

  let status = 'simulated';
  let info = skipRealSmtp
    ? 'Simulated (test mode / reserved test domain).'
    : 'SMTP not configured — email logged locally in Email History.';

  if (smtp.configured && activeTransporter) {
    try {
      const res = await activeTransporter.sendMail({
        from: smtp.fromEmail,
        to: user.email,
        subject,
        text: bodyText,
        html: bodyHtml,
      });
      status = 'sent';
      info = `Delivered via ${smtp.host} (messageId: ${res.messageId})`;
    } catch (err) {
      status = 'failed';
      info = err.message || 'SMTP send error';
    }
  }

  const insertRes = await execute(
    `INSERT INTO email_logs
     (user_id, target_date, recipient_email, subject, body_text, body_html, status, info, sent_at, is_test)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      user.id,
      targetDate,
      user.email,
      subject,
      bodyText,
      bodyHtml,
      status,
      info,
      nowIso,
      isTest ? 1 : 0,
    ]
  );

  return {
    id: insertRes.lastInsertRowid,
    status,
    info,
    subject,
    recipientEmail: user.email,
    targetDate,
    pendingCount: tasks.length,
    sentAt: nowIso,
  };
}

export async function process11PMReminders(now = new Date(), { force = false } = {}) {
  if (!force && (!isAtOrAfter11PM(now) || isAtOrAfter1159PM(now))) {
    return { skipped: true, reason: 'Outside 11:00 PM reminder window.' };
  }
  const todayStr = getLocalDateStr(now);
  const users = await queryAll('SELECT * FROM users ORDER BY id ASC');
  const smtpConfig = await getSmtpConfig();
  const transporter = createSmtpTransporter(smtpConfig);

  let sentCount = 0;
  let simulatedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  for (const user of users) {
    const alreadySent = await queryOne(
      `SELECT id FROM email_logs
       WHERE user_id = ? AND target_date = ? AND is_test = 0 AND status IN ('sent', 'simulated')`,
      [user.id, todayStr]
    );
    if (alreadySent) {
      skippedCount += 1;
      continue;
    }

    const res = await sendPendingTasksEmail(user, todayStr, {
      isTest: false,
      smtpConfig,
      transporter,
    });
    if (res.skipped) {
      skippedCount += 1;
    } else if (res.status === 'sent') {
      sentCount += 1;
    } else if (res.status === 'simulated') {
      simulatedCount += 1;
    } else {
      failedCount += 1;
    }
  }

  return {
    ok: true,
    targetDate: todayStr,
    totalUsers: users.length,
    sentCount,
    simulatedCount,
    skippedCount,
    failedCount,
  };
}
