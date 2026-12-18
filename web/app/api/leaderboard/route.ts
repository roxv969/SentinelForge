import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const supabase = getSupabaseAdmin();
    const participantId = req.nextUrl.searchParams.get('participant_id');

    if (participantId) {
      const { data: checksData, error } = await supabase
        .from('participant_checks')
        .select(
          'id, passed, eligible, evidence, last_checked_at, checks(id, code, title, difficulty, tier, points, order_index)'
        )
        .eq('participant_id', participantId);

      if (error) {
        return NextResponse.json(
          { error: 'Failed to load participant checks' },
          { status: 500 }
        );
      }

      const items = (checksData || [])
        .map((row) => {
          const cRel = row.checks as unknown as
            | {
                id: number;
                code: string;
                title: string;
                difficulty: string;
                tier: string;
                points: number;
                order_index: number;
              }
            | {
                id: number;
                code: string;
                title: string;
                difficulty: string;
                tier: string;
                points: number;
                order_index: number;
              }[]
            | null;
          const c = Array.isArray(cRel) ? cRel[0] : cRel;
          return {
            id: row.id,
            passed: row.passed,
            eligible: row.eligible,
            evidence: row.evidence,
            last_checked_at: row.last_checked_at,
            code: c?.code || '',
            title: c?.title || '',
            difficulty: c?.difficulty || '',
            tier: c?.tier || '',
            points: c?.points || 0,
            order_index: c?.order_index || 0,
          };
        })
        .sort((a, b) => a.order_index - b.order_index);

      return NextResponse.json({ checks: items });
    }

    const { data: participants, error } = await supabase
      .from('participants')
      .select(
        'id, name, vm_id, score, status, last_seen, registered_at, session_id, sessions(name, difficulty, status)'
      )
      .order('score', { ascending: false })
      .order('registered_at', { ascending: true });

    if (error) {
      return NextResponse.json(
        { error: 'Failed to load leaderboard' },
        { status: 500 }
      );
    }

    const rows = (participants || []).map((p, index) => {
      const sRel = p.sessions as unknown as
        | { name: string; difficulty: string; status: string }
        | { name: string; difficulty: string; status: string }[]
        | null;
      const s = Array.isArray(sRel) ? sRel[0] : sRel;
      return {
        rank: index + 1,
        id: p.id,
        name: p.name,
        vm_id: p.vm_id,
        score: p.score,
        status: p.status,
        last_seen: p.last_seen,
        session_id: p.session_id,
        session_name: s?.name || '',
        session_difficulty: s?.difficulty || '',
        session_status: s?.status || '',
      };
    });

    return NextResponse.json({ leaderboard: rows });
  } catch {
    return NextResponse.json(
      { error: 'Server configuration error' },
      { status: 500 }
    );
  }
}
