import React, { useState, useEffect } from 'react';
import { X, Mail, Send, CheckCircle2, AlertCircle } from 'lucide-react';
import { api } from '../api';

export default function EmailModal({ user, todayStr, onClose }) {
  const [logs, setLogs] = useState([]);
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [loadingTest, setLoadingTest] = useState(false);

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

  async function handleSendTest() {
    setLoadingTest(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const res = await api.sendTestEmail(user.id, todayStr);
      if (res.skipped) {
        setStatusMsg(res.reason);
      } else if (res.status === 'failed') {
        setErrorMsg(`Failed to send email: ${res.info || 'Unknown SMTP error'}`);
      } else {
        setStatusMsg(
          res.status === 'sent'
            ? `Email delivered to ${res.recipientEmail}!`
            : `Reminder preview generated for ${res.pendingCount} pending task(s) (see history below).`
        );
      }
      await loadEmailData();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoadingTest(false);
    }
  }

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
                If any task for today is still pending at 11:00 PM, an email
                listing all pending tasks is automatically sent to{' '}
                <code>{user.email}</code>.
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

          <div className="email-actions-bar">
            <button
              type="button"
              className="primary-btn"
              onClick={handleSendTest}
              disabled={loadingTest}
            >
              <Send size={15} />
              <span>
                {loadingTest
                  ? 'Sending...'
                  : "Send Test Reminder for Today's Pending Tasks"}
              </span>
            </button>
          </div>

          {statusMsg && <div className="form-success">{statusMsg}</div>}
          {errorMsg && <div className="form-error">{errorMsg}</div>}

          <div className="email-logs-section">
            <h3>Reminder History</h3>
            {logs.length === 0 ? (
              <p className="muted-empty">
                No reminder emails triggered yet. Click &ldquo;Send Test
                Reminder&rdquo; above if you have pending tasks today.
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
