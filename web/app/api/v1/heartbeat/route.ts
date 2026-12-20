import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import {
  verifyAgentSignature,
  verifyAndConsumeNonce,
  verifyVmSignature,
} from '@/lib/hmac';

export const dynamic = 'force-dynamic';

type ParticipantRow = {
  id: string;
  agent_token: string | null;
};

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const participantId = req.headers.get('x-participant') || '';
  const timestamp = req.headers.get('x-timestamp') || '';
  const nonce = req.headers.get('x-nonce') || '';
  const sig = req.headers.get('x-signature') || '';
  const legacyToken = req.headers.get('x-agent-token') || '';

  const supabase = getSupabaseAdmin();
  let participant: ParticipantRow | null = null;
  let payload: { participant_id?: string } = {};

  if (participantId) {
    const { data, error: pErr } = await supabase
      .from('participants')
      .select('id, agent_token')
      .eq('id', participantId)
      .maybeSingle();

    if (pErr) {
      if (pErr.code === '22P02') {
        return NextResponse.json(
          { error: 'Invalid signature' },
          { status: 401 }
        );
      }
      return NextResponse.json({ error: 'Database error' }, { status: 500 });
    }

    if (!data) {
      return NextResponse.json(
        { error: 'Participant tidak dikenal' },
        { status: 401 }
      );
    }

    participant = data as unknown as ParticipantRow;

    if (
      !participant.agent_token ||
      !verifyVmSignature(
        participant.agent_token,
        'POST',
        req.nextUrl.pathname,
        rawBody,
        timestamp,
        nonce,
        sig
      )
    ) {
      return NextResponse.json(
        { error: 'Invalid signature' },
        { status: 401 }
      );
    }

    if (rawBody) {
      try {
        payload = JSON.parse(rawBody);
      } catch {
        return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
      }
    }

    const nonceCheck = await verifyAndConsumeNonce(supabase, nonce);
    if (!nonceCheck.ok) {
      return NextResponse.json({ error: nonceCheck.error }, { status: 409 });
    }
  } else {
    if (!verifyAgentSignature(legacyToken, nonce, rawBody, sig)) {
      return NextResponse.json(
        { error: 'Invalid signature' },
        { status: 401 }
      );
    }

    if (rawBody) {
      try {
        payload = JSON.parse(rawBody);
      } catch {
        return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
      }
    }

    const nonceCheck = await verifyAndConsumeNonce(supabase, nonce);
    if (!nonceCheck.ok) {
      return NextResponse.json({ error: nonceCheck.error }, { status: 409 });
    }

    const query = supabase
      .from('participants')
      .select('id, agent_token')
      .eq('agent_token', legacyToken);

    const { data, error: pErr } = payload.participant_id
      ? await query.eq('id', payload.participant_id).maybeSingle()
      : await query.maybeSingle();

    if (pErr || !data) {
      return NextResponse.json(
        { error: 'Unauthorized agent' },
        { status: 401 }
      );
    }

    participant = data as unknown as ParticipantRow;
  }

  const nowIso = new Date().toISOString();
  const { error: updateErr } = await supabase
    .from('participants')
    .update({ last_seen: nowIso })
    .eq('id', participant.id);

  if (updateErr) {
    return NextResponse.json(
      { error: 'Failed to update heartbeat' },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, last_seen: nowIso });
}