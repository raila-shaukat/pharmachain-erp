import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Boxes, Cross, Eye, EyeOff, Lock, Mail, Receipt, ShieldCheck, Pill } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { extractApiError, getApiBaseUrl } from '../../services/api';
import { authService } from '../../services/authService';

export const LoginPage: React.FC = () => {
  const { login, isAuthenticated, sessionExpiredNotice, clearSessionNotice } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dbStatus, setDbStatus] = useState<'checking' | 'connected' | 'unreachable'>('checking');

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/dashboard', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  useEffect(() => {
    let active = true;
    authService
      .checkDatabaseHealth()
      .then((res) => {
        if (active) setDbStatus(res.ok ? 'connected' : 'unreachable');
      })
      .catch(() => {
        if (active) setDbStatus('unreachable');
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    clearSessionNotice();

    if (!email.trim() || !password) {
      setError('Email and password are required.');
      return;
    }

    setSubmitting(true);
    try {
      await login(email, password);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(extractApiError(err, 'Invalid credentials or account temporarily locked.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-[#f3faf6] lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-600 p-10 text-white lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-emerald-700">
            <Cross className="h-6 w-6" strokeWidth={3} />
          </div>
          <span className="text-xl font-bold tracking-tight">PharmaChain</span>
        </div>
        <div>
          <h2 className="text-3xl font-bold leading-tight">One system to run every pharmacy branch.</h2>
          <p className="mt-3 max-w-md text-emerald-50/90">
            PharmaChain helps your pharmacies keep track of medicines, stock, sales, suppliers and money - all in one
            safe place, branch by branch.
          </p>
          <ul className="mt-8 space-y-4 text-sm">
            <li className="flex items-center gap-3"><Pill className="h-5 w-5 shrink-0" /> Medicines &amp; stock with expiry alerts</li>
            <li className="flex items-center gap-3"><Receipt className="h-5 w-5 shrink-0" /> Quick billing (POS) with printable receipts</li>
            <li className="flex items-center gap-3"><Boxes className="h-5 w-5 shrink-0" /> Purchase orders &amp; stock transfers between branches</li>
            <li className="flex items-center gap-3"><ShieldCheck className="h-5 w-5 shrink-0" /> Every action is recorded in a secure activity log</li>
          </ul>
        </div>
        <p className="text-xs text-emerald-50/80">Green = healthy &middot; Amber = needs attention soon &middot; Red = urgent</p>
      </div>

      <div className="flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-emerald-100 bg-white p-8 shadow-sm">
        <div className="mb-6">
          <div className="mb-3 flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <Cross className="h-5 w-5" strokeWidth={3} />
            </div>
            <span className="text-lg font-bold tracking-tight text-slate-900">PharmaChain</span>
          </div>
          <h1 className="text-xl font-semibold text-slate-900">Welcome back</h1>
          <p className="mt-1 text-sm text-slate-500">
            Sign in with the email and password given to you by your pharmacy administrator.
          </p>
        </div>

        {sessionExpiredNotice && (
          <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{sessionExpiredNotice}</span>
          </div>
        )}

        {error && (
          <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-slate-700">
              Email address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@pharmacychain.com"
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>
          </div>

          <div>
            <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-slate-700">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500">
          <span title={getApiBaseUrl() || 'Same server'}>System status</span>
          <span
            className={`font-medium ${
              dbStatus === 'connected'
                ? 'text-emerald-700'
                : dbStatus === 'unreachable'
                ? 'text-red-700'
                : 'text-slate-600'
            }`}
          >
            {dbStatus === 'checking'
              ? 'Checking...'
              : dbStatus === 'connected'
              ? 'Connected and ready'
              : 'Server not reachable'}
          </span>
        </div>
      </div>
      </div>
    </div>
  );
};
