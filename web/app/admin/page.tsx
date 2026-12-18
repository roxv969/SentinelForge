'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Download,
  Lock,
  LogOut,
  Pause,
  Play,
  Plus,
  Shield,
  Square,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';

interface SessionRow {
  id: string;
  name: string;
  difficulty: 'easy' | 'medium' | 'hard' | 'fitcom';
  session_code: string;
  status: 'draft' | 'running' | 'paused' | 'stopped';
  started_at: string | null;
  stopped_at: string | null;
  duration_minutes: number | null;
  created_at: string;
}

interface ParticipantRow {
  id: string;
  name: string;
  vm_id: string | null;
  score: number;
  status: 'active' | 'disqualified' | 'finished';
  last_seen: string | null;
  sessions?: { name: string; session_code: string } | null;
}

interface EventLogRow {
  id: string;
  actor: string;
  action: string;
  target: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export default function AdminPage() {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [participants, setParticipants] = useState<ParticipantRow[]>([]);
  const [logs, setLogs] = useState<EventLogRow[]>([]);

  const [newName, setNewName] = useState('');
  const [newDifficulty, setNewDifficulty] = useState<
    'easy' | 'medium' | 'hard' | 'fitcom'
  >('medium');
  const [newDuration, setNewDuration] = useState(60);
  const [newCode, setNewCode] = useState('');

  const checkAuth = useCallback(async () => {
    const res = await fetch('/api/admin/login', { cache: 'no-store' });
    const data = await res.json();
    setAuthenticated(Boolean(data.authenticated));
  }, []);

  const fetchAll = useCallback(async () => {
    const [sRes, pRes, lRes] = await Promise.all([
      fetch('/api/admin/sessions', { cache: 'no-store' }),
      fetch('/api/admin/participants', { cache: 'no-store' }),
      fetch('/api/admin/logs', { cache: 'no-store' }),
    ]);

    if (sRes.status === 401) {
      setAuthenticated(false);
      return;
    }

    if (sRes.ok) {
      const sData = await sRes.json();
      setSessions(sData.sessions || []);
    }
    if (pRes.ok) {
      const pData = await pRes.json();
      setParticipants(pData.participants || []);
    }
    if (lRes.ok) {
      const lData = await lRes.json();
      setLogs(lData.logs || []);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    if (!authenticated) return;
    fetchAll();
    const timer = setInterval(fetchAll, 3000);
    return () => clearInterval(timer);
  }, [authenticated, fetchAll]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    if (res.ok) {
      setPassword('');
      setAuthenticated(true);
    } else {
      const data = await res.json().catch(() => ({}));
      setLoginError(data.error || 'Authentication failed');
    }
  };

  const handleLogout = async () => {
    await fetch('/api/admin/login', { method: 'DELETE' });
    setAuthenticated(false);
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const res = await fetch('/api/admin/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newName,
        difficulty: newDifficulty,
        duration_minutes: newDuration,
        session_code: newCode || undefined,
      }),
    });
    if (res.ok) {
      setNewName('');
      setNewCode('');
      fetchAll();
    }
  };

  const handleSessionAction = async (
    id: string,
    action: 'start' | 'pause' | 'stop'
  ) => {
    await fetch('/api/admin/sessions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, action }),
    });
    fetchAll();
  };

  const handleParticipantAction = async (
    id: string,
    action: 'disqualify' | 'requalify'
  ) => {
    await fetch('/api/admin/participants', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, action }),
    });
    fetchAll();
  };

  const handleRemoveParticipant = async (id: string) => {
    await fetch(`/api/admin/participants?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    fetchAll();
  };

  if (authenticated === null) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-400">
        Checking session...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
        <div className="w-full max-w-sm rounded-xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/30">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white">Admin Console</h1>
              <p className="text-xs text-slate-400">SentinelForge Control</p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Admin Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-cyan-500"
                placeholder="Enter password"
              />
            </div>

            {loginError && (
              <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-400 ring-1 ring-red-500/30">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              className="w-full rounded-lg bg-cyan-600 py-2 text-sm font-semibold text-white transition hover:bg-cyan-500"
            >
              Sign In
            </button>
          </form>

          <div className="mt-4 text-center">
            <Link
              href="/"
              className="text-xs text-slate-400 hover:text-slate-200"
            >
              Back to Public Leaderboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <Shield className="h-5 w-5 text-cyan-400" />
            <h1 className="text-lg font-bold text-white">
              SentinelForge Admin
            </h1>
            <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] text-emerald-300 ring-1 ring-emerald-500/30">
              Auto-refresh 3s
            </span>
          </div>

          <div className="flex items-center gap-3">
            <a
              href="/api/admin/export"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </a>
            <Link
              href="/"
              className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              Leaderboard
            </Link>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300 hover:bg-red-500/20"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-8 px-6 py-8">
        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
          <h2 className="mb-4 text-base font-semibold text-white">
            Sessions
          </h2>

          <form
            onSubmit={handleCreateSession}
            className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-5"
          >
            <input
              type="text"
              placeholder="Session name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              required
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-cyan-500 sm:col-span-2"
            />
            <select
              value={newDifficulty}
              onChange={(e) =>
                setNewDifficulty(
                  e.target.value as 'easy' | 'medium' | 'hard' | 'fitcom'
                )
              }
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-cyan-500"
            >
              <option value="easy">Easy (6)</option>
              <option value="medium">Medium (30)</option>
              <option value="hard">Hard (50)</option>
              <option value="fitcom">FITCOM (50)</option>
            </select>
            <div className="flex gap-2">
              <input
                type="number"
                min={5}
                value={newDuration}
                onChange={(e) => setNewDuration(Number(e.target.value))}
                className="w-24 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-cyan-500"
                title="Duration (minutes)"
              />
              <input
                type="text"
                placeholder="Code (auto)"
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm uppercase text-white outline-none focus:border-cyan-500"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-500"
            >
              <Plus className="h-4 w-4" />
              Create
            </button>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
                <tr>
                  <th className="py-2.5 pr-4">Name</th>
                  <th className="py-2.5 pr-4">Code</th>
                  <th className="py-2.5 pr-4">Tier</th>
                  <th className="py-2.5 pr-4">Duration</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {sessions.map((s) => (
                  <tr key={s.id}>
                    <td className="py-3 pr-4 font-medium text-white">
                      {s.name}
                    </td>
                    <td className="py-3 pr-4 font-mono text-cyan-400">
                      {s.session_code}
                    </td>
                    <td className="py-3 pr-4 uppercase text-slate-300">
                      {s.difficulty}
                    </td>
                    <td className="py-3 pr-4 text-slate-300">
                      {s.duration_minutes ?? 60}m
                    </td>
                    <td className="py-3 pr-4">
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-xs uppercase text-slate-200">
                        {s.status}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          onClick={() => handleSessionAction(s.id, 'start')}
                          className="inline-flex items-center gap-1 rounded bg-emerald-600/20 px-2.5 py-1 text-xs text-emerald-300 hover:bg-emerald-600/30"
                        >
                          <Play className="h-3 w-3" /> Start
                        </button>
                        <button
                          onClick={() => handleSessionAction(s.id, 'pause')}
                          className="inline-flex items-center gap-1 rounded bg-amber-600/20 px-2.5 py-1 text-xs text-amber-300 hover:bg-amber-600/30"
                        >
                          <Pause className="h-3 w-3" /> Pause
                        </button>
                        <button
                          onClick={() => handleSessionAction(s.id, 'stop')}
                          className="inline-flex items-center gap-1 rounded bg-rose-600/20 px-2.5 py-1 text-xs text-rose-300 hover:bg-rose-600/30"
                        >
                          <Square className="h-3 w-3" /> Stop
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
          <h2 className="mb-4 text-base font-semibold text-white">
            Participants ({participants.length})
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
                <tr>
                  <th className="py-2.5 pr-4">Name</th>
                  <th className="py-2.5 pr-4">VM ID</th>
                  <th className="py-2.5 pr-4">Score</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 pr-4">Last Seen</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {participants.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 pr-4 font-medium text-white">
                      {p.name}
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-400">
                      {p.vm_id || '—'}
                    </td>
                    <td className="py-3 pr-4 font-mono font-bold text-cyan-400">
                      {p.score}
                    </td>
                    <td className="py-3 pr-4">
                      {p.status === 'disqualified' ? (
                        <span className="rounded bg-red-500/15 px-2 py-0.5 text-xs font-semibold text-red-400">
                          DISQUALIFIED
                        </span>
                      ) : (
                        <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-300">
                          {p.status}
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-400">
                      {p.last_seen
                        ? new Date(p.last_seen).toLocaleTimeString()
                        : '—'}
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        {p.status === 'disqualified' ? (
                          <button
                            onClick={() =>
                              handleParticipantAction(p.id, 'requalify')
                            }
                            className="inline-flex items-center gap-1 rounded bg-emerald-600/20 px-2.5 py-1 text-xs text-emerald-300 hover:bg-emerald-600/30"
                          >
                            <UserCheck className="h-3 w-3" /> Requalify
                          </button>
                        ) : (
                          <button
                            onClick={() =>
                              handleParticipantAction(p.id, 'disqualify')
                            }
                            className="inline-flex items-center gap-1 rounded bg-amber-600/20 px-2.5 py-1 text-xs text-amber-300 hover:bg-amber-600/30"
                          >
                            <UserX className="h-3 w-3" /> Disqualify
                          </button>
                        )}
                        <button
                          onClick={() => handleRemoveParticipant(p.id)}
                          className="inline-flex items-center gap-1 rounded bg-rose-600/20 px-2.5 py-1 text-xs text-rose-300 hover:bg-rose-600/30"
                        >
                          <Trash2 className="h-3 w-3" /> Remove
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
          <h2 className="mb-4 text-base font-semibold text-white">
            Audit Logs
          </h2>
          <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950/70">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 border-b border-slate-800 bg-slate-900 text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Time</th>
                  <th className="px-4 py-2.5">Actor</th>
                  <th className="px-4 py-2.5">Action</th>
                  <th className="px-4 py-2.5">Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2 font-mono text-slate-400">
                      {new Date(log.created_at).toLocaleTimeString()}
                    </td>
                    <td className="px-4 py-2 text-slate-300">{log.actor}</td>
                    <td className="px-4 py-2 font-mono text-cyan-300">
                      {log.action}
                    </td>
                    <td className="px-4 py-2 font-mono text-slate-400">
                      {log.target || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
