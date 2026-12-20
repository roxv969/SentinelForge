import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import {
  verifyAgentSignature,
  verifyAndConsumeNonce,
  verifyVmSignature,
} from '@/lib/hmac';

export const dynamic = 'force-dynamic';

const ALL_CHECK_CODES: string[] = [
  'backdoor_listener_removed',
  'cron_allow_restricted',
  'cron_backdoor_removed',
  'cron_dir_perm_hardened',
  'cron_writable_script_removed',
  'dccp_module_disabled',
  'default_umask_set',
  'disguised_listener_removed',
  'duplicate_uid_removed',
  'empty_password_removed',
  'ftp_disabled',
  'group_file_perm',
  'gshadow_perm',
  'hidden_suid_backdoor_removed',
  'inactive_lock_policy_set',
  'login_banner_set',
  'login_retries_limited',
  'passwd_perm',
  'password_hash_strong',
  'password_max_days',
  'password_min_days_set',
  'password_warn_age_set',
  'rc_local_persistence_removed',
  'rogue_binary_removed',
  'rogue_sudo_removed',
  'rogue_user_removed',
  'root_home_perm',
  'sentinel_log_perm_hardened',
  'shadow_backup_perm',
  'shadow_perm',
  'shell_timeout_set',
  'ssh_agent_forwarding_disabled',
  'ssh_client_alive_set',
  'ssh_login_grace_time_set',
  'ssh_max_auth_tries_limited',
  'ssh_permitempty_disabled',
  'ssh_root_disabled',
  'ssh_tcp_forwarding_disabled',
  'ssh_x11_forwarding_disabled',
  'sshd_config_perm',
  'sudoers_nopasswd_backdoor_removed',
  'sudoers_secure_path_set',
  'suid_bash_removed',
  'telnet_disabled',
  'ufw_default_policy_deny',
  'ufw_enabled',
  'uid0_unique',
  'unauthorized_group_membership_removed',
  'unsafe_path_removed',
  'world_writable_removed',
];

type SessionRow = {
  status: string;
  difficulty: string;
  started_at: string | null;
  duration_minutes: number | null;
};

type ParticipantRow = {
  id: string;
  status: string;
  session_id: string;
  agent_token: string | null;
  sessions: SessionRow | SessionRow[] | null;
};

export async function GET(req: NextRequest) {
  const supabase = getSupabaseAdmin();

  const participantId = req.headers.get('x-participant') || '';
  const timestamp = req.headers.get('x-timestamp') || '';
  const nonce = req.headers.get('x-nonce') || '';
  const sig = req.headers.get('x-signature') || '';
  const legacyToken = req.headers.get('x-agent-token') || '';

  let participant: ParticipantRow | null = null;

  if (participantId) {
    const { data, error: pErr } = await supabase
      .from('participants')
      .select(
        'id, status, session_id, agent_token, sessions(status, difficulty, started_at, duration_minutes)'
      )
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
        'GET',
        req.nextUrl.pathname,
        '',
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

    const nonceCheck = await verifyAndConsumeNonce(supabase, nonce);
    if (!nonceCheck.ok) {
      return NextResponse.json({ error: nonceCheck.error }, { status: 409 });
    }
  } else {
    if (!verifyAgentSignature(legacyToken, nonce, '', sig)) {
      return NextResponse.json(
        { error: 'Invalid signature' },
        { status: 401 }
      );
    }

    const nonceCheck = await verifyAndConsumeNonce(supabase, nonce);
    if (!nonceCheck.ok) {
      return NextResponse.json({ error: nonceCheck.error }, { status: 409 });
    }

    const { data, error: pErr } = await supabase
      .from('participants')
      .select(
        'id, status, session_id, agent_token, sessions(status, difficulty, started_at, duration_minutes)'
      )
      .eq('agent_token', legacyToken)
      .maybeSingle();

    if (pErr || !data) {
      return NextResponse.json(
        { error: 'Unauthorized agent' },
        { status: 401 }
      );
    }

    participant = data as unknown as ParticipantRow;
  }

  const sessionRel = participant.sessions;
  const session = Array.isArray(sessionRel) ? sessionRel[0] : sessionRel;
  if (!session) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }

  let endsAtMs: number | null = null;
  let remainingTime: number | null = null;
  if (session.started_at && session.duration_minutes) {
    const computedEnd =
      new Date(session.started_at).getTime() + session.duration_minutes * 60_000;
    if (!Number.isNaN(computedEnd)) {
      endsAtMs = computedEnd;
      remainingTime = Math.max(
        0,
        Math.floor((computedEnd - Date.now()) / 1000)
      );
    }
  }

  return NextResponse.json(
    {
      status: session.status,
      difficulty: session.difficulty,
      remaining_time: remainingTime,
      ends_at_ms: endsAtMs,
      active_check_codes: ALL_CHECK_CODES,
      participant_status: participant.status,
    },
    {
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  );
}