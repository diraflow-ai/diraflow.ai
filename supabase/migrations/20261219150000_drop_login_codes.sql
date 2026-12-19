-- The emailed login code was replaced by authenticator-app (TOTP) login. send-login-code and verify-login-code are
-- deleted, nothing else reads this table (no policy, view, function, cron job or foreign key points at it), and it held
-- only 4 expired rows. Already applied to production on 2026-12-19.
drop table if exists public.login_codes;
