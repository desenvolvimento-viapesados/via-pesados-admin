create table if not exists public.dominio_antes (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id) on delete cascade,
  dominio text not null,
  registros jsonb not null,
  criado_em timestamptz not null default now()
);
alter table public.dominio_antes enable row level security;
revoke all on public.dominio_antes from anon, authenticated;
create index if not exists dominio_antes_cliente on public.dominio_antes (client_id, criado_em);
