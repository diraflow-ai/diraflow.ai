-- Task-due reminders now run entirely inside the database (same approach as the stale-session cleaner).
-- Before: pg_cron called the send-task-reminders edge function over HTTP. The call never worked: the function required a
-- login token the job did not send (Supabase answered 401 every time), pg_net gave up after 5 s, and the cron history still
-- said "succeeded". The job also carried a shared secret in plain text.
-- Now: one SQL statement marks due tasks as reminded and inserts the notification in the same step, so overlapping runs
-- cannot send a reminder twice. No HTTP call, no secret. The send-task-reminders edge function is no longer used; delete it.
--
-- Already applied to production on 2026-12-19. Undo: re-create the HTTP call (needs a new secret), or
--   select cron.unschedule('task-due-reminders');
select cron.alter_job(
  job_id := (select jobid from cron.job where jobname = 'task-due-reminders'),
  command := $cmd$
    with due as (
      update public.tasks t set reminder_sent = true
       where t.completed = false and t.reminder_sent = false and t.due_at is not null
         and t.due_at > now() and t.due_at <= now() + interval '24 hours'
      returning t.title, t.due_at, t.assignee_id, t.created_by, t.related_table, t.related_id
    )
    insert into public.notifications (recipient_id, type, title, message, related_table, related_id)
    select coalesce(d.assignee_id, d.created_by), 'task_due_soon', 'Task due soon',
           format('"%s" is due %s.', d.title, to_char(d.due_at at time zone 'UTC', 'FMDD Mon, HH24:MI')),
           d.related_table, d.related_id::text
      from due d
     where coalesce(d.assignee_id, d.created_by) is not null;
  $cmd$
);
