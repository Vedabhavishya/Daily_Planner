# DaySpark — Daily Schedule & Goal Tracker

A full-stack daily schedule and goal tracker web app built with React, Vite, Express, SQLite (`sql.js`), and Nodemailer.

## Features

- **Email-First Sign In**: Returning users log in with just their email; new users are prompted for their name and saved to the SQLite database.
- **Today's Plan & Date-Ordered Dashboard**: Separate views for today's goals and all scheduled tasks grouped chronologically by date.
- **Multi-Task & Subtask Builder**: Add multiple tasks for any chosen date, with optional subtasks. Tasks with subtasks automatically complete when all subtasks are checked off.
- **Daily Streak Flame**: Starts empty at `0`, lights up with the day count (`1`, `2`, ...) when all tasks for the day are completed, and resets to `0` if any task is left unfinished after 11:59 PM.
- **Confetti Celebration**: Triggers confetti and a congratulations modal when the final pending task for a day is completed.
- **11:59 PM Deferred Archiving & Restore**: Completed tasks remain visible on Today's Plan and Dashboard until 11:59 PM of their scheduled date, then move automatically to **Completed Tasks** (where they can be restored back to pending).
- **11:00 PM Email Reminders**: Automatically emails pending tasks for the day at 11:00 PM via configured SMTP settings (or logs locally when SMTP is unconfigured).
- **Responsive Design**: Works across desktop and mobile layouts.

## Setup & Run

```bash
npm install
npm run build
npm start
```

Then open **http://localhost:3001**.

For development with hot reload:

```bash
# Terminal 1
npm run server

# Terminal 2
npm run dev
```

### Optional SMTP Environment Variables

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
SMTP_FROM=DaySpark <your-email@gmail.com>
```

You can also configure SMTP directly from **Profile → 11:00 PM Email Reminders → Configure SMTP** in the UI.
