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

  let payload: { participant_id?: string } = {};
  if (rawBody) {
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }
  }

  const supabase = getSupabaseAdmin();
  const nonceCheck = await verifyAndConsumeNonce(supabase, nonce);
  if (!nonceCheck.ok) {
    return NextResponse.json({ error: nonceCheck.error }, { status: 409 });
  }

  const query = supabase
    .from('participants')
    .select('id, agent_token')
    .eq('agent_token', token);

  const { data: participant, error: pErr } = payload.participant_id
    ? await query.eq('id', payload.participant_id).single()
    : await query.single();

  if (pErr || !participant) {
    return NextResponse.json({ error: 'Unauthorized agent' }, { status: 401 });
  }

  const nowIso = new Date().toISOString();
  await supabase
    .from('participants')
    .update({ last_seen: nowIso })
    .eq('id', participant.id);

  return NextResponse.json({ ok: true, last_seen: nowIso });
}
