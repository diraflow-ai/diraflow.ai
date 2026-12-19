-- Re-creates the EMPTY login_codes table (the 4 expired rows are not restored). RLS on, no policies, so only the
-- service role can use it, exactly as before.
create table if not exists public.login_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  code text not null,
  expires_at timestamptz not null,
  created_at timestamptz default now()
);
alter table public.login_codes enable row level security;
