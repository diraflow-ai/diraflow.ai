import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.102.0'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing authorization header' }), { status: 401, headers: corsHeaders });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const callerClient = createClient(supabaseUrl, serviceRoleKey, {
      global: { headers: { Authorization: authHeader } }
    });
    const { data: { user }, error: userError } = await callerClient.auth.getUser();
    if (userError || !user) {
      return new Response(JSON.stringify({ error: 'Invalid session' }), { status: 401, headers: corsHeaders });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const { data: callerRow, error: callerError } = await adminClient
      .from('team_members').select('role, active').eq('id', user.id).single();
    if (callerError || !callerRow || callerRow.role !== 'admin' || !callerRow.active) {
      return new Response(JSON.stringify({ error: 'Only active admins can delete members' }), { status: 403, headers: corsHeaders });
    }

    const { memberId, reason } = await req.json();
    if (!memberId) {
      return new Response(JSON.stringify({ error: 'memberId is required' }), { status: 400, headers: corsHeaders });
    }
    if (!reason || !reason.trim()) {
      return new Response(JSON.stringify({ error: 'A reason for deletion is required' }), { status: 400, headers: corsHeaders });
    }
    if (memberId === user.id) {
      return new Response(JSON.stringify({ error: "You can't delete your own account" }), { status: 400, headers: corsHeaders });
    }

    const { data: memberRow } = await adminClient
      .from('team_members').select('email, role').eq('id', memberId).single();

    await adminClient.from('project_members').delete().eq('team_member_id', memberId);
    await adminClient.from('team_members').delete().eq('id', memberId);

    const { error: authDeleteError } = await adminClient.auth.admin.deleteUser(memberId);
    if (authDeleteError) {
      return new Response(JSON.stringify({ error: 'Removed portal access but failed to delete auth account: ' + authDeleteError.message }), { status: 500, headers: corsHeaders });
    }

    await adminClient.from('activity_log').insert({
      team_member_id: user.id,
      action_type: 'member_deleted',
      detail: `Deleted team member ${memberRow?.email || memberId} (${memberRow?.role || 'unknown role'}). Reason: ${reason.trim()}`,
      related_table: 'team_members',
      related_id: memberId
    });

    return new Response(JSON.stringify({ success: true }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: corsHeaders });
  }
})
