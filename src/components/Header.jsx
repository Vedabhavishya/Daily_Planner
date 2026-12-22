import React, { useState, useRef, useEffect } from 'react';
import {
  Plus,
  CheckSquare,
  LogOut,
  Mail,
  CalendarDays,
  ListTodo,
  Target,
  User as UserIcon,
} from 'lucide-react';

function StreakFlameSvg({ lit }) {
  if (!lit) {
    // Empty outline flame matching the user's reference style
    return (
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="streak-flame-svg empty"
        aria-hidden="true"
      >
        <path d="M12 2C12 2 7 7.2 7 12.5C7 16.09 9.24 19 12 19C14.76 19 17 16.09 17 12.5C17 10.2 15.8 8.3 15.8 8.3C15.8 8.3 15.3 10.5 13.8 10.5C14.7 7.2 12 2 12 2Z" />
      </svg>
    );
  }

  // Lit fiery flame
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      className="streak-flame-svg lit"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="fireGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fde047" />
          <stop offset="45%" stopColor="#f97316" />
          <stop offset="100%" stopColor="#dc2626" />
        </linearGradient>
      </defs>
      <path
        d="M12 1.8C12 1.8 6.5 7.4 6.5 13C6.5 16.87 8.96 20 12 20C15.04 20 17.5 16.87 17.5 13C17.5 10.4 16.1 8.1 16.1 8.1C16.1 8.1 15.5 10.6 13.8 10.6C14.9 7.1 12 1.8 12 1.8Z"
        fill="url(#fireGrad)"
      />
      <path
        d="M12 11.2C12 11.2 9.8 13.4 9.8 15.6C9.8 17.15 10.78 18.4 12 18.4C13.22 18.4 14.2 17.15 14.2 15.6C14.2 14.4 13.6 13.4 13.6 13.4C13.6 13.4 13.3 14.5 12.6 14.5C13.1 13.1 12 11.2 12 11.2Z"
        fill="#fef08a"
      />
    </svg>
  );
}

