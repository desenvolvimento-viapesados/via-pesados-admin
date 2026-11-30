-- A fila de posts da PRÓPRIA Via Pesados nas redes (Instagram e Facebook).
-- Cada linha é um post com dia, hora, mídia e legenda. Só sai o que o dono aprovou.
-- Quem publica é a rotina social-publicar; quem fala com a Meta é o servidor do
-- sistema do lojista (social-executar), onde mora a chave da página.
-- Só o servidor lê e grava: RLS ligada e nenhuma política.
create table if not exists public.social_posts (
  id uuid primary key default gen_random_uuid(),
  publicar_em timestamptz not null,
  tipo text not null check (tipo in ('imagem', 'carrossel', 'video')),
  titulo text not null,
  legenda text not null default '',
  midias text[] not null check (array_length(midias, 1) between 1 and 10),
  capa text,
  canais text[] not null default '{instagram,facebook}',
  status text not null default 'aguardando'
    check (status in ('aguardando', 'aprovado', 'segurado', 'publicando', 'publicado', 'erro')),
  estado jsonb not null default '{}'::jsonb,
  erro text,
  travado_ate timestamptz,
  previa_enviada_em timestamptz,
  decidido_em timestamptz,
  publicado_em timestamptz,
  criado_em timestamptz not null default now()
);
create index if not exists social_posts_na_fila on public.social_posts (publicar_em) where status in ('aprovado', 'publicando');
alter table public.social_posts enable row level security;

-- A Meta baixa a mídia por endereço público; por isso o balde é aberto para leitura.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('social', 'social', true, 209715200, array['image/jpeg', 'image/png', 'video/mp4'])
on conflict (id) do nothing;

-- Publica o que venceu (a cada 5 min) e manda ao dono, às 20h de Brasília, os posts de amanhã.
select cron.unschedule(jobname) from cron.job where jobname in ('social-publicar', 'social-previa');
select cron.schedule('social-publicar', '*/5 * * * *', $$select public.chamar_rotina('social-publicar', '{}'::jsonb);$$);
select cron.schedule('social-previa', '0 23 * * *', $$select public.chamar_rotina('social-previa', '{}'::jsonb);$$);
