-- Dias sem reunião (dono, 03/12/2026: "o davi não pode marcar reuniões amanhã").
-- Datas em que o Davi não oferece nem aceita reunião, além dos dias da semana.
alter table public.assistente_config
  add column if not exists dias_sem_reuniao date[] not null default '{}';
