import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Plus,
  CalendarDays,
  ListTodo,
  CheckSquare,
  ArrowUpDown,
  Sparkles,
} from 'lucide-react';
import { api } from './api';
import { getLocalTodayStr, formatDateHeading } from './utils/dateFormat';
import LoginView from './components/LoginView';
import Header from './components/Header';
import TaskCard from './components/TaskCard';
import AddTasksModal from './components/AddTasksModal';
import CongratsModal from './components/CongratsModal';
import EmailModal from './components/EmailModal';
import GoalTrackerView from './components/GoalTrackerView';

const STORAGE_KEY = 'dayspark_user_id';

function groupTasksByDate(tasks) {
  const map = new Map();
  for (const t of tasks) {
    if (!map.has(t.dueDate)) map.set(t.dueDate, []);
    map.get(t.dueDate).push(t);
  }
  return Array.from(map.entries()).map(([date, items]) => ({
    date,
    items,
  }));
}

export default function App() {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [activePage, setActivePage] = useState('dashboard');
  const [todayStr, setTodayStr] = useState(getLocalTodayStr());

  const [dashboardTasks, setDashboardTasks] = useState([]);
  const [completedTasks, setCompletedTasks] = useState([]);
  const [goalTopics, setGoalTopics] = useState([]);
  const [completedSort, setCompletedSort] = useState('desc');
  const [goalsSort, setGoalsSort] = useState('asc');
  const [loadingTasks, setLoadingTasks] = useState(false);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addDefaultDate, setAddDefaultDate] = useState(getLocalTodayStr());
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [congratsDate, setCongratsDate] = useState(null);
  const [toast, setToast] = useState('');

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? '' : curr));
    }, 3200);
  }, []);

  const refreshData = useCallback(
    async (targetUserId, sortDir = completedSort, gSort = goalsSort) => {
      if (!targetUserId) return;
      try {
        const [dashRes, compRes, goalsRes] = await Promise.all([
          api.getTasks(targetUserId, 'dashboard'),
          api.getTasks(targetUserId, 'completed', sortDir),
          api.getGoals(targetUserId, gSort),
        ]);
        setDashboardTasks(dashRes.tasks || []);
        setCompletedTasks(compRes.tasks || []);
        setGoalTopics(goalsRes.topics || []);
        if (dashRes.user) setUser(dashRes.user);
        if (dashRes.today) setTodayStr(dashRes.today);
      } catch (err) {
        console.error('Failed to refresh tasks:', err);
      }
    },
    [completedSort, goalsSort]
  );

  // Restore saved session on load
  useEffect(() => {
    const savedId = localStorage.getItem(STORAGE_KEY);
    if (!savedId) {
      setBooting(false);
      return;
    }
    api
      .getMe(Number(savedId))
      .then(async (res) => {
        setUser(res.user);
        if (res.today) setTodayStr(res.today);
        await refreshData(res.user.id);
      })
      .catch(() => {
        localStorage.removeItem(STORAGE_KEY);
      })
      .finally(() => setBooting(false));
  }, [refreshData]);

  // Periodically sync with backend (catches 11:59 PM rollover live)
  useEffect(() => {
    if (!user?.id) return;
    const interval = setInterval(() => {
      refreshData(user.id);
    }, 25000);
    const onFocus = () => refreshData(user.id);
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [user?.id, refreshData]);

  function handleLoginSuccess(loggedUser, serverToday) {
    localStorage.setItem(STORAGE_KEY, String(loggedUser.id));
    setUser(loggedUser);
    if (serverToday) setTodayStr(serverToday);
    setActivePage('dashboard');
    setLoadingTasks(true);
    refreshData(loggedUser.id).finally(() => setLoadingTasks(false));
  }

  function handleLogout() {
    localStorage.removeItem(STORAGE_KEY);
    setUser(null);
    setDashboardTasks([]);
    setCompletedTasks([]);
    setGoalTopics([]);
    setActivePage('dashboard');
  }

  function openAddModal(dateOverride) {
    setAddDefaultDate(dateOverride || todayStr);
    setAddModalOpen(true);
  }

  async function handleSaveTasks(dueDate, items) {
    const res = await api.createTasks(user.id, dueDate, items);
    if (res.user) setUser(res.user);
    if (res.today) setTodayStr(res.today);
    await refreshData(user.id);
    showToast(
      `Added ${items.length} task${items.length === 1 ? '' : 's'} for ${dueDate}`
    );
  }

  async function handleToggleTask(taskId) {
    try {
      const res = await api.toggleTask(taskId, user.id);
      if (res.user) setUser(res.user);
      await refreshData(user.id);
      if (res.dayJustCompleted) {
        setCongratsDate(res.completedDate);
      }
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleToggleSubtask(subtaskId) {
    try {
      const res = await api.toggleSubtask(subtaskId, user.id);
      if (res.user) setUser(res.user);
      await refreshData(user.id);
      if (res.dayJustCompleted) {
        setCongratsDate(res.completedDate);
      }
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleAddSubtask(taskId, title) {
    try {
      const res = await api.addSubtask(taskId, user.id, title);
      if (res.user) setUser(res.user);
      await refreshData(user.id);
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleDeleteSubtask(subtaskId) {
    try {
      const res = await api.deleteSubtask(subtaskId, user.id);
      if (res.user) setUser(res.user);
      await refreshData(user.id);
      if (res.dayJustCompleted) {
        setCongratsDate(res.completedDate);
      }
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleDeleteTask(taskId) {
    try {
      const res = await api.deleteTask(taskId, user.id);
      if (res.user) setUser(res.user);
      await refreshData(user.id);
      showToast('Task deleted.');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleRestoreTask(taskId) {
    try {
      const res = await api.restoreTask(taskId, user.id);
      if (res.user) setUser(res.user);
      await refreshData(user.id);
      showToast(
        `Moved "${res.task.title}" back to pending on ${res.task.dueDate}.`
      );
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleToggleCompletedSort() {
    const nextSort = completedSort === 'desc' ? 'asc' : 'desc';
    setCompletedSort(nextSort);
    if (user?.id) {
      await refreshData(user.id, nextSort, goalsSort);
    }
  }

  async function handleToggleGoalsSort() {
    const nextSort = goalsSort === 'asc' ? 'desc' : 'asc';
    setGoalsSort(nextSort);
    if (user?.id) {
      await refreshData(user.id, completedSort, nextSort);
    }
  }

  // Derived views
  const todayTasks = useMemo(
    () => dashboardTasks.filter((t) => t.dueDate === todayStr),
    [dashboardTasks, todayStr]
  );

  const dashboardGroups = useMemo(
    () => groupTasksByDate(dashboardTasks),
    [dashboardTasks]
  );

  const completedGroups = useMemo(
    () => groupTasksByDate(completedTasks),
    [completedTasks]
  );

  const todayPendingCount = todayTasks.filter((t) => !t.isDone).length;
  const dashboardPendingCount = dashboardTasks.filter((t) => !t.isDone).length;

  if (booting) {
    return (
      <div className="boot-screen">
        <div className="spinner" />
        <p>Loading your schedule...</p>
      </div>
    );
  }

  if (!user) {
    return <LoginView onSuccess={handleLoginSuccess} />;
  }

  const todayHeading = formatDateHeading(todayStr, todayStr);
  const todayDoneCount = todayTasks.filter((t) => t.isDone).length;
  const todayProgressPct =
    todayTasks.length > 0
      ? Math.round((todayDoneCount / todayTasks.length) * 100)
      : 0;

  return (
    <div className="app-shell">
      <Header
        user={user}
        activePage={activePage}
        onNavigate={setActivePage}
        onOpenAddModal={() => openAddModal(todayStr)}
        onOpenEmailModal={() => setEmailModalOpen(true)}
        onLogout={handleLogout}
        todayCount={todayPendingCount}
        dashboardCount={dashboardPendingCount}
        goalsCount={goalTopics.length}
      />

      <main className="main-content">
        {loadingTasks ? (
          <div className="center-state">Loading your tasks...</div>
        ) : activePage === 'today' ? (
          <section className="page-section">
            <div className="page-hero">
              <div>
                <div className="eyebrow">
                  <CalendarDays size={14} />
                  <span>Today&apos;s Plan</span>
                </div>
                <h1 className="page-title">{todayHeading.sublabel}</h1>
                <p className="page-subtitle">
                  {todayTasks.length === 0
                    ? 'No goals planned for today yet. Add tasks to start your day!'
                    : todayPendingCount === 0
                    ? 'All daily goals completed! Great work today.'
                    : `${todayPendingCount} pending goal${
                        todayPendingCount === 1 ? '' : 's'
                      } remaining before 11:59 PM.`}
                </p>
              </div>
              <button
                type="button"
                className="primary-btn"
                onClick={() => openAddModal(todayStr)}
              >
                <Plus size={16} />
                <span>Add Today&apos;s Tasks</span>
              </button>
            </div>

            {todayTasks.length > 0 && (
              <div className="progress-card">
                <div className="progress-top">
                  <span>Daily Goal Progress</span>
                  <strong>
                    {todayDoneCount} / {todayTasks.length} ({todayProgressPct}%)
                  </strong>
                </div>
                <div className="progress-track">
                  <div
                    className={`progress-fill ${
                      todayProgressPct === 100 ? 'complete' : ''
                    }`}
                    style={{ width: `${todayProgressPct}%` }}
                  />
                </div>
              </div>
            )}

            {todayTasks.length === 0 ? (
              <div className="empty-card">
                <Sparkles size={32} className="empty-icon" />
                <h3>Nothing scheduled for today</h3>
                <p>
                  Click <strong>Add Tasks</strong> to plan your goals for today
                  and ignite your streak.
                </p>
                <button
                  type="button"
                  className="primary-btn"
                  onClick={() => openAddModal(todayStr)}
                >
                  <Plus size={16} />
                  <span>Plan Today&apos;s Tasks</span>
                </button>
              </div>
            ) : (
              <div className="task-list">
                {todayTasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    onToggleTask={handleToggleTask}
                    onToggleSubtask={handleToggleSubtask}
                    onAddSubtask={handleAddSubtask}
                    onDeleteSubtask={handleDeleteSubtask}
                    onDeleteTask={handleDeleteTask}
                  />
                ))}
              </div>
            )}
          </section>
        ) : activePage === 'dashboard' ? (
          <section className="page-section">
            <div className="page-hero">
              <div>
                <div className="eyebrow">
                  <ListTodo size={14} />
                  <span>Dashboard</span>
                </div>
                <h1 className="page-title">All Scheduled Tasks</h1>
              </div>
              <button
                type="button"
                className="primary-btn"
                onClick={() => openAddModal(todayStr)}
              >
                <Plus size={16} />
                <span>Add Tasks</span>
              </button>
            </div>

            {dashboardGroups.length === 0 ? (
              <div className="empty-card">
                <ListTodo size={32} className="empty-icon" />
                <h3>Your schedule is clear</h3>
                <p>
                  Add tasks for today or upcoming dates to see them organized
                  here in date order.
                </p>
                <button
                  type="button"
                  className="primary-btn"
                  onClick={() => openAddModal(todayStr)}
                >
                  <Plus size={16} />
                  <span>Add Your First Tasks</span>
                </button>
              </div>
            ) : (
              <div className="date-groups-stack">
                {dashboardGroups.map(({ date, items }) => {
                  const info = formatDateHeading(date, todayStr);
                  const doneCount = items.filter((t) => t.isDone).length;
                  return (
                    <div key={date} className="date-group">
                      <div className="date-group-header">
                        <div className="date-group-title-wrap">
                          <span className={`date-pill ${info.status}`}>
                            {info.label}
                          </span>
                          <span className="date-sublabel">
                            {info.status === 'today' ||
                            info.status === 'upcoming' ||
                            info.label === 'Yesterday'
                              ? info.sublabel
                              : date}
                          </span>
                        </div>
                        <div className="date-group-right">
                          <span className="date-progress-text">
                            {doneCount}/{items.length} done
                          </span>
                          <button
                            type="button"
                            className="mini-add-date-btn"
                            onClick={() => openAddModal(date)}
                            title={`Add tasks for ${date}`}
                          >
                            <Plus size={14} />
                            <span>Add</span>
                          </button>
                        </div>
                      </div>

                      <div className="task-list">
                        {items.map((task) => (
                          <TaskCard
                            key={task.id}
                            task={task}
                            onToggleTask={handleToggleTask}
                            onToggleSubtask={handleToggleSubtask}
                            onAddSubtask={handleAddSubtask}
                            onDeleteSubtask={handleDeleteSubtask}
                            onDeleteTask={handleDeleteTask}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        ) : activePage === 'goals' ? (
          <GoalTrackerView
            user={user}
            topics={goalTopics}
            goalsSort={goalsSort}
            onToggleSort={handleToggleGoalsSort}
            onTopicsChange={setGoalTopics}
            onToast={showToast}
          />
        ) : (
          <section className="page-section">
            <div className="page-hero">
              <div>
                <div className="eyebrow">
                  <CheckSquare size={14} />
                  <span>Completed Archive</span>
                </div>
                <h1 className="page-title">Completed Tasks</h1>
                <p className="page-subtitle">
                  Maintained in date-wise order. Tasks completed today move here
                  automatically at 11:59 PM. You can restore any task back to
                  pending anytime.
                </p>
              </div>
              <button
                type="button"
                className="secondary-btn"
                onClick={handleToggleCompletedSort}
              >
                <ArrowUpDown size={15} />
                <span>
                  {completedSort === 'desc' ? 'Newest First' : 'Oldest First'}
                </span>
              </button>
            </div>

            {completedGroups.length === 0 ? (
              <div className="empty-card">
                <CheckSquare size={32} className="empty-icon" />
                <h3>No archived completed tasks yet</h3>
                <p>
                  When you complete tasks, they remain on your Today&apos;s Plan
                  and Dashboard until 11:59 PM of their date, and then appear
                  here organized by date.
                </p>
              </div>
            ) : (
              <div className="date-groups-stack">
                {completedGroups.map(({ date, items }) => {
                  const info = formatDateHeading(date, todayStr);
                  return (
                    <div key={date} className="date-group">
                      <div className="date-group-header">
                        <div className="date-group-title-wrap">
                          <span className="date-pill completed">
                            {info.label}
                          </span>
                          <span className="date-sublabel">
                            {info.label !== info.sublabel
                              ? info.sublabel
                              : date}
                          </span>
                        </div>
                        <span className="date-progress-text">
                          {items.length} completed
                        </span>
                      </div>

                      <div className="task-list">
                        {items.map((task) => (
                          <TaskCard
                            key={task.id}
                            task={task}
                            isCompletedView={true}
                            onRestoreTask={handleRestoreTask}
                            onDeleteTask={handleDeleteTask}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      {addModalOpen && (
        <AddTasksModal
          defaultDate={addDefaultDate}
          onClose={() => setAddModalOpen(false)}
          onSave={handleSaveTasks}
        />
      )}

      {emailModalOpen && (
        <EmailModal
          user={user}
          onClose={() => setEmailModalOpen(false)}
        />
      )}

      {congratsDate && (
        <CongratsModal
          completedDate={congratsDate}
          todayStr={todayStr}
          streakCount={user?.streakCount || 0}
          userName={user?.name}
          onClose={() => setCongratsDate(null)}
        />
      )}

      {toast && <div className="toast-banner">{toast}</div>}
    </div>
  );
}
