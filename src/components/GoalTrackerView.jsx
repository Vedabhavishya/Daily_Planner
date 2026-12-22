import React, { useState, useMemo } from 'react';
import confetti from 'canvas-confetti';
import {
  Target,
  Plus,
  Check,
  Trash2,
  ChevronDown,
  ChevronRight,
  X,
  Sparkles,
  ArrowUpDown,
} from 'lucide-react';
import { api } from '../api';

function parseSubtopicsPreview(raw) {
  return String(raw || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function AddTopicModal({ userId, onClose, onCreated }) {
  const [title, setTitle] = useState('');
  const [subtopicsText, setSubtopicsText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const parsedSubtopics = useMemo(
    () => parseSubtopicsPreview(subtopicsText),
    [subtopicsText]
  );

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Please enter a topic name.');
      return;
    }
    if (parsedSubtopics.length === 0) {
      setError('Please enter at least one comma-separated subtopic.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const res = await api.createGoalTopic(userId, trimmedTitle, subtopicsText);
      onCreated(res.topic);
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to add topic.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card modal-lg"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-topic-title"
      >
        <div className="modal-header">
          <div className="modal-header-title">
            <Target size={20} className="accent-icon" />
            <h2 id="add-topic-title">Add Goal Topic</h2>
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
          <div className="field-group">
            <label htmlFor="goal-topic-name" className="field-label">
              Topic Name
            </label>
            <input
              id="goal-topic-name"
              type="text"
              placeholder="e.g., Java DSA, SQL, GATE Aptitude"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError('');
              }}
              autoFocus
              required
              className="text-input compact"
            />
          </div>

          <div className="field-group">
            <label htmlFor="goal-subtopics-input" className="field-label">
              Subtopics (comma-separated)
            </label>
            <textarea
              id="goal-subtopics-input"
              rows={4}
              placeholder="e.g., Arrays, Strings, Linked List, Stack, Queue, Trees"
              value={subtopicsText}
              onChange={(e) => {
                setSubtopicsText(e.target.value);
                if (error) setError('');
              }}
              required
              className="text-area-input"
            />
          </div>

          {parsedSubtopics.length > 0 && (
            <div className="subtopic-preview-box">
              <div className="subtopic-preview-label">
                {parsedSubtopics.length} subtopic
                {parsedSubtopics.length === 1 ? '' : 's'} will be created:
              </div>
              <div className="subtopic-preview-chips">
                {parsedSubtopics.map((item, idx) => (
                  <span key={`${item}-${idx}`} className="preview-chip">
                    {item}
                  </span>
                ))}
              </div>
            </div>
          )}

          {error && <div className="form-error">{error}</div>}

          <div className="modal-footer">
            <button type="button" className="secondary-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="primary-btn">
              {submitting ? 'Saving...' : 'Save Topic'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function GoalTopicCard({
  topic,
  onToggleSubtopic,
  onAddSubtopics,
  onDeleteSubtopic,
  onDeleteTopic,
}) {
  const [expanded, setExpanded] = useState(true);
  const [addingMore, setAddingMore] = useState(false);
  const [moreText, setMoreText] = useState('');

  async function handleAddMore(e) {
    e.preventDefault();
    if (parseSubtopicsPreview(moreText).length === 0) return;
    await onAddSubtopics(topic.id, moreText);
    setMoreText('');
    setAddingMore(false);
    setExpanded(true);
  }

  const isComplete = topic.totalCount > 0 && topic.progressPct === 100;

  return (
    <div className={`goal-topic-card ${isComplete ? 'is-complete' : ''}`}>
      <div className="goal-topic-header">
        <button
          type="button"
          className="goal-expand-btn"
          onClick={() => setExpanded((v) => !v)}
          aria-label={expanded ? 'Collapse topic' : 'Expand topic'}
        >
          {expanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
        </button>

        <div className="goal-topic-heading">
          <div className="goal-topic-title-row">
            <h3 className="goal-topic-title">{topic.title}</h3>
            <span
              className={`goal-pct-badge ${isComplete ? 'complete' : ''}`}
            >
              {topic.progressPct}%
            </span>
          </div>
          <div className="goal-topic-submeta">
            {topic.doneCount} of {topic.totalCount} subtopic
            {topic.totalCount === 1 ? '' : 's'} completed
          </div>
        </div>

        <div className="task-row-actions">
          <button
            type="button"
            className="icon-ghost-btn"
            onClick={() => {
              setAddingMore((v) => !v);
              setExpanded(true);
            }}
            title="Add more subtopics"
            aria-label="Add more subtopics"
          >
            <Plus size={16} />
          </button>
          <button
            type="button"
            className="icon-ghost-btn danger"
            onClick={() => onDeleteTopic(topic.id)}
            title="Delete topic"
            aria-label="Delete topic"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      <div className="goal-progress-track">
        <div
          className={`progress-fill ${isComplete ? 'complete' : ''}`}
          style={{ width: `${topic.progressPct}%` }}
        />
      </div>

      {expanded && (
        <div className="goal-subtopics-list">
          {topic.subtopics.map((sub) => (
            <div
              key={sub.id}
              className={`goal-subtopic-row ${sub.isDone ? 'is-done' : ''}`}
            >
              <button
                type="button"
                className={`subtask-checkbox ${sub.isDone ? 'checked' : ''}`}
                onClick={() => onToggleSubtopic(sub.id, topic)}
                aria-label={
                  sub.isDone
                    ? `Mark "${sub.title}" incomplete`
                    : `Mark "${sub.title}" complete`
                }
              >
                {sub.isDone && <Check size={11} strokeWidth={3} />}
              </button>

              <span className="goal-subtopic-title">{sub.title}</span>

              <button
                type="button"
                className="subtask-del-btn"
                onClick={() => onDeleteSubtopic(sub.id)}
                aria-label="Delete subtopic"
              >
                <X size={13} />
              </button>
            </div>
          ))}

          {addingMore && (
            <form onSubmit={handleAddMore} className="inline-subtask-form">
              <input
                type="text"
                placeholder="Add subtopics (comma-separated)..."
                value={moreText}
                onChange={(e) => setMoreText(e.target.value)}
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
                  setAddingMore(false);
                  setMoreText('');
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

export default function GoalTrackerView({
  user,
  topics,
  goalsSort = 'asc',
  onToggleSort,
  onTopicsChange,
  onToast,
}) {
  const [modalOpen, setModalOpen] = useState(false);

  const overallStats = useMemo(() => {
    const totalSubtopics = topics.reduce((sum, t) => sum + t.totalCount, 0);
    const doneSubtopics = topics.reduce((sum, t) => sum + t.doneCount, 0);
    const pct =
      totalSubtopics > 0
        ? Math.round((doneSubtopics / totalSubtopics) * 100)
        : 0;
    return { totalSubtopics, doneSubtopics, pct };
  }, [topics]);

  function replaceTopic(updatedTopic) {
    onTopicsChange((prev) =>
      prev.map((t) => (t.id === updatedTopic.id ? updatedTopic : t))
    );
  }

  async function handleToggleSubtopic(subtopicId, prevTopic) {
    try {
      const res = await api.toggleGoalSubtopic(subtopicId, user.id);
      const updated = res.topic;
      replaceTopic(updated);
      if (
        prevTopic.progressPct < 100 &&
        updated.totalCount > 0 &&
        updated.progressPct === 100
      ) {
        confetti({
          particleCount: 70,
          spread: 70,
          origin: { y: 0.65 },
        });
        onToast(`Completed all subtopics in "${updated.title}"!`);
      }
    } catch (err) {
      onToast(err.message);
    }
  }

  async function handleAddSubtopics(topicId, rawText) {
    try {
      const res = await api.addGoalSubtopics(topicId, user.id, rawText);
      replaceTopic(res.topic);
      onToast('Subtopics added.');
    } catch (err) {
      onToast(err.message);
    }
  }

  async function handleDeleteSubtopic(subtopicId) {
    try {
      const res = await api.deleteGoalSubtopic(subtopicId, user.id);
      replaceTopic(res.topic);
    } catch (err) {
      onToast(err.message);
    }
  }

  async function handleDeleteTopic(topicId) {
    try {
      await api.deleteGoalTopic(topicId, user.id);
      onTopicsChange((prev) => prev.filter((t) => t.id !== topicId));
      onToast('Topic deleted.');
    } catch (err) {
      onToast(err.message);
    }
  }

  return (
    <section className="page-section">
      <div className="page-hero">
        <div>
          <div className="eyebrow">
            <Target size={14} />
            <span>Goal Tracker</span>
          </div>
          <h1 className="page-title">Topic Progress Tracker</h1>
          <p className="page-subtitle">
            Track your overall mastery across topics by checking off individual
            subtopics.
          </p>
        </div>
        <div className="hero-actions-row">
          {topics.length > 0 && (
            <button
              type="button"
              className="secondary-btn"
              onClick={onToggleSort}
            >
              <ArrowUpDown size={15} />
              <span>
                {goalsSort === 'desc' ? 'Newest First' : 'Oldest First'}
              </span>
            </button>
          )}
          <button
            type="button"
            className="primary-btn"
            onClick={() => setModalOpen(true)}
          >
            <Plus size={16} />
            <span>Add Topic</span>
          </button>
        </div>
      </div>

      {topics.length > 0 && (
        <div className="progress-card">
          <div className="progress-top">
            <span>
              Overall Progress ({topics.length} topic
              {topics.length === 1 ? '' : 's'})
            </span>
            <strong>
              {overallStats.doneSubtopics} / {overallStats.totalSubtopics} (
              {overallStats.pct}%)
            </strong>
          </div>
          <div className="progress-track">
            <div
              className={`progress-fill ${
                overallStats.pct === 100 && overallStats.totalSubtopics > 0
                  ? 'complete'
                  : ''
              }`}
              style={{ width: `${overallStats.pct}%` }}
            />
          </div>
        </div>
      )}

      {topics.length === 0 ? (
        <div className="empty-card">
          <Sparkles size={32} className="empty-icon" />
          <h3>No goal topics yet</h3>
          <p>
            Add a topic name and comma-separated subtopics to track your overall
            progress in each subject or skill.
          </p>
          <button
            type="button"
            className="primary-btn"
            onClick={() => setModalOpen(true)}
          >
            <Plus size={16} />
            <span>Add Your First Topic</span>
          </button>
        </div>
      ) : (
        <div className="goal-topics-grid">
          {topics.map((topic) => (
            <GoalTopicCard
              key={topic.id}
              topic={topic}
              onToggleSubtopic={handleToggleSubtopic}
              onAddSubtopics={handleAddSubtopics}
              onDeleteSubtopic={handleDeleteSubtopic}
              onDeleteTopic={handleDeleteTopic}
            />
          ))}
        </div>
      )}

      {modalOpen && (
        <AddTopicModal
          userId={user.id}
          onClose={() => setModalOpen(false)}
          onCreated={(newTopic) => {
            onTopicsChange((prev) =>
              goalsSort === 'desc' ? [newTopic, ...prev] : [...prev, newTopic]
            );
            onToast(`Added topic "${newTopic.title}"`);
          }}
        />
      )}
    </section>
  );
}
