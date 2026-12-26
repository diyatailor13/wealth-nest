import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import WealthNestLogo from '../components/WealthNestLogo.jsx';

export default function LoginPage() {
  const { user, loading, login, signup } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  if (!loading && user) {
    return <Navigate to="/" replace />;
  }

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    setFieldErrors({});
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});
    setSubmitting(true);

    try {
      if (mode === 'login') {
        await login({ email, password });
      } else {
        await signup({ name, email, password });
      }
      navigate('/', { replace: true });
    } catch (err) {
      if (err.fields && Object.keys(err.fields).length > 0) {
        setFieldErrors(err.fields);
      } else {
        setError(err.message || 'Unable to authenticate');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col min-[900px]:flex-row bg-page">
      <section className="bg-primary text-white min-[900px]:w-1/2 p-8 min-[900px]:p-12 flex flex-col justify-between min-h-[260px] min-[900px]:min-h-screen">
        <div>
          <WealthNestLogo />
        </div>

        <div className="my-10 min-[900px]:my-0 max-w-md">
          <h1 className="font-display text-3xl min-[900px]:text-5xl font-bold leading-tight">
            Every family FD, counted once.
          </h1>
          <p className="mt-4 text-white/80 text-base leading-relaxed">
            Individual, joint and company Fixed Deposits in one place, with maturities you
            won&apos;t miss.
          </p>
        </div>

        <p className="text-xs text-white/70">Veradata Technologies · Phase 1</p>
      </section>

      <section className="flex-1 flex items-center justify-center p-6 min-[900px]:p-12">
        <div className="w-full max-w-sm">
          <h2 className="font-display text-2xl font-semibold text-ink">
            {mode === 'login' ? 'Log in' : 'Create an account'}
          </h2>
          <p className="text-sm text-muted mt-1">
            {mode === 'login' ? 'Family Manager account' : 'Set up your family admin account'}
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            {mode === 'signup' && (
              <div>
                <label htmlFor="name" className="block text-xs font-medium text-muted mb-1.5">
                  Full name
                </label>
                <input
                  id="name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Vikram Shah"
                  autoComplete="name"
                  className="w-full min-h-[44px] px-3.5 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                />
                {fieldErrors.name && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.name}</p>
                )}
              </div>
            )}

            <div>
              <label htmlFor="email" className="block text-xs font-medium text-muted mb-1.5">
                Email
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                className="w-full min-h-[44px] px-3.5 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              />
              {fieldErrors.email && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.email}</p>
              )}
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-medium text-muted mb-1.5">
                Password
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                className="w-full min-h-[44px] px-3.5 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              />
              {fieldErrors.password && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.password}</p>
              )}
            </div>

            {error && (
              <div
                role="alert"
                className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-[var(--radius-control)]"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] bg-primary hover:bg-[#0B4A3E] text-white font-medium text-sm rounded-[var(--radius-control)] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting
                ? mode === 'login'
                  ? 'Logging in...'
                  : 'Creating account...'
                : mode === 'login'
                  ? 'Log in'
                  : 'Create account'}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-muted">
            {mode === 'login' ? (
              <>
                New family?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="text-primary underline underline-offset-2 font-medium cursor-pointer"
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="text-primary underline underline-offset-2 font-medium cursor-pointer"
                >
                  Log in
                </button>
              </>
            )}
          </p>
        </div>
      </section>
    </div>
  );
}
