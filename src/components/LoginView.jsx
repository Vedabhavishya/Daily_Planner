import React, { useState } from 'react';
import { Flame, ArrowRight, Mail, User, Sparkles } from 'lucide-react';
import { api } from '../api';

export default function LoginView({ onSuccess }) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [needsName, setNeedsName] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Please enter your email address.');
      return;
    }
    if (needsName && !name.trim()) {
      setError('Please enter your name to create your account.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.login(trimmedEmail, needsName ? name.trim() : '');
      if (res.status === 'needs_name') {
        setNeedsName(true);
      } else if (res.user) {
        onSuccess(res.user, res.today);
      }
    } catch (err) {
      setError(err.message || 'Unable to sign in. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function handleEmailChange(val) {
    setEmail(val);
    if (needsName) {
      setNeedsName(false);
      setName('');
    }
    if (error) setError('');
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-brand">
          <div className="brand-badge">
            <Flame size={26} />
          </div>
          <div>
            <h1 className="login-title">DaySpark</h1>
            <p className="login-subtitle">Plan daily goals. Build unstoppable streaks.</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          <div className="field-group">
            <label htmlFor="login-email" className="field-label">
              Email Address
            </label>
            <div className="input-with-icon">
              <Mail size={18} className="input-icon" />
              <input
                id="login-email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => handleEmailChange(e.target.value)}
                autoFocus
                required
                className="text-input"
              />
            </div>
          </div>

          {needsName && (
            <div className="field-group slide-in">
              <div className="new-user-banner">
                <Sparkles size={16} />
                <span>New here! Enter your name to set up your tracker.</span>
              </div>
              <label htmlFor="login-name" className="field-label">
                Your Name
              </label>
              <div className="input-with-icon">
                <User size={18} className="input-icon" />
                <input
                  id="login-name"
                  type="text"
                  placeholder="Alex Johnson"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoFocus
                  required
                  className="text-input"
                />
              </div>
            </div>
          )}

          {error && <div className="form-error">{error}</div>}

          <button type="submit" disabled={loading} className="primary-btn full-width">
            <span>
              {loading
                ? 'Please wait...'
                : needsName
                ? 'Create Account & Start'
                : 'Continue with Email'}
            </span>
            <ArrowRight size={18} />
          </button>
        </form>
      </div>
    </div>
  );
}
