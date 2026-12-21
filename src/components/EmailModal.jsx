import React, { useState, useEffect } from 'react';
import { X, Mail, CheckCircle2, AlertCircle } from 'lucide-react';
import { api } from '../api';

export default function EmailModal({ user, onClose }) {
  const [logs, setLogs] = useState([]);
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function loadEmailData() {
    try {
      const data = await api.getEmails(user.id);
      setLogs(data.logs || []);
      setSmtpConfigured(Boolean(data.smtpConfigured));
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  useEffect(() => {
    loadEmailData();
  }, [user.id]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card modal-lg"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="modal-header">
          <div className="modal-header-title">
            <Mail size={20} className="accent-icon" />
            <h2>11:00 PM Pending Task Reminders</h2>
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

        <div className="email-modal-body">
          <div className="email-info-banner">
            <div>
              <strong>Automatic Daily Check at 11:00 PM</strong>
              <p>
                Every day at 11:00 PM, if you have any pending tasks scheduled
                for that day, a reminder email listing them is automatically
                sent to <code>{user.email}</code>.
              </p>
            </div>
            <div className="email-status-chip">
              {smtpConfigured ? (
                <span className="chip-ok">
                  <CheckCircle2 size={14} /> Email Active
                </span>
              ) : (
                <span className="chip-warn">
                  <AlertCircle size={14} /> Local Log Mode
                </span>
              )}
            </div>
          </div>

          {errorMsg && <div className="form-error">{errorMsg}</div>}

          <div className="email-logs-section">
            <h3>Reminder History</h3>
            {logs.length === 0 ? (
              <p className="muted-empty">
                No reminder emails sent yet. Whenever you have pending tasks at
                11:00 PM, your reminder will appear here automatically.
              </p>
            ) : (
              <div className="email-logs-list">
                {logs.map((log) => (
                  <div key={log.id} className="email-log-item">
                    <div className="email-log-top">
                      <strong>{log.subject}</strong>
                      <span className={`log-status ${log.status}`}>
                        {log.status}
                      </span>
                    </div>
                    <div className="email-log-meta">
                      To: {log.recipient_email} • For Date: {log.target_date} •{' '}
                      {new Date(log.sent_at).toLocaleString()}
                    </div>
                    {log.info && (
                      <div className="email-log-meta">{log.info}</div>
                    )}
                    <pre className="email-log-preview">{log.body_text}</pre>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
