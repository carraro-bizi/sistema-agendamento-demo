-- =====================================================================
--  Demo 2 — Sistema de Agendamento
--  Schema completo, revisado e endurecido. Rodar de uma vez no
--  Supabase → SQL Editor.
--
--  Modelo de segurança:
--    · anon (público) NÃO tem nenhum privilégio nas tabelas.
--      Todo o fluxo público passa por 3 funções SECURITY DEFINER que
--      devolvem apenas o mínimo necessário e validam tudo no servidor.
--    · authenticated (o dono) enxerga e edita SOMENTE as próprias linhas.
-- =====================================================================

-- ATENÇÃO: os drops abaixo APAGAM os dados existentes. Eles estão aqui
-- para o primeiro setup e para permitir re-execução limpa. Se você já
-- tiver agendamentos reais, remova esta seção antes de rodar.
drop function if exists public.criar_agendamento(uuid, text, text, date, time);
drop function if exists public.horarios_ocupados(uuid, date);
drop function if exists public.agenda_publica();
drop table if exists public.agendamentos;
drop table if exists public.disponibilidade;


-- ---------------------------------------------------------------------
-- 1. Tabelas
-- ---------------------------------------------------------------------

create table public.disponibilidade (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid()
                     references auth.users(id) on delete cascade,
  dia_semana       int  not null check (dia_semana between 0 and 6), -- 0 = domingo
  hora_inicio      time not null,
  hora_fim         time not null,
  duracao_slot_min int  not null default 30
                     check (duracao_slot_min between 5 and 480),
  constraint disponibilidade_janela_valida check (hora_fim > hora_inicio)
);

create index disponibilidade_user_dia_idx
  on public.disponibilidade (user_id, dia_semana);

create table public.agendamentos (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  cliente_nome    text not null
                    check (char_length(btrim(cliente_nome)) between 2 and 120),
  cliente_contato text not null
                    check (char_length(btrim(cliente_contato)) between 5 and 120),
  data            date not null,
  hora            time not null,
  status          text not null default 'confirmado'
                    check (status in ('confirmado','cancelado')),
  created_at      timestamptz not null default now()
);

-- Um slot só pode ter UM agendamento CONFIRMADO.
-- Índice PARCIAL de propósito: com `unique (user_id, data, hora)` simples,
-- um horário cancelado continuaria bloqueado para sempre — a vaga nunca
-- voltaria a ser vendável.
create unique index agendamentos_slot_confirmado_idx
  on public.agendamentos (user_id, data, hora)
  where status = 'confirmado';

create index agendamentos_user_data_idx
  on public.agendamentos (user_id, data);


-- ---------------------------------------------------------------------
-- 2. RLS — o dono, e só o dono, mexe nas próprias linhas
-- ---------------------------------------------------------------------

alter table public.disponibilidade enable row level security;
alter table public.agendamentos   enable row level security;

create policy "disp_owner_select" on public.disponibilidade
  for select to authenticated using (auth.uid() = user_id);
create policy "disp_owner_insert" on public.disponibilidade
  for insert to authenticated with check (auth.uid() = user_id);
create policy "disp_owner_update" on public.disponibilidade
  for update to authenticated using (auth.uid() = user_id)
                                with check (auth.uid() = user_id);
create policy "disp_owner_delete" on public.disponibilidade
  for delete to authenticated using (auth.uid() = user_id);

create policy "agend_owner_select" on public.agendamentos
  for select to authenticated using (auth.uid() = user_id);
create policy "agend_owner_insert" on public.agendamentos
  for insert to authenticated with check (auth.uid() = user_id);
create policy "agend_owner_update" on public.agendamentos
  for update to authenticated using (auth.uid() = user_id)
                                with check (auth.uid() = user_id);
create policy "agend_owner_delete" on public.agendamentos
  for delete to authenticated using (auth.uid() = user_id);


-- ---------------------------------------------------------------------
-- 3. Privilégios de tabela (defesa em profundidade)
--    O Supabase concede tudo a anon/authenticated por padrão. Aqui o
--    anon perde o acesso às tabelas por completo: mesmo que uma policy
--    seja escrita errada no futuro, não existe caminho de leitura.
-- ---------------------------------------------------------------------

revoke all on public.disponibilidade from anon;
revoke all on public.agendamentos   from anon;

grant select, insert, update, delete on public.disponibilidade to authenticated;
grant select, insert, update, delete on public.agendamentos   to authenticated;


-- ---------------------------------------------------------------------
-- 4. API pública (SECURITY DEFINER, sem PII)
-- ---------------------------------------------------------------------

-- 4.1 Expediente do dono da agenda.
-- O dono é resolvido no servidor (usuário mais antigo que tenha
-- disponibilidade cadastrada), então um estranho que se cadastre no
-- projeto não consegue sequestrar a página pública.
create or replace function public.agenda_publica()
returns table (
  prof_id          uuid,
  dia_semana       int,
  hora_inicio      time,
  hora_fim         time,
  duracao_slot_min int
)
language sql
stable
security definer
set search_path = ''
as $$
  with dono as (
    select u.id
    from auth.users u
    where exists (
      select 1 from public.disponibilidade d where d.user_id = u.id
    )
    order by u.created_at
    limit 1
  )
  select d.user_id, d.dia_semana, d.hora_inicio, d.hora_fim, d.duracao_slot_min
  from public.disponibilidade d
  join dono on dono.id = d.user_id
  order by d.dia_semana, d.hora_inicio;
