import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/admin-auth';
import { getSupabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

function csvEscape(val: unknown): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET() {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('participants')
    .select('name, vm_id, score, status, last_seen, sessions(name)')
    .order('score', { ascending: false })
    .order('registered_at', { ascending: true });

  if (error) {
    return NextResponse.json(
      { error: 'Failed to export standings' },
      { status: 500 }
    );
  }

  const header = 'rank,name,session,vm_id,score,status,last_seen';
  const lines = (data || []).map((row, idx) => {
    const sRel = row.sessions as unknown as
      | { name: string }
      | { name: string }[]
      | null;
    const sName = Array.isArray(sRel) ? sRel[0]?.name : sRel?.name;
    return [
      idx + 1,
      csvEscape(row.name),
      csvEscape(sName || ''),
      csvEscape(row.vm_id || ''),
      row.score,
      csvEscape(row.status),
      csvEscape(row.last_seen || ''),
    ].join(',');
  });

  const csv = [header, ...lines].join('\n');
  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="sentinelforge-standings.csv"',
    },
  });
}
