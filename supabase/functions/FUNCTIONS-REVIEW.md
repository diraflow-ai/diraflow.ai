# Edge functions review (2026-12-19)

Four functions were deployed but missing from git. Their source is now in this folder, copied exactly as deployed.
`close-stale-sessions` was left out on purpose: the cron job of the same name now runs the cleanup as plain SQL
(migration `activity_sessions_one_open_and_working_cleaner`), so the deployed function is unused. Delete it in the
Supabase dashboard (Edge Functions) when convenient.

## Broken today
**send-task-reminders never runs.** The cron job `task-due-reminders` (every 30 min) calls it with only an
`x-cron-secret` header, but the function has `verify_jwt = true`, so Supabase's gateway answers
`401 UNAUTHORIZED_NO_AUTH_HEADER` before the function starts. Logs show this for every call. pg_net also gives up
after its default 5 s, so the cron history says "succeeded" even though nothing was sent.
Fix (either one):
1. Redeploy the function with `verify_jwt = false` (it already checks `x-cron-secret` itself, like the old stale-session job), or
2. Add `'Authorization', 'Bearer <anon key>'` to the cron command.
Also add `timeout_milliseconds := 30000` to the `net.http_post(...)` call, and confirm the `CRON_SECRET` function secret is set
and equals the secret in the cron command (if it is unset the function always answers 401).

## Findings
| # | Function | Finding | Severity |
|---|---|---|---|
| 1 | delete-team-member, disable-team-member | Use the service role and check only `role = 'admin'`. The database-level MFA rule (aal2) does not apply, so an admin signed in with just a password can delete members or sign them out. Require `aal = 'aal2'` in the caller's JWT. | Medium |
| 2 | delete-team-member | Does not stop deleting the last active admin. Deletes `team_members` before the auth user, so a failure leaves a half-deleted account. The audit-log insert is unchecked and only runs on success. | Medium |
| 3 | disable-team-member | Does not check `active` on the caller. Despite the name it only signs the user out everywhere; `team_members.active` must be changed elsewhere. | Low |
| 4 | delete-team-member, record-session-meta | The "caller" client is built with the service-role key. It is scoped by the caller's Authorization header today, but it is a risky pattern. Use the anon key. | Low |
| 5 | delete, disable, record-session-meta | `Access-Control-Allow-Origin: *` while the other functions use an allow-list. Low risk with bearer tokens. | Low |
| 6 | send-task-reminders | Marks `reminder_sent` after inserting, with no lock, so overlapping runs could duplicate reminders. | Low |
| 7 | record-session-meta | Stores the raw `x-forwarded-for` chain, which the client can influence. | Low |
| 8 | cron job | The cron secret sits in plain text in the cron job definition. Move it to Supabase Vault. | Low |

Fine as written: record-session-meta only updates the caller's own session, and send-task-reminders uses the service role,
so the stricter notifications policy added on 2026-12-18 does not affect it.
