begin;
create table public.projects (
    owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    id uuid not null,
    name text not null check (length(trim(name)) > 0),
    automaton_type text not null check (automaton_type in ('FA','MEALY')),
    model_data jsonb not null check (jsonb_typeof(model_data) = 'object'),
    updated_at timestamptz not null default now(),
    primary key (owner_id, id)
);
alter table public.projects enable row level security;
revoke all on public.projects from public, anon, authenticated;
grant select, insert, update, delete on public.projects to authenticated;
create policy own_projects on public.projects for all to authenticated
using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
commit;
