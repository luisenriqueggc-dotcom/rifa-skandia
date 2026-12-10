create table if not exists public.electric_raffle (
  id integer primary key check (id = 1),
  version bigint not null default 0,
  state jsonb not null default '{}'::jsonb
);

alter table public.electric_raffle enable row level security;
revoke all on table public.electric_raffle from public, anon, authenticated;
grant select, update, insert on table public.electric_raffle to service_role;

insert into public.electric_raffle (id) values (1) on conflict (id) do nothing;
notify pgrst, 'reload schema';