export default function Header({
  user,
  activePage,
  onNavigate,
  onOpenAddModal,
  onOpenEmailModal,
  onLogout,
  todayCount,
  dashboardCount,
  goalsCount,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [streakInfoOpen, setStreakInfoOpen] = useState(false);
  const menuRef = useRef(null);
  const streakRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
      if (streakRef.current && !streakRef.current.contains(e.target)) {
        setStreakInfoOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const streakCount = user?.streakCount || 0;
  const isLit = streakCount > 0;
  const initials = (user?.name || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  return (
    <>
      <header className="app-header">
        <div className="header-inner">
          <div className="header-left">
            <button
              type="button"
              className="brand-btn"
              onClick={() => onNavigate('today')}
            >
              <span className="brand-logo-dot">
                <StreakFlameSvg lit={true} />
              </span>
              <span className="brand-name">DaySpark</span>
            </button>

            <nav className="desktop-nav" aria-label="Main views">
              <button
                type="button"
                className={`nav-tab ${activePage === 'today' ? 'active' : ''}`}
                onClick={() => onNavigate('today')}
              >
                <CalendarDays size={16} />
                <span>Today&apos;s Plan</span>
                {todayCount > 0 && <span className="nav-badge">{todayCount}</span>}
              </button>
              <button
                type="button"
                className={`nav-tab ${activePage === 'dashboard' ? 'active' : ''}`}
                onClick={() => onNavigate('dashboard')}
              >
                <ListTodo size={16} />
                <span>Dashboard</span>
                {dashboardCount > 0 && (
                  <span className="nav-badge">{dashboardCount}</span>
                )}
              </button>
              <button
                type="button"
                className={`nav-tab ${activePage === 'goals' ? 'active' : ''}`}
                onClick={() => onNavigate('goals')}
              >
                <Target size={16} />
                <span>Goal Tracker</span>
                {goalsCount > 0 && (
                  <span className="nav-badge">{goalsCount}</span>
                )}
              </button>
            </nav>
          </div>

          {/* Right cluster: Streak Fire (left) -> Add Tasks (middle) -> Profile Icon (top right corner) */}
          <div className="header-actions">
            <div className="streak-wrapper" ref={streakRef}>
              <button
                type="button"
                className={`streak-btn ${isLit ? 'is-lit' : 'is-empty'}`}
                onClick={() => setStreakInfoOpen((v) => !v)}
                title={
                  isLit
                    ? `${streakCount}-day streak!`
                    : '0-day streak — complete all tasks today to ignite!'
                }
                aria-label={`Streak: ${streakCount} days`}
              >
                <StreakFlameSvg lit={isLit} />
                <span className="streak-count">{streakCount}</span>
              </button>

              {streakInfoOpen && (
                <div className="popover-card streak-popover">
                  <div className="popover-title">
                    {isLit
                      ? `🔥 ${streakCount}-Day Streak`
                      : '🔥 Start Your Streak'}
                  </div>
                  <p className="popover-text">
                    {user?.litToday
                      ? "You completed all of today's tasks! Your flame is lit."
                      : isLit
                      ? `Complete all remaining tasks today before 11:59 PM to reach Day ${
                          streakCount + 1
                        }!`
                      : 'Complete all tasks for today before 11:59 PM to light up your streak flame.'}
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              className="add-tasks-btn"
              onClick={onOpenAddModal}
            >
              <Plus size={18} strokeWidth={2.5} />
              <span className="add-tasks-label">Add Tasks</span>
            </button>

            <div className="profile-wrapper" ref={menuRef}>
              <button
                type="button"
                className="profile-btn"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="Profile menu"
                aria-expanded={menuOpen}
              >
                {initials ? (
                  <span className="profile-initials">{initials}</span>
                ) : (
                  <UserIcon size={18} />
                )}
              </button>

              {menuOpen && (
                <div className="dropdown-menu">
                  <div className="dropdown-user">
                    <div className="dropdown-name">{user?.name}</div>
                    <div className="dropdown-email">{user?.email}</div>
                  </div>
                  <div className="dropdown-divider" />
                  <button
                    type="button"
                    className={`dropdown-item ${
                      activePage === 'completed' ? 'active' : ''
                    }`}
                    onClick={() => {
                      setMenuOpen(false);
                      onNavigate('completed');
                    }}
                  >
                    <CheckSquare size={16} />
                    <span>Completed Tasks</span>
                  </button>
                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenEmailModal();
                    }}
                  >
                    <Mail size={16} />
                    <span>11:00 PM Email Reminders</span>
                  </button>
                  <div className="dropdown-divider" />
                  <button
                    type="button"
                    className="dropdown-item danger"
                    onClick={() => {
                      setMenuOpen(false);
                      onLogout();
                    }}
                  >
                    <LogOut size={16} />
                    <span>Log Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-bottom-nav" aria-label="Mobile views">
        <button
          type="button"
          className={`mobile-nav-item ${activePage === 'today' ? 'active' : ''}`}
          onClick={() => onNavigate('today')}
        >
          <CalendarDays size={18} />
          <span>Today&apos;s Plan</span>
          {todayCount > 0 && <span className="mobile-badge">{todayCount}</span>}
        </button>
        <button
          type="button"
          className={`mobile-nav-item ${activePage === 'dashboard' ? 'active' : ''}`}
          onClick={() => onNavigate('dashboard')}
        >
          <ListTodo size={18} />
          <span>Dashboard</span>
          {dashboardCount > 0 && (
            <span className="mobile-badge">{dashboardCount}</span>
          )}
        </button>
        <button
          type="button"
          className={`mobile-nav-item ${activePage === 'goals' ? 'active' : ''}`}
          onClick={() => onNavigate('goals')}
        >
          <Target size={18} />
          <span>Goals</span>
          {goalsCount > 0 && (
            <span className="mobile-badge">{goalsCount}</span>
          )}
        </button>
        <button
          type="button"
          className={`mobile-nav-item ${activePage === 'completed' ? 'active' : ''}`}
          onClick={() => onNavigate('completed')}
        >
          <CheckSquare size={18} />
          <span>Completed</span>
        </button>
      </nav>
    </>
  );
}
