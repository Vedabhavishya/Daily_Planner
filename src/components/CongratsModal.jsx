import React, { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { Trophy, Flame, Sparkles, X } from 'lucide-react';
import { formatDateHeading } from '../utils/dateFormat';

export default function CongratsModal({
  completedDate,
  todayStr,
  streakCount,
  userName,
  onClose,
}) {
  useEffect(() => {
    const duration = 2200;
    const end = Date.now() + duration;

    const frame = () => {
      confetti({
        particleCount: 5,
        angle: 60,
        spread: 60,
        origin: { x: 0, y: 0.65 },
        colors: ['#f97316', '#facc15', '#22c55e', '#6366f1', '#ec4899'],
      });
      confetti({
        particleCount: 5,
        angle: 120,
        spread: 60,
        origin: { x: 1, y: 0.65 },
        colors: ['#f97316', '#facc15', '#22c55e', '#6366f1', '#ec4899'],
      });

      if (Date.now() < end) {
        requestAnimationFrame(frame);
      }
    };

    // Initial center burst
    confetti({
      particleCount: 90,
      spread: 80,
      origin: { y: 0.6 },
      colors: ['#f97316', '#facc15', '#22c55e', '#6366f1', '#ec4899'],
    });
    frame();
  }, []);

  const heading = formatDateHeading(completedDate, todayStr);
  const isToday = completedDate === todayStr;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card congrats-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <button
          type="button"
          className="congrats-close icon-ghost-btn"
          onClick={onClose}
          aria-label="Close congratulations"
        >
          <X size={20} />
        </button>

        <div className="congrats-trophy">
          <Trophy size={38} />
        </div>

        <div className="congrats-badge">
          <Sparkles size={14} />
          <span>All Daily Goals Complete!</span>
        </div>

        <h2 className="congrats-title">
          Awesome job, {userName}!
        </h2>
        <p className="congrats-message">
          You crushed every single task scheduled for{' '}
          <strong>
            {isToday ? 'Today' : `${heading.label} (${heading.sublabel})`}
          </strong>
          .
        </p>

        {isToday && streakCount > 0 && (
          <div className="congrats-streak-pill">
            <Flame size={18} />
            <span>
              Your streak is now <strong>{streakCount}</strong>{' '}
              {streakCount === 1 ? 'day' : 'days'}!
            </span>
          </div>
        )}

        <p className="congrats-note">
          Completed tasks stay visible in your plan until 11:59 PM, then move
          automatically to Completed Tasks.
        </p>

        <button type="button" className="primary-btn full-width" onClick={onClose}>
          Keep Going!
        </button>
      </div>
    </div>
  );
}
