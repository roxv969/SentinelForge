import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/admin-auth';
import { getSupabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('sessions')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: 'Failed to load sessions' },
      { status: 500 }
    );
  }

  return NextResponse.json({ sessions: data || [] });
}

export async function POST(req: NextRequest) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json();
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const difficulty = body.difficulty;
  const durationMinutes = Number(body.duration_minutes) || 60;
  const sessionCode =
    typeof body.session_code === 'string' && body.session_code.trim()
      ? body.session_code.trim().toUpperCase()
      : crypto.randomBytes(3).toString('hex').toUpperCase();

  if (!name || !['easy', 'medium', 'hard', 'fitcom'].includes(difficulty)) {
    return NextResponse.json(
      { error: 'Valid name and difficulty are required' },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('sessions')
    .insert({
      name,
      difficulty,
      session_code: sessionCode,
      status: 'draft',
      duration_minutes: durationMinutes,
    })
    .select('*')
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message || 'Failed to create session' },
      { status: 500 }
    );
  }

  await supabase.from('event_logs').insert({
    actor: 'admin',
    action: 'session_created',
    target: data.id,
    metadata: { name, difficulty, session_code: sessionCode },
  });

  return NextResponse.json({ session: data });
}

export async function PATCH(req: NextRequest) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json();
  const id = typeof body.id === 'string' ? body.id : '';
  const action = body.action as 'start' | 'pause' | 'stop';

  if (!id || !['start', 'pause', 'stop'].includes(action)) {
    return NextResponse.json(
      { error: 'id and valid action (start|pause|stop) required' },
      { status: 400 }
    );
  }

  const nowIso = new Date().toISOString();
  const updates: Record<string, unknown> = {};

  if (action === 'start') {
    updates.status = 'running';
    updates.started_at = nowIso;
    updates.stopped_at = null;
  } else if (action === 'pause') {
    updates.status = 'paused';
  } else if (action === 'stop') {
    updates.status = 'stopped';
    updates.stopped_at = nowIso;
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('sessions')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: 'Failed to update session' },
      { status: 500 }
    );
  }

  await supabase.from('event_logs').insert({
    actor: 'admin',
    action: `session_${action}`,
    target: id,
    metadata: { status: data.status },
  });

  return NextResponse.json({ session: data });
}
