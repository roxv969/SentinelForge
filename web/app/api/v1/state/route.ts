import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { verifyAgentSignature, verifyAndConsumeNonce } from '@/lib/hmac';

export async function GET(req: NextRequest) {
  const token = req.headers.get('x-agent-token') || '';
  const nonce = req.headers.get('x-nonce') || '';
  const sig = req.headers.get('x-signature') || '';

  if (!verifyAgentSignature(token, nonce, '', sig)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  const nonceCheck = await verifyAndConsumeNonce(supabase, nonce);
  if (!nonceCheck.ok) {
    return NextResponse.json({ error: nonceCheck.error }, { status: 409 });
  }

  const { data: participant, error: pErr } = await supabase
    .from('participants')
    .select(
      'id, status, session_id, sessions(status, difficulty, started_at, duration_minutes)'
    )
    .eq('agent_token', token)
    .single();

  if (pErr || !participant) {
    return NextResponse.json({ error: 'Unauthorized agent' }, { status: 401 });
  }

  const sessionRel = participant.sessions as unknown as
    | {
        status: string;
        difficulty: string;
        started_at: string | null;
        duration_minutes: number | null;
      }
    | {
        status: string;
        difficulty: string;
        started_at: string | null;
        duration_minutes: number | null;
      }[]
    | null;

  const session = Array.isArray(sessionRel) ? sessionRel[0] : sessionRel;
  if (!session) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }

  let remainingTime: number | null = null;
  if (session.started_at && session.duration_minutes) {
    const endMs =
      new Date(session.started_at).getTime() + session.duration_minutes * 60_000;
    remainingTime = Math.max(0, Math.floor((endMs - Date.now()) / 1000));
  }

  return NextResponse.json({
    status: session.status,
    difficulty: session.difficulty,
    remaining_time: remainingTime,
    participant_status: participant.status,
  });
}
