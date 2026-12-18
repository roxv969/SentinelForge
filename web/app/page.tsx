'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  CircleSlash,
  RefreshCw,
  Shield,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import { getSupabaseAnon } from '@/lib/supabase';

interface LeaderboardRow {
  rank: number;
  id: string;
  name: string;
  vm_id: string | null;
  score: number;
  status: 'active' | 'disqualified' | 'finished';
  last_seen: string | null;
  session_id: string;
  session_name: string;
  session_difficulty: string;
}

interface CheckDetail {
  id: string;
  passed: boolean;
  eligible: boolean;
  evidence: Record<string, unknown> | null;
  last_checked_at: string | null;
  code: string;
  title: string;
  difficulty: string;
  tier: string;
  points: number;
  order_index: number;
}

function formatTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function LeaderboardPage() {
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [selected, setSelected] = useState<LeaderboardRow | null>(null);
  const [checks, setChecks] = useState<CheckDetail[]>([]);
  const [loadingChecks, setLoadingChecks] = useState(false);

  const fetchLeaderboard = useCallback(async () => {
    try {
      const res = await fetch('/api/leaderboard', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      setRows(data.leaderboard || []);
      setLastUpdated(new Date().toLocaleTimeString());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLeaderboard();
    const interval = setInterval(fetchLeaderboard, 5000);

    const supabase = getSupabaseAnon();
    const channel = supabase
      .channel('public:participants')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'participants' },
        () => {
          fetchLeaderboard();
        }
      )
      .subscribe();

    return () => {
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, [fetchLeaderboard]);

  const openParticipantModal = async (row: LeaderboardRow) => {
    setSelected(row);
    setLoadingChecks(true);
    setChecks([]);
    try {
      const res = await fetch(
        `/api/leaderboard?participant_id=${encodeURIComponent(row.id)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const data = await res.json();
        setChecks(data.checks || []);
      }
    } finally {
      setLoadingChecks(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/30">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-white">
                SentinelForge
              </h1>
              <p className="text-xs text-slate-400">
                Defend the box, not just capture the flag.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-300">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
              <span>LIVE {lastUpdated ? `· ${lastUpdated}` : ''}</span>
            </div>
            <Link
              href="/admin"
              className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-700"
            >
              Admin Console
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Trophy className="h-5 w-5 text-amber-400" />
            <h2 className="text-xl font-semibold text-white">
              Live Standings
            </h2>
          </div>
          <button
            onClick={fetchLeaderboard}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-slate-300 transition hover:border-slate-700 hover:text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/60 shadow-xl">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-slate-900 text-xs uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-5 py-3.5 w-20">Rank</th>
                <th className="px-5 py-3.5">Participant</th>
                <th className="px-5 py-3.5 text-right">Score</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Last Seen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {loading ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-12 text-center text-slate-400"
                  >
                    Loading standings...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-12 text-center text-slate-400"
                  >
                    No participants registered yet.
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const isDisqualified = row.status === 'disqualified';
                  return (
                    <tr
                      key={row.id}
                      onClick={() => openParticipantModal(row)}
                      className="cursor-pointer transition hover:bg-slate-800/50"
                    >
                      <td className="px-5 py-4 font-mono font-semibold text-slate-300">
                        #{row.rank}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <span
                            className={`font-medium ${
                              isDisqualified
                                ? 'line-through text-slate-500'
                                : 'text-white'
                            }`}
                          >
                            {row.name}
                          </span>
                          {row.session_name && (
                            <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-400">
                              {row.session_name}
                            </span>
                          )}
                        </div>
                      </td>
                      <td
                        className={`px-5 py-4 text-right font-mono text-base font-bold ${
                          isDisqualified
                            ? 'line-through text-slate-500'
                            : 'text-cyan-400'
                        }`}
                      >
                        {row.score}
                      </td>
                      <td className="px-5 py-4">
                        {isDisqualified ? (
                          <span className="inline-flex items-center rounded-full bg-red-500/15 px-2.5 py-0.5 text-xs font-semibold text-red-400 ring-1 ring-red-500/30">
                            DIDISKUALIFIKASI
                          </span>
                        ) : row.status === 'finished' ? (
                          <span className="inline-flex items-center rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-xs font-medium text-cyan-300 ring-1 ring-cyan-500/30">
                            Finished
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-300 ring-1 ring-emerald-500/30">
                            Active
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-right font-mono text-xs text-slate-400">
                        {formatTime(row.last_seen)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </main>

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setSelected(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-3xl overflow-hidden rounded-xl border border-slate-700 bg-slate-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
              <div>
                <h3 className="text-lg font-semibold text-white">
                  {selected.name} — Hardening Checklist
                </h3>
                <p className="text-xs text-slate-400">
                  Score: {selected.score} pts · Rank #{selected.rank} ·{' '}
                  {selected.session_name}
                </p>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[65vh] overflow-y-auto p-6">
              {loadingChecks ? (
                <p className="py-8 text-center text-sm text-slate-400">
                  Loading check results...
                </p>
              ) : checks.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-400">
                  No check telemetry submitted yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {checks.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-4 py-3"
                    >
                      <div className="flex items-center gap-3">
                        {!c.eligible ? (
                          <CircleSlash className="h-5 w-5 shrink-0 text-slate-500" />
                        ) : c.passed ? (
                          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
                        ) : (
                          <XCircle className="h-5 w-5 shrink-0 text-rose-400" />
                        )}
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs text-cyan-400">
                              {c.code}
                            </span>
                            <span className="text-sm font-medium text-slate-100">
                              {c.title}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400">
                            Tier: {c.tier} · Difficulty: {c.difficulty} ·{' '}
                            {c.eligible ? 'Eligible' : 'Ineligible (passed at start)'}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-xs font-semibold text-slate-300">
                        +{c.points} pts
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
