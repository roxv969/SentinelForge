import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { verifyAgentSignature, verifyAndConsumeNonce } from '@/lib/hmac';
import {
  BaselineSnapshot,
  computeScore,
  isCheckEligibleFromBaseline,
} from '@/lib/scoring';

interface IncomingResult {
  check_code: string;
  passed: boolean;
  evidence?: Record<string, unknown> | null;
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const token = req.headers.get('x-agent-token') || '';
  const nonce = req.headers.get('x-nonce') || '';
  const sig = req.headers.get('x-signature') || '';

  if (!verifyAgentSignature(token, nonce, rawBody, sig)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  let payload: { participant_id?: string; results?: IncomingResult[] };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const participantId = payload.participant_id;
  const results = Array.isArray(payload.results) ? payload.results : null;
  if (!participantId || !results) {
    return NextResponse.json(
      { error: 'participant_id and results are required' },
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
    .select('id, agent_token, status, baseline_snapshot, session_id')
    .eq('id', participantId)
    .single();

  if (pErr || !participant || participant.agent_token !== token) {
    return NextResponse.json({ error: 'Unauthorized agent' }, { status: 401 });
  }

  if (participant.status === 'disqualified') {
    return NextResponse.json(
      { error: 'Participant is disqualified' },
      { status: 403 }
    );
  }

  const { data: checks, error: cErr } = await supabase
    .from('checks')
    .select('id, code, points');

  if (cErr || !checks) {
    return NextResponse.json(
      { error: 'Failed to load checks' },
      { status: 500 }
    );
  }

  const checkByCode = new Map(checks.map((c) => [c.code, c]));

  const { data: existingChecks } = await supabase
    .from('participant_checks')
    .select('check_id, eligible')
    .eq('participant_id', participantId);

  const existingEligibleById = new Map(
    (existingChecks || []).map((row) => [row.check_id, row.eligible])
  );

  const baseline = participant.baseline_snapshot as BaselineSnapshot;
  const nowIso = new Date().toISOString();

  const upsertRows: {
    participant_id: string;
    check_id: number;
    passed: boolean;
    eligible: boolean;
    evidence: Record<string, unknown> | null;
    last_checked_at: string;
  }[] = [];

  for (const r of results) {
    const check = checkByCode.get(r.check_code);
    if (!check) continue;

    const eligible = existingEligibleById.has(check.id)
      ? Boolean(existingEligibleById.get(check.id))
      : isCheckEligibleFromBaseline(check.code, baseline);

    upsertRows.push({
      participant_id: participantId,
      check_id: check.id,
      passed: Boolean(r.passed),
      eligible,
      evidence: r.evidence ?? null,
      last_checked_at: nowIso,
    });
  }

  if (upsertRows.length > 0) {
    const { error: upsertErr } = await supabase
      .from('participant_checks')
      .upsert(upsertRows, { onConflict: 'participant_id,check_id' });

    if (upsertErr) {
      return NextResponse.json(
        { error: 'Failed to save check results' },
        { status: 500 }
      );
    }
  }

  const { data: allParticipantChecks } = await supabase
    .from('participant_checks')
    .select('check_id, passed, eligible')
    .eq('participant_id', participantId);

  const checkById = new Map(checks.map((c) => [c.id, c]));
  const scoreInputs = (allParticipantChecks || []).map((pc) => {
    const meta = checkById.get(pc.check_id);
    return {
      check_code: meta?.code || '',
      passed: pc.passed,
      eligible: pc.eligible,
      points: meta?.points || 0,
    };
  });

  const newScore = computeScore(scoreInputs, baseline);

  await supabase
    .from('participants')
    .update({ score: newScore, last_seen: nowIso })
    .eq('id', participantId);

  return NextResponse.json({
    score: newScore,
    updated_checks: upsertRows.length,
  });
}
