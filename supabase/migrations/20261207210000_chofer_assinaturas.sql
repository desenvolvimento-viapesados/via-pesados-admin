-- Assinaturas do Chofer (07/12/2026, pedido do dono): a página de vendas vai direto para o pagamento.
--
-- Cada linha é quem preencheu nome, CPF e WhatsApp em /chofer/assinar. A função chofer-assinar cria o
-- cliente e a assinatura mensal de R$ 49,90 no Asaas; o asaas-webhook põe o status em dia.
-- O WhatsApp é o número em que o motorista vai falar com o Chofer.
--
-- Só as funções (chave de serviço) mexem aqui: RLS ligada, sem policy, nada para anon/authenticated.

create table if not exists public.chofer_assinaturas (
  id                    uuid primary key default gen_random_uuid(),
  nome                  text not null,
  cpf                   text not null,
  whatsapp              text not null,
  status                text not null default 'aguardando' check (status in ('aguardando', 'pago', 'atrasado', 'cancelado')),
  valor                 numeric(10,2) not null default 49.90,
  asaas_customer_id     text,
  asaas_subscription_id text,
  asaas_payment_id      text,
  link_pagamento        text,
  pago_em               timestamptz,
  criado_em             timestamptz not null default now(),
  atualizado_em         timestamptz not null default now()
);
create index if not exists chofer_assinaturas_cpf_idx on public.chofer_assinaturas (cpf);
create index if not exists chofer_assinaturas_customer_idx on public.chofer_assinaturas (asaas_customer_id);

alter table public.chofer_assinaturas enable row level security;
revoke all on table public.chofer_assinaturas from public, anon, authenticated;
grant select, insert, update, delete on table public.chofer_assinaturas to service_role;
