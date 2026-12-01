-- SONORA account library. Run this in the Supabase SQL Editor.
create table if not exists public.user_library (
 user_id uuid primary key references auth.users(id) on delete cascade,
 favorites jsonb not null default '[]'::jsonb,
 playlists jsonb not null default '[]'::jsonb,
 history jsonb not null default '[]'::jsonb,
 updated_at timestamptz not null default now()
);
alter table public.user_library enable row level security;
drop policy if exists "Users can read their own SONORA library" on public.user_library;
create policy "Users can read their own SONORA library" on public.user_library for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users can insert their own SONORA library" on public.user_library;
create policy "Users can insert their own SONORA library" on public.user_library for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users can update their own SONORA library" on public.user_library;
create policy "Users can update their own SONORA library" on public.user_library for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update on public.user_library to authenticated;
