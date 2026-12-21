import React, { useState } from 'react';
import { X, Plus, Trash2, Calendar, ListPlus } from 'lucide-react';

function createEmptyDraftTask() {
  return {
    key: Math.random().toString(36).slice(2),
    title: '',
    subtasks: [],
  };
}

export default function AddTasksModal({ defaultDate, onClose, onSave }) {
  const [dueDate, setDueDate] = useState(defaultDate);
  const [drafts, setDrafts] = useState([createEmptyDraftTask()]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  function addTaskRow() {
    setDrafts((prev) => [...prev, createEmptyDraftTask()]);
  }

  function removeTaskRow(key) {
    setDrafts((prev) => {
      if (prev.length === 1) return [createEmptyDraftTask()];
      return prev.filter((d) => d.key !== key);
    });
  }

  function updateTaskTitle(key, title) {
    setDrafts((prev) =>
      prev.map((d) => (d.key === key ? { ...d, title } : d))
    );
    if (error) setError('');
  }

  function addSubtaskDraft(taskKey) {
    setDrafts((prev) =>
      prev.map((d) =>
        d.key === taskKey ? { ...d, subtasks: [...d.subtasks, ''] } : d
      )
    );
  }

  function updateSubtaskDraft(taskKey, subIdx, value) {
    setDrafts((prev) =>
      prev.map((d) => {
        if (d.key !== taskKey) return d;
        const nextSubs = [...d.subtasks];
        nextSubs[subIdx] = value;
        return { ...d, subtasks: nextSubs };
      })
    );
  }

  function removeSubtaskDraft(taskKey, subIdx) {
    setDrafts((prev) =>
      prev.map((d) => {
        if (d.key !== taskKey) return d;
        return { ...d, subtasks: d.subtasks.filter((_, i) => i !== subIdx) };
      })
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const cleaned = drafts
      .map((d) => ({
        title: d.title.trim(),
        subtasks: d.subtasks.flatMap((s) =>
          s
            .split(',')
            .map((part) => part.trim())
            .filter(Boolean)
        ),
      }))
      .filter((d) => d.title.length > 0);

    if (cleaned.length === 0) {
      setError('Please enter at least one task.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await onSave(dueDate, cleaned);
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to save tasks.');
    } finally {
      setSubmitting(false);
    }
  }

  const validCount = drafts.filter((d) => d.title.trim().length > 0).length;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card modal-lg"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-tasks-title"
      >
        <div className="modal-header">
          <div className="modal-header-title">
            <ListPlus size={20} className="accent-icon" />
            <h2 id="add-tasks-title">Add Tasks for a Day</h2>
          </div>
          <button
            type="button"
            className="icon-ghost-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body-form">
          <div className="date-picker-row">
            <label htmlFor="task-date-input" className="field-label">
              <Calendar size={15} />
              <span>Select Date</span>
            </label>
            <input
              id="task-date-input"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              required
              className="date-input"
            />
          </div>

          <div className="draft-tasks-list">
            {drafts.map((draft, idx) => (
              <div key={draft.key} className="draft-task-card">
                <div className="draft-task-top">
                  <span className="draft-task-num">{idx + 1}</span>
                  <input
                    type="text"
                    placeholder={`Task #${idx + 1} (e.g., Complete project report)`}
                    value={draft.title}
                    onChange={(e) => updateTaskTitle(draft.key, e.target.value)}
                    autoFocus={idx === 0}
                    className="draft-task-input"
                  />
                  <button
                    type="button"
                    className="icon-ghost-btn danger"
                    onClick={() => removeTaskRow(draft.key)}
                    title="Remove task"
                    aria-label="Remove task"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>

                {draft.subtasks.length > 0 && (
                  <div className="draft-subtasks-list">
                    {draft.subtasks.map((sub, sIdx) => (
                      <div key={sIdx} className="draft-subtask-row">
                        <span className="subtask-dot" />
                        <input
                          type="text"
                          placeholder={`Subtask ${sIdx + 1} (use commas for multiple)`}
                          value={sub}
                          onChange={(e) =>
                            updateSubtaskDraft(draft.key, sIdx, e.target.value)
                          }
                          className="draft-subtask-input"
                        />
                        <button
                          type="button"
                          className="icon-ghost-btn"
                          onClick={() => removeSubtaskDraft(draft.key, sIdx)}
                          aria-label="Remove subtask"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="draft-task-footer">
                  <button
                    type="button"
                    className="add-sub-link"
                    onClick={() => addSubtaskDraft(draft.key)}
                  >
                    <Plus size={13} />
                    <span>Add subtask</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            className="dashed-add-btn"
            onClick={addTaskRow}
          >
            <Plus size={16} />
            <span>Add Another Task for {dueDate}</span>
          </button>

          {error && <div className="form-error">{error}</div>}

          <div className="modal-footer">
            <button type="button" className="secondary-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="primary-btn">
              {submitting
                ? 'Saving...'
                : `Save ${validCount > 0 ? validCount : ''} Task${
                    validCount === 1 ? '' : 's'
                  }`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
