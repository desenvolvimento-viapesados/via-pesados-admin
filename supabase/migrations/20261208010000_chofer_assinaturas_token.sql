-- Checkout próprio do Chofer (08/12/2026): a página guarda um token longo e aleatório da tentativa
-- (não o id da linha, que vai no externalReference do Asaas). Quem tem o token vê só o Pix/boleto
-- daquela tentativa e paga. recorrencia_cartao: ele autorizou o débito automático no cartão.
alter table public.chofer_assinaturas add column if not exists recorrencia_cartao boolean not null default false;
alter table public.chofer_assinaturas add column if not exists token text;
alter table public.chofer_assinaturas alter column token set default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
update public.chofer_assinaturas set token = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') where token is null;
alter table public.chofer_assinaturas alter column token set not null;
create unique index if not exists chofer_assinaturas_token_idx on public.chofer_assinaturas (token);
