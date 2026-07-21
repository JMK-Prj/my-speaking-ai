create extension if not exists pgcrypto;

create table if not exists public.supabase_connection_tests (
	id uuid primary key default gen_random_uuid(),
	note text not null check (char_length(note) <= 240),
	client_user_agent text,
	created_at timestamptz not null default now()
);

alter table public.supabase_connection_tests enable row level security;

drop policy if exists "Allow anon select connection test rows" on public.supabase_connection_tests;
create policy "Allow anon select connection test rows"
	on public.supabase_connection_tests
	for select
	to anon
	using (true);

drop policy if exists "Allow anon insert connection test rows" on public.supabase_connection_tests;
create policy "Allow anon insert connection test rows"
	on public.supabase_connection_tests
	for insert
	to anon
	with check (true);

grant usage on schema public to anon;
grant select, insert on public.supabase_connection_tests to anon;

comment on table public.supabase_connection_tests is
	'Temporary table for checking SvelteKit to Supabase connectivity.';
