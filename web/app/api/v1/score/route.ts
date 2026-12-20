import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import {
  verifyAgentSignature,
  verifyAndConsumeNonce,
  verifyVmSignature,
} from '@/lib/hmac';
import {
  BaselineSnapshot,
  computeScore,
  isCheckEligibleFromBaseline,
} from '@/lib/scoring';

export const dynamic = 'force-dynamic';

interface IncomingResult {
  check_code?: string;
  code?: string;
  passed: boolean;
  evidence?: Record<string, unknown> | null;
}

type ParticipantRow = {
  id: string;
  agent_token: string | null;
  status: string;
  baseline_snapshot: unknown;
  session_id: string;
};

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const headerParticipantId = req.headers.get('x-participant') || '';
  const timestamp = req.headers.get('x-timestamp') || '';
  const nonce = req.headers.get('x-nonce') || '';
  const sig = req.headers.get('x-signature') || '';
  const legacyToken = req.headers.get('x-agent-token') || '';

  const supabase = getSupabaseAdmin();
  let participant: ParticipantRow | null = null;
  let participantId = '';
  let rawResults: IncomingResult[] | null = null;

  if (headerParticipantId) {
    const { data, error: pErr } = await supabase
      .from('participants')
      .select('id, agent_token, status, baseline_snapshot, session_id')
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

    let payload: {
      results?: IncomingResult[];
      checks?: IncomingResult[];
    };
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    rawResults = Array.isArray(payload.results)
      ? payload.results
      : Array.isArray(payload.checks)
        ? payload.checks
        : null;

    if (!rawResults) {
      return NextResponse.json(
        { error: 'checks or results array is required' },
        { status: 400 }
      );
    }

    const nonceCheck = await verifyAndConsumeNonce(supabase, nonce);
    if (!nonceCheck.ok) {
      return NextResponse.json({ error: nonceCheck.error }, { status: 409 });
    }

    participantId = participant.id;
  } else {
    if (!verifyAgentSignature(legacyToken, nonce, rawBody, sig)) {
      return NextResponse.json(
        { error: 'Invalid signature' },
        { status: 401 }
      );
    }

    let payload: {
      participant_id?: string;
      results?: IncomingResult[];
      checks?: IncomingResult[];
    };
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    rawResults = Array.isArray(payload.results)
      ? payload.results
      : Array.isArray(payload.checks)
        ? payload.checks
        : null;

    if (!payload.participant_id || !rawResults) {
      return NextResponse.json(
        { error: 'participant_id and results are required' },
        { status: 400 }
      );
    }

    const nonceCheck = await verifyAndConsumeNonce(supabase, nonce);
    if (!nonceCheck.ok) {
      return NextResponse.json({ error: nonceCheck.error }, { status: 409 });
    }

    const { data, error: pErr } = await supabase
      .from('participants')
      .select('id, agent_token, status, baseline_snapshot, session_id')
      .eq('id', payload.participant_id)
      .maybeSingle();

    if (pErr || !data || data.agent_token !== legacyToken) {
      return NextResponse.json(
        { error: 'Unauthorized agent' },
        { status: 401 }
      );
    }

    participant = data as unknown as ParticipantRow;
    participantId = participant.id;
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

  const baseline = (participant.baseline_snapshot ?? null) as BaselineSnapshot;
  const nowIso = new Date().toISOString();

  const upsertRows: {
    participant_id: string;
    check_id: number;
    passed: boolean;
    eligible: boolean;
    evidence: Record<string, unknown> | null;
    last_checked_at: string;
  }[] = [];

  for (const r of rawResults) {
    if (!r || typeof r !== 'object') continue;
    const checkCode =
      typeof r.check_code === 'string'
        ? r.check_code
        : typeof r.code === 'string'
          ? r.code
          : '';
    if (!checkCode) continue;

    const check = checkByCode.get(checkCode);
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

  const { data: allParticipantChecks, error: allChecksErr } = await supabase
    .from('participant_checks')
    .select('check_id, passed, eligible')
    .eq('participant_id', participantId);

  if (allChecksErr) {
    return NextResponse.json(
      { error: 'Failed to load participant checks' },
      { status: 500 }
    );
  }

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

  const { error: updateErr } = await supabase
    .from('participants')
    .update({ score: newScore, last_seen: nowIso })
    .eq('id', participantId);

  if (updateErr) {
    return NextResponse.json(
      { error: 'Failed to update score' },
      { status: 500 }
    );
  }

  return NextResponse.json({
    score: newScore,
    updated_checks: upsertRows.length,
  });
}