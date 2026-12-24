'use client';

import { useState } from 'react';
import { Printer, Lock } from 'lucide-react';
import { supabase } from '@/lib/supabase';

export default function AuthGate({ onAuthenticated }: { onAuthenticated: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    setLoading(false);
    if (error) {
      setErrorMsg(error.message);
      return;
    }

    onAuthenticated();
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
      <form
        onSubmit={handleLogin}
        className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-7 space-y-5 shadow-2xl"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500 text-slate-950">
            <Printer className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">DK Print ERP Login</h1>
            <p className="text-xs text-slate-400">SyntaxCore Technology • Staff Portal</p>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-lg border border-red-700 bg-red-950/60 px-3 py-2 text-xs text-red-200">
            {errorMsg}
          </div>
        )}

        <div className="space-y-3 text-sm">
          <div>
            <label className="text-xs text-slate-400">Staff Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@dkprint.lk"
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2.5 text-white"
            />
          </div>

          <div>
            <label className="text-xs text-slate-400">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2.5 text-white"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-2.5 text-sm disabled:opacity-50"
        >
          <Lock className="h-4 w-4" />
          {loading ? 'Signing in...' : 'Sign In'}
        </button>
      </form>
    </div>
  );
}