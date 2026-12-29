import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent } from 'react';
import { ArrowLeft, KeyRound, Lock, Mail, ShieldCheck } from 'lucide-react';
import {
  api,
  setAdminToken,
  setCustomerToken,
  type CustomerAccountPayload,
} from '../utils/api';
import type { AdminSession, RoutePath } from '../types';
import { OvaiiSpinner } from './OvaiiSpinner';

/* ==================== PRIMARY EMAIL OTP CUSTOMER AUTH GATE ==================== */

interface CustomerAuthGateProps {
  savedCount: number;
  enableEmailOtp?: boolean;
  onSignIn: (payload: CustomerAccountPayload) => void;
  onNavigate: (route: RoutePath) => void;
}

export function CustomerAuthGate({
  savedCount,
  enableEmailOtp = true,
  onSignIn,
  onNavigate,
}: CustomerAuthGateProps) {
  const [authMethod, setAuthMethod] = useState<'otp' | 'password'>(
    enableEmailOtp ? 'otp' : 'password'
  );
  useEffect(() => {
    if (!enableEmailOtp) setAuthMethod('password');
  }, [enableEmailOtp]);
  const [otpStep, setOtpStep] = useState<'email' | 'code'>('email');
  const [requiresName, setRequiresName] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [password, setPassword] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const lastAutoAttemptRef = useRef<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const handleRequestOtp = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.requestCustomerOtp({ email: cleanEmail });
      setRequiresName(res.requiresName);
      setCooldown(res.cooldownSeconds || 45);
      lastAutoAttemptRef.current = null;
      setOtpCode('');
      setOtpStep('code');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  const verifyOtpValue = async (rawCode: string, isAuto = false) => {
    if (submitting) return;
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = rawCode.replace(/\D/g, '').slice(0, 6);
    if (!/^\d{6}$/.test(cleanCode)) {
      if (!isAuto) setError('Enter the 6-digit verification code sent to your email.');
      return;
    }
    if (requiresName && !name.trim()) {
      setError('Please enter your full name to finish creating your account.');
      nameInputRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.verifyCustomerOtp({
        email: cleanEmail,
        code: cleanCode,
        name: requiresName ? name.trim() : undefined,
      });
      setCustomerToken(res.token);
      onSignIn(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    await verifyOtpValue(otpCode, false);
  };

  const handleOtpChange = (rawValue: string) => {
    const digits = rawValue.replace(/\D/g, '').slice(0, 6);
    setOtpCode(digits);
    if (digits.length < 6) {
      lastAutoAttemptRef.current = null;
      return;
    }
    if (digits.length === 6 && lastAutoAttemptRef.current !== digits) {
      lastAutoAttemptRef.current = digits;
      void verifyOtpValue(digits, true);
    }
  };

  const handleOtpPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pastedText = e.clipboardData.getData('text') || '';
    const match6 = pastedText.match(/\b(\d{6})\b/);
    const digits = (match6 ? match6[1] : pastedText.replace(/\D/g, '')).slice(0, 6);
    if (!digits) return;
    e.preventDefault();
    setOtpCode(digits);
    if (digits.length === 6 && lastAutoAttemptRef.current !== digits) {
      lastAutoAttemptRef.current = digits;
      void verifyOtpValue(digits, true);
    }
  };

  const handleBackupPasswordLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Enter your backup password.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.loginCustomer({ email: cleanEmail, password });
      setCustomerToken(res.token);
      onSignIn(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in with backup password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[#f4f4f4] min-h-screen py-12 sm:py-16 px-4">
      <div className="max-w-md mx-auto bg-white border border-neutral-200 p-7 sm:p-9 space-y-6">
        <div className="text-center space-y-1.5">
          <p className="text-3xl font-extrabold tracking-[-0.07em] text-neutral-950 leading-none">
            ovaii
          </p>
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#018849] pt-2">
            Customer Account
          </p>
          <h1 className="text-xl font-extrabold text-neutral-950">
            {authMethod === 'password'
              ? enableEmailOtp
                ? 'Sign in with backup password'
                : 'Sign in with password'
              : otpStep === 'code'
                ? 'Enter your verification code'
                : 'Sign in or join OVAII'}
          </h1>
          <p className="text-xs text-neutral-500">
            {authMethod === 'password'
              ? enableEmailOtp
                ? 'Optional sign-in for accounts that have set a backup password.'
                : 'Enter your account email and password to continue.'
              : otpStep === 'code'
                ? `We emailed a 6-digit one-time code to ${email.trim().toLowerCase()}.`
                : `Enter your email to receive a one-time code and access your ${savedCount} saved ${
                    savedCount === 1 ? 'item' : 'items'
                  }.`}
          </p>
        </div>

        {authMethod === 'otp' && otpStep === 'email' && (
          <form onSubmit={handleRequestOtp} className="space-y-4">
            <label className="block">
              <span className="text-xs font-bold uppercase text-neutral-700">Email address</span>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1 w-full h-11 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-950"
              />
            </label>

            {error && (
              <p className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 bg-[#018849] hover:bg-[#006d3a] disabled:opacity-80 text-white text-xs font-extrabold uppercase tracking-[0.06em] transition-colors inline-flex items-center justify-center gap-2"
            >
              {submitting ? <OvaiiSpinner size="xs" tone="light" /> : <Mail className="w-4 h-4" />}
              {submitting ? 'Sending code' : 'Continue with Email'}
            </button>
          </form>
        )}

        {authMethod === 'otp' && otpStep === 'code' && (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="flex items-center justify-between text-xs bg-neutral-50 border border-neutral-200 px-3 py-2">
              <span className="font-semibold text-neutral-800 truncate">{email.trim().toLowerCase()}</span>
              <button
                type="button"
                onClick={() => {
                  setOtpStep('email');
                  setOtpCode('');
                  lastAutoAttemptRef.current = null;
                  setError(null);
                }}
                className="inline-flex items-center gap-1 font-bold text-neutral-950 underline underline-offset-2 shrink-0 ml-2"
              >
                <ArrowLeft className="w-3 h-3" />
                Change
              </button>
            </div>

            {requiresName && (
              <label className="block">
                <span className="text-xs font-bold uppercase text-neutral-700">Your full name</span>
                <input
                  ref={nameInputRef}
                  required
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your name"
                  className="mt-1 w-full h-11 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-950"
                />
              </label>
            )}

            <label className="block">
              <span className="text-xs font-bold uppercase text-neutral-700">6-digit code</span>
              <input
                required
                autoFocus={!requiresName}
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otpCode}
                onChange={(e) => handleOtpChange(e.target.value)}
                onPaste={handleOtpPaste}
                placeholder="000000"
                className="mt-1 w-full h-12 px-3 border border-neutral-300 text-center font-mono text-xl font-extrabold tracking-[0.35em] focus:outline-none focus:border-neutral-950"
              />
              <span className="block text-[11px] text-neutral-500 mt-1.5 text-center">
                Paste your 6-digit code to verify automatically
              </span>
            </label>

            {error && (
              <p className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 bg-[#018849] hover:bg-[#006d3a] disabled:opacity-80 text-white text-xs font-extrabold uppercase tracking-[0.06em] transition-colors inline-flex items-center justify-center gap-2"
            >
              {submitting ? <OvaiiSpinner size="xs" tone="light" /> : <ShieldCheck className="w-4 h-4" />}
              {submitting ? 'Verifying' : 'Verify & Continue'}
            </button>

            <div className="text-center">
              <button
                type="button"
                disabled={cooldown > 0 || submitting}
                onClick={() => handleRequestOtp()}
                className="text-xs font-semibold text-neutral-600 hover:text-neutral-950 disabled:text-neutral-400 underline underline-offset-4"
              >
                {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend verification code'}
              </button>
            </div>
          </form>
        )}

        {authMethod === 'password' && (
          <form onSubmit={handleBackupPasswordLogin} className="space-y-4">
            <label className="block">
              <span className="text-xs font-bold uppercase text-neutral-700">Email address</span>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1 w-full h-11 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-950"
              />
            </label>

            <label className="block">
              <span className="text-xs font-bold uppercase text-neutral-700">Backup password</span>
              <input
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your backup password"
                className="mt-1 w-full h-11 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-950"
              />
            </label>

            {error && (
              <p className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 bg-neutral-950 hover:bg-neutral-800 disabled:opacity-80 text-white text-xs font-extrabold uppercase tracking-[0.06em] transition-colors inline-flex items-center justify-center gap-2"
            >
              {submitting ? <OvaiiSpinner size="xs" tone="light" /> : <KeyRound className="w-4 h-4" />}
              {submitting ? 'Signing in' : 'Sign In'}
            </button>
          </form>
        )}

        <div className="pt-4 border-t border-neutral-200 space-y-3 text-center">
          {enableEmailOtp && (
            <button
              type="button"
              onClick={() => {
                setAuthMethod((m) => (m === 'otp' ? 'password' : 'otp'));
                setError(null);
              }}
              className="text-xs font-semibold text-neutral-700 hover:text-neutral-950 underline underline-offset-4"
            >
              {authMethod === 'otp'
                ? 'Have a backup password? Sign in with password'
                : 'Use email verification code (OTP) instead'}
            </button>
          )}

          <div className="flex items-center justify-center gap-4 text-[11px] text-neutral-500 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('track')}
              className="underline underline-offset-4 hover:text-neutral-950"
            >
              Track order as guest
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="underline underline-offset-4 hover:text-neutral-950"
            >
              Continue shopping
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ==================== REAL SERVER ADMIN PORTAL AUTH GATE ==================== */

interface AdminAuthGateProps {
  onSignIn: (session: AdminSession) => void;
  onNavigate: (route: RoutePath) => void;
}

export function AdminAuthGate({ onSignIn, onNavigate }: AdminAuthGateProps) {
  const [statusLoading, setStatusLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [passcodeConfigured, setPasscodeConfigured] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getAdminAuthStatus()
      .then((res) => {
        if (!active) return;
        setNeedsSetup(res.needsSetup);
        setPasscodeConfigured(res.passcodeConfigured);
      })
      .catch(() => {
        if (!active) return;
        setError('Unable to reach server authentication service.');
      })
      .finally(() => {
        if (active) setStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail.includes('@')) {
      setError('Enter a valid staff email address.');
      return;
    }

    setSubmitting(true);
    try {
      if (needsSetup) {
        if (!name.trim() || password.length < 8) {
          setError('Provide admin name and a password of at least 8 characters.');
          setSubmitting(false);
          return;
        }
        const claimed = await api.claimAdminOwner({
          name: name.trim(),
          email: cleanEmail,
          password,
        });
        setAdminToken(claimed.token);
        onSignIn(claimed.session);
      } else {
        const res = await api.loginAdmin({ email: cleanEmail, password });
        setAdminToken(res.token);
        onSignIn(res.session);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[#121212] min-h-screen py-14 sm:py-20 px-4 flex items-center justify-center">
      {statusLoading ? (
        <div className="flex items-center justify-center bg-transparent">
          <OvaiiSpinner size="lg" tone="light" />
        </div>
      ) : (
        <div className="max-w-md w-full bg-white border border-neutral-200 p-7 sm:p-9 space-y-6">
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-full bg-neutral-950 text-white flex items-center justify-center mx-auto">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <p className="text-2xl font-extrabold tracking-[-0.07em] text-neutral-950 leading-none pt-1">
                ovaii
              </p>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-neutral-500">
                Admin Portal · Staff Only
              </p>
              <h1 className="text-lg font-extrabold text-neutral-950 pt-1">
                {needsSetup ? 'First-Run Admin Setup' : 'Sign in to Admin Dashboard'}
              </h1>
              <p className="text-xs text-neutral-500">
                {needsSetup
                  ? 'Create your initial Admin account to manage OVAII.'
                  : passcodeConfigured
                    ? 'Sign in with your staff email and admin passcode.'
                    : 'Sign in with your authorized staff email and password.'}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
            {needsSetup && (
              <label className="block">
                <span className="text-xs font-bold uppercase text-neutral-700">Admin full name</span>
                <input
                  required
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full Name"
                  className="mt-1 w-full h-11 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-950"
                />
              </label>
            )}

            <label className="block">
              <span className="text-xs font-bold uppercase text-neutral-700">Staff email</span>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@yourdomain.com"
                className="mt-1 w-full h-11 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-950"
              />
            </label>

            <label className="block">
              <span className="text-xs font-bold uppercase text-neutral-700">
                {needsSetup
                  ? 'Create Admin password (min 8 chars)'
                  : passcodeConfigured
                    ? 'Admin passcode'
                    : 'Admin password'}
              </span>
              <input
                required
                type="password"
                minLength={needsSetup ? 8 : 4}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={needsSetup ? 'At least 8 characters' : 'Enter password'}
                className="mt-1 w-full h-11 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-950"
              />
            </label>

            {error && (
              <p className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 bg-neutral-950 hover:bg-neutral-800 disabled:opacity-80 text-white text-xs font-extrabold uppercase tracking-[0.06em] inline-flex items-center justify-center gap-2 transition-colors"
            >
              {submitting ? (
                <OvaiiSpinner size="xs" tone="light" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
              {submitting
                ? 'Signing in'
                : needsSetup
                  ? 'Create Admin Account'
                  : 'Unlock Admin Dashboard'}
            </button>
          </form>

          <div className="pt-4 border-t border-neutral-200 text-center">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="text-[11px] text-neutral-500 underline underline-offset-4 hover:text-neutral-950 pt-1"
            >
              Return to storefront
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
