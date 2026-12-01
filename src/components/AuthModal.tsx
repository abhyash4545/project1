import React, { useEffect, useRef, useState } from 'react';
import { X, ShieldCheck, Lock, Eye, EyeOff, ArrowRight, Sparkles, Users } from 'lucide-react';
import { apiFetch, ApiError, setAuthToken } from '../lib/api';
import { DEMO_GUEST_USER } from '../lib/demoSimulation';
import type { AuthStatusResponse, SessionUser } from '../types';

interface AuthModalProps {
  isOpen: boolean;
  authStatus: AuthStatusResponse;
  onClose: () => void;
  onAuthenticated: (user: SessionUser) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  authStatus = { adminClaimed: true, passcodeConfigured: false, user: null },
  onClose,
  onAuthenticated,
}) => {
  const needsClaim = !authStatus.adminClaimed && !authStatus.passcodeConfigured;
  const [mode, setMode] = useState<'login' | 'claim' | 'demo'>(needsClaim ? 'claim' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    panelRef.current?.focus();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activateDemoMode = () => {
    setAuthToken(null);
    onAuthenticated(DEMO_GUEST_USER);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'demo') {
      activateDemoMode();
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'claim') {
        const res = await apiFetch<{ token: string; user: SessionUser }>('/auth/claim-admin', {
          method: 'POST',
          body: JSON.stringify({ name, email, password }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
        onClose();
      } else {
        const res = await apiFetch<{ token: string; user: SessionUser }>('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
        onClose();
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.details?.join(' · ') || err.message);
      } else {
        setError('Authentication failed. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="my-auto w-full max-w-md rounded-2xl border border-emerald-950/15 dark:border-emerald-200/15 bg-white dark:bg-[#091815] shadow-2xl overflow-hidden focus:outline-none"
      >
        {/* Top Workspace Header Strip */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 px-6 py-4">
          <div className="flex items-center gap-2 text-xs font-mono text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>MADHYA PRADESH WORKSPACE · SECURE ACCESS</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white focus-visible:outline-2 focus-visible:outline-emerald-500"
            aria-label="Close sign-in dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 py-6 space-y-5">
          <div>
            <h2 id="auth-modal-title" className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {mode === 'claim' ? 'Claim Nodal Admin' : mode === 'demo' ? 'Explore Sandbox' : 'Welcome back'}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {mode === 'claim'
                ? 'Register the initial PSMD Admin account to review clusters, log feedback, and track interventions.'
                : mode === 'demo'
                  ? 'Preview the bilingual grievance analyzer using simulated sample records without backend writes.'
                  : 'Sign in cleanly as a Pilot Officer or switch to Demo Mode to explore.'}
            </p>
          </div>

          {/* Segmented Mode Selector (WhatsApp/Reference-Inspired Rounded Control) */}
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#06110e] p-1">
            <button
              type="button"
              aria-pressed={mode === 'login'}
              onClick={() => {
                setError(null);
                setMode('login');
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                mode === 'login'
                  ? 'bg-[#1F7A4D] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              aria-pressed={mode === 'claim'}
              onClick={() => {
                setError(null);
                setMode('claim');
              }}
              disabled={!needsClaim}
              title={needsClaim ? 'First-run admin claim' : 'Admin already claimed'}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                mode === 'claim'
                  ? 'bg-[#1F7A4D] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white disabled:opacity-40'
              }`}
            >
              Claim admin
            </button>
            <button
              type="button"
              aria-pressed={mode === 'demo'}
              onClick={() => {
                setError(null);
                setMode('demo');
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                mode === 'demo'
                  ? 'bg-[#1F7A4D] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Easy Demo
            </button>
          </div>

          {error && (
            <div
              className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-200"
              role="alert"
            >
              {error}
            </div>
          )}

          {mode === 'demo' ? (
            <div className="space-y-3">
              <button
                type="button"
                onClick={activateDemoMode}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1F7A4D] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#19663F]"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Enter Demo Sandbox</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Runs read-only analytics and client-side simulated PII redaction &amp; bilingual triage without modifying the pilot database.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'claim' && (
                <div>
                  <label htmlFor="auth-name" className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-200">
                    Officer Full Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., A. Sharma (PSMD Nodal)"
                    className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0e221e] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500 focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-200">
                  Official Email address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="officer@mp.gov.in"
                  className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0e221e] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-200">
                  {authStatus.passcodeConfigured ? 'Passphrase / Pilot Passcode' : 'Passphrase (min 8 chars)'}
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={mode === 'claim' ? 8 : 1}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter officer passphrase"
                    className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0e221e] py-2.5 pl-3.5 pr-20 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  >
                    {showPassword ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                    <span>{showPassword ? 'Hide' : 'Show'}</span>
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1F7A4D] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#19663F] disabled:opacity-50"
              >
                <span>
                  {submitting
                    ? 'Verifying credentials...'
                    : mode === 'claim'
                      ? 'Claim Admin & Sign in'
                      : 'Sign in securely'}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          )}

          {/* Quick Action Preview Buttons Inspired by Reference Screenshot */}
          {mode !== 'demo' && (
            <button
              type="button"
              onClick={activateDemoMode}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/5 px-4 py-2.5 text-xs font-semibold text-amber-700 dark:text-amber-300 transition-colors hover:bg-amber-500/15"
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Easy Demo Mode (Read-Only Preview)</span>
            </button>
          )}

          {/* Privacy and Access Notice Box */}
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
              <Lock className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>Privacy and access</span>
            </div>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Personal names, phone numbers, and Aadhaar IDs are automatically masked before persistence or AI processing. Session tokens stay in memory only.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
