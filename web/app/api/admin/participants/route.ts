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
    .from('participants')
    .select(
      'id, name, vm_id, score, status, registered_at, last_seen, session_id, sessions(name, session_code)'
    )
    .order('score', { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: 'Failed to load participants' },
      { status: 500 }
    );
  }

  return NextResponse.json({ participants: data || [] });
}

export async function PATCH(req: NextRequest) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json();
  const id = typeof body.id === 'string' ? body.id : '';
  const action = body.action as 'disqualify' | 'requalify';

  if (!id || !['disqualify', 'requalify'].includes(action)) {
    return NextResponse.json(
      { error: 'id and action (disqualify|requalify) required' },
      { status: 400 }
    );
  }

  const nextStatus = action === 'disqualify' ? 'disqualified' : 'active';
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from('participants')
    .update({ status: nextStatus })
    .eq('id', id)
    .select('id, name, status')
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: 'Failed to update participant' },
      { status: 500 }
    );
  }

  await supabase.from('event_logs').insert({
    actor: 'admin',
    action: `participant_${action}`,
    target: id,
    metadata: { name: data.name, status: nextStatus },
  });

  return NextResponse.json({ participant: data });
}

export async function DELETE(req: NextRequest) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const id = req.nextUrl.searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'id required' }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('participants').delete().eq('id', id);

  if (error) {
    return NextResponse.json(
      { error: 'Failed to delete participant' },
      { status: 500 }
    );
  }

  await supabase.from('event_logs').insert({
    actor: 'admin',
    action: 'participant_removed',
    target: id,
    metadata: {},
  });

  return NextResponse.json({ ok: true });
}
