import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { generateAgentToken } from '@/lib/hmac';

function computeRemainingTime(session: {
  status: string;
  started_at: string | null;
  duration_minutes: number | null;
}): number | null {
  if (!session.started_at || !session.duration_minutes) return null;
  const endMs =
    new Date(session.started_at).getTime() + session.duration_minutes * 60_000;
  return Math.max(0, Math.floor((endMs - Date.now()) / 1000));
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const sessionCode =
      typeof body.session_code === 'string' ? body.session_code.trim() : '';
    const vmId = typeof body.vm_id === 'string' ? body.vm_id.trim() : '';

    if (!name || !sessionCode || !vmId) {
      return NextResponse.json(
        { error: 'name, session_code, and vm_id are required' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    const { data: session, error: sessionErr } = await supabase
      .from('sessions')
      .select('id, name, difficulty, status, started_at, duration_minutes')
      .eq('session_code', sessionCode)
      .single();

    if (sessionErr || !session) {
      return NextResponse.json(
        { error: 'Invalid session_code' },
        { status: 404 }
      );
    }

    if (session.status !== 'running') {
      return NextResponse.json(
        { error: `Session is not running (status: ${session.status})` },
        { status: 403 }
      );
    }

    const { data: existing } = await supabase
      .from('participants')
      .select('id, agent_token, status')
      .eq('session_id', session.id)
      .eq('vm_id', vmId)
      .maybeSingle();

    let participantId: string;
    let agentToken: string;

    if (existing) {
      participantId = existing.id;
      agentToken = existing.agent_token || generateAgentToken(participantId);
      await supabase
        .from('participants')
        .update({
          name,
          agent_token: agentToken,
          last_seen: new Date().toISOString(),
        })
        .eq('id', participantId);
    } else {
      const { data: created, error: createErr } = await supabase
        .from('participants')
        .insert({
          session_id: session.id,
          name,
          vm_id: vmId,
          status: 'active',
          registered_at: new Date().toISOString(),
          last_seen: new Date().toISOString(),
        })
        .select('id')
        .single();

      if (createErr || !created) {
        return NextResponse.json(
          { error: 'Failed to register participant' },
          { status: 500 }
        );
      }

      participantId = created.id;
      agentToken = generateAgentToken(participantId);

      await supabase
        .from('participants')
        .update({ agent_token: agentToken })
        .eq('id', participantId);

      await supabase.from('event_logs').insert({
        actor: `vm:${vmId}`,
        action: 'participant_registered',
        target: participantId,
        metadata: { name, session_id: session.id, session_code: sessionCode },
      });
    }

    return NextResponse.json({
      participant_id: participantId,
      agent_token: agentToken,
      agent_secret: agentToken,
      session_state: {
        id: session.id,
        name: session.name,
        status: session.status,
        difficulty: session.difficulty,
        remaining_time: computeRemainingTime(session),
      },
    });
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}