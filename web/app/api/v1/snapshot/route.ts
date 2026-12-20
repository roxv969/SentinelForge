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

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const headerParticipantId = req.headers.get('x-participant') || '';
  const timestamp = req.headers.get('x-timestamp') || '';
  const nonce = req.headers.get('x-nonce') || '';
  const sig = req.headers.get('x-signature') || '';
  const legacyToken = req.headers.get('x-agent-token') || '';

  const supabase = getSupabaseAdmin();
  let participant: ParticipantRow | null = null;
  let snapshotData: Record<string, unknown> | null = null;

  if (headerParticipantId) {
    const { data, error: pErr } = await supabase
      .from('participants')
      .select('id, agent_token')
      .eq('id', headerParticipantId)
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

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    if (!isPlainObject(parsed)) {
      return NextResponse.json(
        { error: 'snapshot object is required' },
        { status: 400 }
      );
    }

    snapshotData = isPlainObject(parsed.snapshot) ? parsed.snapshot : parsed;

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

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    if (
      !isPlainObject(parsed) ||
      typeof parsed.participant_id !== 'string' ||
      !parsed.participant_id ||
      !isPlainObject(parsed.snapshot)
    ) {
      return NextResponse.json(
        { error: 'participant_id and snapshot are required' },
        { status: 400 }
      );
    }

    const nonceCheck = await verifyAndConsumeNonce(supabase, nonce);
    if (!nonceCheck.ok) {
      return NextResponse.json({ error: nonceCheck.error }, { status: 409 });
    }

    const { data, error: pErr } = await supabase
      .from('participants')
      .select('id, agent_token')
      .eq('id', parsed.participant_id)
      .maybeSingle();

    if (pErr || !data || data.agent_token !== legacyToken) {
      return NextResponse.json(
        { error: 'Unauthorized agent' },
        { status: 401 }
      );
    }

    participant = data as unknown as ParticipantRow;
    snapshotData = parsed.snapshot;
  }

  const nowIso = new Date().toISOString();
  const { error: updateErr } = await supabase
    .from('participants')
    .update({
      baseline_snapshot: snapshotData,
      last_seen: nowIso,
    })
    .eq('id', participant.id);

  if (updateErr) {
    return NextResponse.json(
      { error: 'Failed to store baseline snapshot' },
      { status: 500 }
    );
  }

  await supabase.from('event_logs').insert({
    actor: `participant:${participant.id}`,
    action: 'baseline_snapshot_saved',
    target: participant.id,
    metadata: { keys: Object.keys(snapshotData) },
  });

  return NextResponse.json({ ok: true });
}