import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Plus,
  Trash2,
  RotateCcw,
  Clock,
  X,
} from 'lucide-react';

export default function TaskCard({
  task,
  isCompletedView = false,
  onToggleTask,
  onToggleSubtask,
  onAddSubtask,
  onDeleteSubtask,
  onDeleteTask,
  onRestoreTask,
}) {
  const [expanded, setExpanded] = useState(true);
  const [addingSub, setAddingSub] = useState(false);
  const [subTitle, setSubTitle] = useState('');
  const [subHint, setSubHint] = useState(false);

  const hasSubtasks = task.subtasks && task.subtasks.length > 0;
  const doneSubCount = hasSubtasks
    ? task.subtasks.filter((s) => s.isDone).length
    : 0;

  function handleMainCheckboxClick() {
    if (isCompletedView) return;
    if (hasSubtasks) {
      setExpanded(true);
      setSubHint(true);
      setTimeout(() => setSubHint(false), 2200);
      return;
    }
    onToggleTask(task.id);
  }

  async function handleSubmitSubtask(e) {
    e.preventDefault();
    const hasValidSubtask = subTitle
      .split(',')
      .some((part) => part.trim().length > 0);
    if (!hasValidSubtask) return;
    await onAddSubtask(task.id, subTitle.trim());
    setSubTitle('');
    setAddingSub(false);
    setExpanded(true);
  }

  return (
    <div
      className={`task-card ${task.isDone ? 'is-done' : ''} ${
        isCompletedView ? 'is-archived' : ''
      }`}
    >
      <div className="task-main-row">
        {!isCompletedView ? (
          <button
            type="button"
            className={`task-checkbox ${task.isDone ? 'checked' : ''} ${
              hasSubtasks ? 'auto-driven' : ''
            }`}
            onClick={handleMainCheckboxClick}
            aria-label={
              hasSubtasks
                ? `Task ${task.title} (${doneSubCount} of ${task.subtasks.length} subtasks done)`
                : task.isDone
                ? `Mark "${task.title}" pending`
                : `Mark "${task.title}" done`
            }
          >
            {task.isDone && <Check size={14} strokeWidth={3} />}
          </button>
        ) : (
          <div className="task-checkbox checked static" aria-hidden="true">
            <Check size={14} strokeWidth={3} />
          </div>
        )}

        <div className="task-body">
          <div className="task-title-line">
            <span className="task-title">{task.title}</span>

            {hasSubtasks && (
              <button
                type="button"
                className={`subtask-count-pill ${
                  doneSubCount === task.subtasks.length ? 'all-done' : ''
                }`}
                onClick={() => setExpanded((v) => !v)}
              >
                {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                <span>
                  {doneSubCount}/{task.subtasks.length} subtasks
                </span>
              </button>
            )}

            {task.isDone && !isCompletedView && (
              <span className="today-done-pill" title="Moves to Completed Tasks at 11:59 PM">
                <Clock size={11} />
                <span>Done • archives 11:59 PM</span>
              </span>
            )}
          </div>

          {subHint && (
            <div className="subtask-hint">
              Complete all subtasks below to mark this task done automatically.
            </div>
          )}
        </div>

        <div className="task-row-actions">
          {isCompletedView ? (
            <button
              type="button"
              className="restore-btn"
              onClick={() => onRestoreTask(task.id)}
              title="Move back to Pending"
            >
              <RotateCcw size={15} />
              <span>Move to Pending</span>
            </button>
          ) : (
            <button
              type="button"
              className="icon-ghost-btn"
              onClick={() => {
                setAddingSub((v) => !v);
                setExpanded(true);
              }}
              title="Add subtask"
              aria-label="Add subtask"
            >
              <Plus size={16} />
            </button>
          )}

          <button
            type="button"
            className="icon-ghost-btn danger"
            onClick={() => onDeleteTask(task.id)}
            title="Delete task"
            aria-label="Delete task"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      {/* Subtasks list */}
      {(hasSubtasks || addingSub) && expanded && (
        <div className={`subtasks-container ${subHint ? 'pulse' : ''}`}>
          {task.subtasks.map((sub) => (
            <div
              key={sub.id}
              className={`subtask-row ${sub.isDone ? 'is-done' : ''}`}
            >
              {!isCompletedView ? (
                <button
                  type="button"
                  className={`subtask-checkbox ${sub.isDone ? 'checked' : ''}`}
                  onClick={() => onToggleSubtask(sub.id)}
                  aria-label={
                    sub.isDone
                      ? `Mark subtask "${sub.title}" pending`
                      : `Mark subtask "${sub.title}" done`
                  }
                >
                  {sub.isDone && <Check size={11} strokeWidth={3} />}
                </button>
              ) : (
                <span className="subtask-checkbox checked static">
                  <Check size={11} strokeWidth={3} />
                </span>
              )}

              <span className="subtask-title">{sub.title}</span>

              {!isCompletedView && (
                <button
                  type="button"
                  className="subtask-del-btn"
                  onClick={() => onDeleteSubtask(sub.id)}
                  aria-label="Delete subtask"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          ))}

          {addingSub && !isCompletedView && (
            <form onSubmit={handleSubmitSubtask} className="inline-subtask-form">
              <input
                type="text"
                placeholder="Subtask title (comma-separated for multiple)..."
                value={subTitle}
                onChange={(e) => setSubTitle(e.target.value)}
                autoFocus
                className="inline-subtask-input"
              />
              <button type="submit" className="mini-primary-btn">
                Add
              </button>
              <button
                type="button"
                className="mini-ghost-btn"
                onClick={() => {
                  setAddingSub(false);
                  setSubTitle('');
                }}
              >
                Cancel
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
