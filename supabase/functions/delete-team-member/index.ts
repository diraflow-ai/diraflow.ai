// delete-team-member — ACTIVE ADMINS ONLY, authenticator (MFA) step required.
// Hardened 2026-12-19. Before: any admin session could delete members even without passing the authenticator step
// (this function uses the service role, so the database's MFA rule did not apply), nothing stopped the last active
// admin from being deleted, CORS was open to every origin, and errors were not returned as JSON.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.102.0';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') ?? 'https://diraflowai.com,https://www.diraflowai.com').split(',');

function cors(req: Request) {
  const origin = req.headers.get('Origin') ?? '';
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    Vary: 'Origin',
  };
}
const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), 'Content-Type': 'application/json' } });

async function requireAdmin(req: Request) {
  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return { status: 401, error: 'Not authenticated' } as const;
  const userClient = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: auth } } });
  const { data: { user }, error } = await userClient.auth.getUser();
  if (error || !user) return { status: 401, error: 'Not authenticated' } as const;
  const admin = createClient(SUPABASE_URL, SERVICE_KEY);
  const { data: m } = await admin.from('team_members').select('role,active').eq('id', user.id).maybeSingle();
  if (!m || !m.active || m.role !== 'admin') return { status: 403, error: 'Only active admins can delete members' } as const;
  // Same rule the database applies to its tables: an aal2 (authenticator) session, or a role not required to use MFA.
  const { data: mfaOk, error: mfaErr } = await userClient.rpc('mfa_satisfied');
  if (mfaErr || mfaOk !== true) return { status: 403, error: 'Complete the authenticator check first.' } as const;
  return { user, admin } as const;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  try {
    const c = await requireAdmin(req);
    if ('error' in c) return json(req, { error: c.error }, c.status);
    const { user, admin } = c;

    const { memberId, reason } = await req.json();
    if (typeof memberId !== 'string' || !memberId) return json(req, { error: 'memberId is required' }, 400);
    if (typeof reason !== 'string' || !reason.trim()) return json(req, { error: 'A reason for deletion is required' }, 400);
    if (memberId === user.id) return json(req, { error: "You can't delete your own account" }, 400);

    const { data: memberRow } = await admin.from('team_members').select('email, role, active').eq('id', memberId).maybeSingle();
    if (!memberRow) return json(req, { error: 'Member not found' }, 404);

    // Never remove the last active admin: nobody would be left to manage the portal.
    if (memberRow.role === 'admin' && memberRow.active) {
      const { count } = await admin.from('team_members').select('id', { count: 'exact', head: true })
        .eq('role', 'admin').eq('active', true).neq('id', memberId);
      if (!count) return json(req, { error: "You can't delete the last active admin" }, 400);
    }

    // Audit entry first, so the attempt is on record even if the deletion fails halfway. A logging failure does not block it.
    const { error: logErr } = await admin.from('activity_log').insert({
      team_member_id: user.id,
      action_type: 'member_deleted',
      detail: `Deleted team member ${memberRow.email || memberId} (${memberRow.role || 'unknown role'}). Reason: ${reason.trim()}`,
      related_table: 'team_members',
      related_id: memberId,
    });
    if (logErr) console.error('delete-team-member: audit log failed:', logErr.message);

    await admin.from('project_members').delete().eq('team_member_id', memberId);
    const { error: rowErr } = await admin.from('team_members').delete().eq('id', memberId);
    if (rowErr) return json(req, { error: 'Could not remove the member: ' + rowErr.message }, 500);

    const { error: authDeleteError } = await admin.auth.admin.deleteUser(memberId);
    if (authDeleteError) {
      return json(req, { error: 'Removed portal access but failed to delete auth account: ' + authDeleteError.message }, 500);
    }

    return json(req, { success: true });
  } catch (err) {
    console.error('delete-team-member failed:', err);
    return json(req, { error: 'Delete failed' }, 500);
  }
});
