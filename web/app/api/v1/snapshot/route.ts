import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { verifyAgentSignature, verifyAndConsumeNonce } from '@/lib/hmac';

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const token = req.headers.get('x-agent-token') || '';
  const nonce = req.headers.get('x-nonce') || '';
  const sig = req.headers.get('x-signature') || '';

  if (!verifyAgentSignature(token, nonce, rawBody, sig)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  let payload: { participant_id?: string; snapshot?: Record<string, unknown> };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (!payload.participant_id || !payload.snapshot) {
    return NextResponse.json(
      { error: 'participant_id and snapshot are required' },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();
  const nonceCheck = await verifyAndConsumeNonce(supabase, nonce);
  if (!nonceCheck.ok) {
    return NextResponse.json({ error: nonceCheck.error }, { status: 409 });
  }

  const { data: participant, error: pErr } = await supabase
    .from('participants')
    .select('id, agent_token')
    .eq('id', payload.participant_id)
    .single();

  if (pErr || !participant || participant.agent_token !== token) {
    return NextResponse.json({ error: 'Unauthorized agent' }, { status: 401 });
  }

  const nowIso = new Date().toISOString();
  const { error: updateErr } = await supabase
    .from('participants')
    .update({
      baseline_snapshot: payload.snapshot,
      last_seen: nowIso,
    })
    .eq('id', payload.participant_id);

  if (updateErr) {
    return NextResponse.json(
      { error: 'Failed to store baseline snapshot' },
      { status: 500 }
    );
  }

  await supabase.from('event_logs').insert({
    actor: `participant:${payload.participant_id}`,
    action: 'baseline_snapshot_saved',
    target: payload.participant_id,
    metadata: { keys: Object.keys(payload.snapshot) },
  });

  return NextResponse.json({ ok: true });
}
