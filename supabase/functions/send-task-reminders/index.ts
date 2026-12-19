import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.102.0'

Deno.serve(async (req) => {
  try {
    const cronSecret = req.headers.get('x-cron-secret');
    if (cronSecret !== Deno.env.get('CRON_SECRET')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const now = new Date();
    const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    const { data: dueTasks, error } = await adminClient
      .from('tasks')
      .select('*')
      .eq('completed', false)
      .eq('reminder_sent', false)
      .not('due_at', 'is', null)
      .lte('due_at', in24h.toISOString())
      .gt('due_at', now.toISOString());

    if (error) {
      return new Response(JSON.stringify({ error: error.message }), { status: 500 });
    }

    let sentCount = 0;
    for (const task of dueTasks || []) {
      const recipientId = task.assignee_id || task.created_by;
      if (recipientId) {
        await adminClient.from('notifications').insert({
          recipient_id: recipientId,
          type: 'task_due_soon',
          title: 'Task due soon',
          message: `"${task.title}" is due ${new Date(task.due_at).toLocaleString('en-GB', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' })}.`,
          related_table: task.related_table,
          related_id: task.related_id
        });
        sentCount++;
      }
      await adminClient.from('tasks').update({ reminder_sent: true }).eq('id', task.id);
    }

    return new Response(JSON.stringify({ success: true, remindersSent: sentCount }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
})
