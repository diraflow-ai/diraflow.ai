# Edge functions review (2026-12-19)

All 13 deployed functions were read. The 8 that were already in git matched what is deployed byte for byte (no drift).

## Fixed today (deployed, and the live code was compared to these files)
| What | Detail |
|---|---|
| Task reminders never ran | The cron job called `send-task-reminders` without the login token the function required, so Supabase answered 401 every time. Reminders now run as a SQL cron job (`migrations/20261219093000_task_reminders_in_sql.sql`): no HTTP call, no secret, no duplicate reminders. Tested in a rolled-back transaction first. |
| MFA bypass | `delete-team-member`, `invite-team-member`, `notify-member-application-decision` and `send-review-assignment-email` use the service role, so the database's MFA rule did not cover them. They now also call `mfa_satisfied()` with the caller's token, the same rule the tables use. |
| delete-team-member | Also blocks deleting the last active admin, writes its audit entry before deleting, answers in JSON, and uses the origin allow-list instead of `*`. 10 scenarios tested against a mock database. |
| notify-admins-new-member-request | Returns the same `{ ok: true }` whether or not a pending request exists (it used to reveal that through a `notified` count). |

Effect to expect: an admin who has not set up the authenticator app now gets "Complete the authenticator check first." from these functions.
Today 3 of 4 admins have an authenticator; the other 9 reviewers and 2 viewers do not.

## Delete these (unused)
| Function | Why |
|---|---|
| `send-login-code`, `verify-login-code` | Nothing calls them; TOTP replaced the emailed code. `login_codes` holds 4 expired rows and can be dropped. In git: delete both folders. |
| `close-stale-sessions` | The cron job of the same name now does this in SQL. |
| `disable-team-member` | Nothing in the portal calls it, and it could not work: `auth.admin.signOut()` takes a login token, and the function passes it a user id. |
| `send-task-reminders` | Replaced by the SQL job above. |
Supabase dashboard: Edge Functions, open each function, Delete.

## Still open
| # | Function | Finding | Severity |
|---|---|---|---|
| 9 | send-application-email | Public, and only acts on an application from the last 30 min, but has no once-only guard. Anyone can submit an application (no CAPTCHA) and call it in a loop, or enter someone else's email, and each call sends two emails. Fix: a `confirmation_sent_at` column claimed atomically before sending, plus a CAPTCHA on the careers form. | Medium |
| 10 | notify-admins-new-member-request | No once-only guard, so one real pending request lets a caller email every admin repeatedly for 24 h. Fix: an `admins_notified_at` flag on the request. | Medium |
| 13 | notify-member-application-decision | The role shown in the approval email comes from the request body, not the database. | Low |
| 14 | invite-team-member | Validates `role` but never uses it. Confirm the portal records it, or invited people get the default role. | Low |
| 15 | most functions | cors/json/esc/likeEscape/requireAdmin are copy-pasted. Move them to `supabase/functions/_shared/` once you deploy with the CLI. | Cleanup |
| 8 | cron | Check the Supabase Vault option if you add any new job that needs a secret. | Info |
