import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../api';
import { useAuth } from '../context/AuthContext';

export default function AuthPage() {
  const { saveSession } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('customer');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.title = `${mode === 'login' ? 'Login' : 'Register'} | CartCraft`;
  }, [mode]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);

    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body = mode === 'login' ? { email, password } : { name, email, password, role };
      const data = await apiFetch(endpoint, { method: 'POST', body });
      saveSession(data.token, data.user);
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="card" style={{ maxWidth: 460, margin: '0 auto' }}>
      <h1>{mode === 'login' ? 'Sign in' : 'Create account'}</h1>

      <div className="row-inline" style={{ marginBottom: '1rem' }}>
        <button
          type="button"
          className={mode === 'login' ? 'primary' : ''}
          onClick={() => {
            setMode('login');
            setError('');
          }}
        >
          Sign in
        </button>
        <button
          type="button"
          className={mode === 'register' ? 'primary' : ''}
          onClick={() => {
            setMode('register');
            setError('');
          }}
        >
          Register
        </button>
      </div>

      {error && (
        <div className="notice error" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} method="POST">
        {mode === 'register' && (
          <div className="field">
            <label htmlFor="auth-name">Full name</label>
            <input
              id="auth-name"
              name="name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
        )}

        <div className="field">
          <label htmlFor="auth-email">Email</label>
          <input
            id="auth-email"
            name="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <div className="field">
          <label htmlFor="auth-password">Password</label>
          <input
            id="auth-password"
            name="password"
            type="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        {mode === 'register' && (
          <fieldset className="role-group">
            <legend>Account role</legend>
            <div className="radio-row">
              <label className="radio-option" htmlFor="role-customer">
                <input
                  id="role-customer"
                  type="radio"
                  name="role"
                  value="customer"
                  checked={role === 'customer'}
                  onChange={() => setRole('customer')}
                />
                <span>Customer</span>
              </label>
              <label className="radio-option" htmlFor="role-admin">
                <input
                  id="role-admin"
                  type="radio"
                  name="role"
                  value="admin"
                  checked={role === 'admin'}
                  onChange={() => setRole('admin')}
                />
                <span>Admin</span>
              </label>
            </div>
          </fieldset>
        )}

        <button type="submit" className="primary" disabled={submitting}>
          {submitting
            ? 'Please wait...'
            : mode === 'login'
              ? 'Sign in'
              : 'Register'}
        </button>
      </form>

      <p className="muted" style={{ marginTop: '1rem', marginBottom: 0 }}>
        Seeded accounts: <code>customer@cartcraft.test</code> / <code>customer123</code> and{' '}
        <code>admin@cartcraft.test</code> / <code>admin123</code>
      </p>
    </div>
  );
}