$$;

-- 4.2 Horários ocupados de UM dia. Devolve só a hora — nunca nome/contato.
-- Bloqueia consulta a datas passadas para não virar um oráculo de
-- histórico de movimento do negócio.
create or replace function public.horarios_ocupados(p_prof_id uuid, p_dia date)
returns table (hora time)
language sql
stable
security definer
set search_path = ''
as $$
  select a.hora
  from public.agendamentos a
  where a.user_id = p_prof_id
    and a.data = p_dia
    and a.status = 'confirmado'
    and p_dia >= ((now() at time zone 'America/Sao_Paulo')::date - 1);
$$;

-- 4.3 Criação de agendamento pelo público.
-- Único caminho de escrita do anon. Valida TUDO no servidor: o cliente
-- não escolhe user_id, status, created_at nem horário fora da grade.
create or replace function public.criar_agendamento(
  p_prof_id uuid,
  p_nome    text,
  p_contato text,
  p_dia     date,
  p_hora    time
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_hoje    date := (now() at time zone 'America/Sao_Paulo')::date;
  v_agora   time := (now() at time zone 'America/Sao_Paulo')::time;
  v_nome    text := btrim(coalesce(p_nome, ''));
  v_contato text := btrim(coalesce(p_contato, ''));
  v_min     int;
  v_id      uuid;
begin
  if char_length(v_nome) < 2 or char_length(v_nome) > 120 then
    raise exception 'Informe um nome válido.' using errcode = 'P0001';
  end if;

  if char_length(v_contato) < 5 or char_length(v_contato) > 120 then
    raise exception 'Informe um telefone ou email válido.' using errcode = 'P0001';
  end if;

  if p_prof_id is null or p_dia is null or p_hora is null then
    raise exception 'Dados do agendamento incompletos.' using errcode = 'P0001';
  end if;

  if extract(second from p_hora) <> 0 then
    raise exception 'Horário inválido.' using errcode = 'P0001';
  end if;

  if p_dia < v_hoje then
    raise exception 'Não é possível agendar em uma data passada.' using errcode = 'P0001';
  end if;

  if p_dia = v_hoje and p_hora <= v_agora then
    raise exception 'Esse horário já passou. Escolha outro.' using errcode = 'P0001';
  end if;

  if p_dia > v_hoje + 90 then
    raise exception 'Agendamentos são aceitos com até 90 dias de antecedência.'
      using errcode = 'P0001';
  end if;

  -- O horário precisa cair exatamente na grade de expediente do dia.
  -- Comparação em minutos inteiros: somar interval a `time` daria a volta
  -- na meia-noite e aceitaria horário inválido.
  v_min := (extract(epoch from p_hora) / 60)::int;

  if not exists (
    select 1
    from public.disponibilidade d
    where d.user_id = p_prof_id
      and d.dia_semana = extract(dow from p_dia)::int
      and v_min >= (extract(epoch from d.hora_inicio) / 60)::int
      and v_min + d.duracao_slot_min <= (extract(epoch from d.hora_fim) / 60)::int
      and mod(v_min - (extract(epoch from d.hora_inicio) / 60)::int,
              d.duracao_slot_min) = 0
  ) then
    raise exception 'Esse horário não faz parte da agenda de atendimento.'
      using errcode = 'P0001';
  end if;

  -- Trava simples anti-abuso: no máximo 3 horários futuros por contato.
  if (
    select count(*)
    from public.agendamentos a
    where a.user_id = p_prof_id
      and lower(btrim(a.cliente_contato)) = lower(v_contato)
      and a.status = 'confirmado'
      and a.data >= v_hoje
  ) >= 3 then
    raise exception 'Você já tem 3 horários marcados. Cancele um antes de marcar outro.'
      using errcode = 'P0001';
  end if;

  -- Corrida de dois clientes no mesmo slot: o índice parcial único
  -- resolve, e o 23505 sobe para o frontend como conflito.
  insert into public.agendamentos
    (user_id, cliente_nome, cliente_contato, data, hora, status)
  values
    (p_prof_id, v_nome, v_contato, p_dia, p_hora, 'confirmado')
  returning id into v_id;

  return v_id;
end;
$$;


-- ---------------------------------------------------------------------
-- 5. Permissão de execução
--    Funções nascem executáveis por PUBLIC no Postgres — revogar antes
--    de conceder é o que torna a lista explícita.
-- ---------------------------------------------------------------------

revoke all on function public.agenda_publica()                      from public;
revoke all on function public.horarios_ocupados(uuid, date)         from public;
revoke all on function public.criar_agendamento(uuid, text, text, date, time) from public;

grant execute on function public.agenda_publica()              to anon, authenticated;
grant execute on function public.horarios_ocupados(uuid, date) to anon, authenticated;
grant execute on function public.criar_agendamento(uuid, text, text, date, time)
  to anon, authenticated;

notify pgrst, 'reload schema';
