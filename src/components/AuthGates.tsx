import { useState, type FormEvent } from 'react';
import { Lock, ShieldCheck, User } from 'lucide-react';
import type { AdminSession, RoutePath, TeamMember } from '../types';

/* ==================== SEPARATED CUSTOMER AUTH GATE ==================== */

interface CustomerAuthGateProps {
  defaultEmail?: string;
  defaultName?: string;
  savedCount: number;
  onSignIn: (info: { name: string; email: string }) => void;
  onNavigate: (route: RoutePath) => void;
}

export function CustomerAuthGate({
  defaultEmail = 'alex@ovaii.com',
  defaultName = 'Alex Morgan',
  savedCount,
  onSignIn,
  onNavigate,
}: CustomerAuthGateProps) {
  const [mode, setMode] = useState<'signin' | 'join'>('signin');
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim().includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 4) {
      setError('Password must be at least 4 characters.');
      return;
    }
    onSignIn({
      name: mode === 'join' ? (name.trim() || 'OVAII Member') : (defaultName || email.split('@')[0]),
      email: email.trim().toLowerCase(),
    });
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
            {mode === 'signin' ? 'Sign in to your account' : 'Create your OVAII account'}
          </h1>
          <p className="text-xs text-neutral-500">
            Track orders, manage addresses, and sync your {savedCount} saved{' '}
            {savedCount === 1 ? 'item' : 'items'}.
          </p>
        </div>

        {/* Mode Switch */}
        <div className="grid grid-cols-2 border border-neutral-200">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setError(null);
            }}
            className={`h-10 text-xs font-extrabold uppercase tracking-[0.06em] transition-colors ${
              mode === 'signin'
                ? 'bg-neutral-950 text-white'
                : 'bg-white text-neutral-600 hover:bg-neutral-50'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('join');
              setError(null);
            }}
            className={`h-10 text-xs font-extrabold uppercase tracking-[0.06em] border-l border-neutral-200 transition-colors ${
              mode === 'join'
                ? 'bg-neutral-950 text-white'
                : 'bg-white text-neutral-600 hover:bg-neutral-50'
            }`}
          >
            Join
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'join' && (
            <label className="block">
              <span className="text-xs font-bold uppercase text-neutral-700">Full name</span>
              <input
                required
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Morgan"
                className="mt-1 w-full h-11 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-950"
              />
            </label>
          )}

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
            <span className="text-xs font-bold uppercase text-neutral-700">Password</span>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="mt-1 w-full h-11 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-950"
            />
          </label>

          {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}

          <button
            type="submit"
            className="w-full h-11 bg-[#018849] hover:bg-[#006d3a] text-white text-xs font-extrabold uppercase tracking-[0.06em] transition-colors inline-flex items-center justify-center gap-2"
          >
            <User className="w-4 h-4" />
            {mode === 'signin' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="pt-4 border-t border-neutral-200 space-y-2.5 text-center">
          <button
            type="button"
            onClick={() => onSignIn({ name: defaultName, email: defaultEmail })}
            className="w-full h-9 border border-neutral-300 hover:border-neutral-950 text-xs font-bold text-neutral-800"
          >
            Quick sign in as {defaultName}
          </button>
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

/* ==================== SEPARATED ADMIN PORTAL AUTH GATE ==================== */

interface AdminAuthGateProps {
  team: TeamMember[];
  onSignIn: (session: AdminSession) => void;
  onNavigate: (route: RoutePath) => void;
}

const DEMO_ADMIN_PASSWORD = 'admin';

export function AdminAuthGate({ team, onSignIn, onNavigate }: AdminAuthGateProps) {
  const [email, setEmail] = useState(team[0]?.email ?? 'clara@ovaii.com');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanEmail = email.trim().toLowerCase();
    const member = team.find((m) => m.email.toLowerCase() === cleanEmail);

    if (!member) {
      setError('No active admin or team account matches this email. Customer accounts cannot access Admin.');
      return;
    }
    if (member.status === 'Suspended') {
      setError('This team account is suspended. Contact the store Owner.');
      return;
    }
    if (password.trim().length < 4) {
      setError('Please enter your admin password (use at least 4 characters).');
      return;
    }

    onSignIn({
      email: member.email,
      name: member.name,
      role: member.role,
    });
  };

  return (
    <div className="bg-[#121212] min-h-screen py-14 sm:py-20 px-4 flex items-center justify-center">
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
            Sign in to Admin Dashboard
          </h1>
          <p className="text-xs text-neutral-500">
            This portal is strictly separated from customer accounts. Use an authorized team email.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block">
            <span className="text-xs font-bold uppercase text-neutral-700">Staff email</span>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="clara@ovaii.com"
              className="mt-1 w-full h-11 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-950"
            />
          </label>

          <label className="block">
            <span className="text-xs font-bold uppercase text-neutral-700">Admin password</span>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter admin password"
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
            className="w-full h-11 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-extrabold uppercase tracking-[0.06em] inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Lock className="w-4 h-4" />
            Unlock Admin Dashboard
          </button>
        </form>

        <div className="pt-4 border-t border-neutral-200 space-y-2.5 text-center">
          <p className="text-[11px] text-neutral-500">
            Authorized staff demo: <span className="font-semibold text-neutral-800">{team[0]?.email ?? 'clara@ovaii.com'}</span> ({team[0]?.role ?? 'Owner'})
          </p>
          <button
            type="button"
            onClick={() => {
              const owner = team.find((m) => m.status === 'Active') ?? {
                email: 'clara@ovaii.com',
                name: 'Clara Bennett',
                role: 'Owner' as const,
              };
              setPassword(DEMO_ADMIN_PASSWORD);
              onSignIn({ email: owner.email, name: owner.name, role: owner.role });
            }}
            className="w-full h-9 border border-neutral-300 hover:border-neutral-950 text-xs font-bold text-neutral-800"
          >
            Demo Staff Login ({team[0]?.role ?? 'Owner'})
          </button>
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="text-[11px] text-neutral-500 underline underline-offset-4 hover:text-neutral-950 pt-1"
          >
            Return to storefront
          </button>
        </div>
      </div>
    </div>
  );
}
