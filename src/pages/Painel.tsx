import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Agendamento, Disponibilidade } from '../lib/types'
import {
  addDias,
  formatarDataCurta,
  horaCurta,
  isoData,
  NOMES_DIAS,
} from '../lib/datas'
import { popularDadosExemplo } from '../lib/seed'
import {
  BadgeStatus,
  Card,
  EstadoErro,
  EstadoVazio,
  Skeleton,
} from '../components/ui'

type Aba = 'agenda' | 'disponibilidade'

export default function Painel() {
  const navigate = useNavigate()
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [aba, setAba] = useState<Aba>('agenda')

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      if (!data.session) navigate('/login', { replace: true })
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_ev, s) => {
      setSession(s)
      if (!s) navigate('/login', { replace: true })
    })
    return () => sub.subscription.unsubscribe()
  }, [navigate])

  async function sair() {
    await supabase.auth.signOut()
  }

  if (session === undefined) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8">
        <Skeleton className="mb-6 h-8 w-48" />
        <div className="grid gap-4 sm:grid-cols-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      </div>
    )
  }
  if (!session) return null

  return (
    <div className="mx-auto min-h-screen max-w-5xl px-4 py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink">
            Painel da agenda
          </h1>
          <p className="mt-0.5 text-sm text-muted">{session.user.email}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/"
            className="rounded-field border border-line bg-surface px-3 py-2 text-sm font-medium text-muted transition-colors hover:text-ink"
          >
            Ver página pública
          </Link>
          <button
            type="button"
            onClick={() => void sair()}
            className="rounded-field border border-line bg-surface px-3 py-2 text-sm font-medium text-muted transition-colors hover:text-ink"
          >
            Sair
          </button>
        </div>
      </header>

      <nav className="mb-6 flex gap-1 rounded-card border border-line bg-surface p-1">
        {(
          [
            ['agenda', 'Agenda'],
            ['disponibilidade', 'Disponibilidade'],
          ] as Array<[Aba, string]>
        ).map(([id, rotulo]) => (
          <button
            key={id}
            type="button"
            aria-pressed={aba === id}
            onClick={() => setAba(id)}
            className={`flex-1 rounded-field px-4 py-2 text-sm font-medium transition-colors ${
              aba === id
                ? 'bg-accent text-white'
                : 'text-muted hover:text-ink'
            }`}
          >
            {rotulo}
          </button>
        ))}
      </nav>

      {aba === 'agenda' ? (
        <AbaAgenda userId={session.user.id} />
      ) : (
        <AbaDisponibilidade userId={session.user.id} />
      )}
    </div>
  )
}

/* ---------------------------------- Agenda --------------------------------- */

function AbaAgenda({ userId }: { userId: string }) {
  const [agendamentos, setAgendamentos] = useState<Agendamento[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [filtroData, setFiltroData] = useState('')
  const [filtroStatus, setFiltroStatus] = useState<
    'todos' | 'confirmado' | 'cancelado'
  >('todos')
  const [cancelandoId, setCancelandoId] = useState<string | null>(null)
  const [populando, setPopulando] = useState(false)
  const [avisoSeed, setAvisoSeed] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    setErro(null)
    const { data, error } = await supabase
      .from('agendamentos')
      .select('*')
      .eq('user_id', userId)
      .order('data', { ascending: true })
      .order('hora', { ascending: true })
    if (error) {
      setErro('Não foi possível carregar os agendamentos.')
      return
    }
    setAgendamentos(data ?? [])
  }, [userId])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const filtrados = useMemo(() => {
    if (!agendamentos) return []
    return agendamentos.filter(
      (a) =>
        (filtroData === '' || a.data === filtroData) &&
        (filtroStatus === 'todos' || a.status === filtroStatus)
    )
  }, [agendamentos, filtroData, filtroStatus])

  const resumo = useMemo(() => {
    if (!agendamentos) return null
    const hoje = isoData(new Date())
    const em7 = isoData(addDias(new Date(), 7))
    return {
      total: agendamentos.length,
      confirmados: agendamentos.filter((a) => a.status === 'confirmado').length,
      proximos7: agendamentos.filter(
        (a) => a.status === 'confirmado' && a.data >= hoje && a.data <= em7
      ).length,
    }
  }, [agendamentos])

  async function cancelar(id: string) {
    setCancelandoId(id)
    const { error } = await supabase
      .from('agendamentos')
      .update({ status: 'cancelado' })
      .eq('id', id)
    setCancelandoId(null)
    if (error) {
      setErro('Não foi possível cancelar o agendamento.')
      return
    }
    setAgendamentos(
      (atual) =>
        atual?.map((a) =>
          a.id === id ? { ...a, status: 'cancelado' as const } : a
        ) ?? null
    )
  }

  async function popular() {
    setPopulando(true)
    setAvisoSeed(null)
    try {
      await popularDadosExemplo(userId)
      setAvisoSeed('Dados de exemplo criados com sucesso.')
      await carregar()
    } catch {
      setAvisoSeed('Não foi possível popular os dados de exemplo.')
    } finally {
      setPopulando(false)
    }
  }

  if (erro) {
    return (
      <Card>
        <EstadoErro mensagem={erro} onTentarNovamente={() => void carregar()} />
      </Card>
    )
  }

  if (agendamentos === null || resumo === null) {
    return (
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <Skeleton className="h-64" />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <CardResumo rotulo="Total de agendamentos" valor={resumo.total} />
        <CardResumo rotulo="Confirmados" valor={resumo.confirmados} destaque />
        <CardResumo rotulo="Próximos 7 dias" valor={resumo.proximos7} />
      </div>

      <Card className="p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label
                htmlFor="filtro-data"
                className="mb-1 block text-xs font-medium text-muted"
              >
                Filtrar por data
              </label>
              <input
                id="filtro-data"
                type="date"
                value={filtroData}
                onChange={(e) => setFiltroData(e.target.value)}
                className="rounded-field border border-line bg-surface px-3 py-2 font-mono text-sm text-ink"
              />
            </div>
            <div>
              <label
                htmlFor="filtro-status"
                className="mb-1 block text-xs font-medium text-muted"
              >
                Status
              </label>
              <select
                id="filtro-status"
                value={filtroStatus}
                onChange={(e) =>
                  setFiltroStatus(e.target.value as typeof filtroStatus)
                }
                className="rounded-field border border-line bg-surface px-3 py-2 text-sm text-ink"
              >
                <option value="todos">Todos</option>
                <option value="confirmado">Confirmados</option>
                <option value="cancelado">Cancelados</option>
              </select>
            </div>
            {(filtroData !== '' || filtroStatus !== 'todos') && (
              <button
                type="button"
                onClick={() => {
                  setFiltroData('')
                  setFiltroStatus('todos')
                }}
                className="rounded-field px-3 py-2 text-sm font-medium text-accent hover:underline"
              >
                Limpar filtros
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => void popular()}
            disabled={populando}
            className="rounded-field border border-line bg-surface px-3 py-2 text-sm font-medium text-muted transition-colors hover:text-ink disabled:opacity-60"
          >
            {populando ? 'Populando…' : 'Popular dados de exemplo'}
          </button>
        </div>

        {avisoSeed && (
          <div
            role="status"
            className="mb-4 rounded-field border border-line bg-bg px-3 py-2 text-sm text-ink"
          >
            {avisoSeed}
          </div>
        )}

        {filtrados.length === 0 ? (
          <EstadoVazio
            titulo={
              agendamentos.length === 0
                ? 'Nenhum agendamento ainda'
                : 'Nada encontrado com esses filtros'
            }
            descricao={
              agendamentos.length === 0
                ? 'Quando um cliente agendar pela página pública, ele aparece aqui. Você também pode popular dados de exemplo.'
                : 'Ajuste a data ou o status para ver outros agendamentos.'
            }
          />
        ) : (
          <>
            {/* Desktop: tabela */}
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-xs text-muted">
                    <th className="pb-2 pr-4 font-medium">Data</th>
                    <th className="pb-2 pr-4 font-medium">Hora</th>
                    <th className="pb-2 pr-4 font-medium">Cliente</th>
                    <th className="pb-2 pr-4 font-medium">Contato</th>
                    <th className="pb-2 pr-4 font-medium">Status</th>
                    <th className="pb-2 font-medium">
                      <span className="sr-only">Ações</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtrados.map((a) => (
                    <tr key={a.id} className="border-b border-line/60">
                      <td className="py-3 pr-4 font-mono">
                        {formatarDataCurta(a.data)}
                      </td>
                      <td className="py-3 pr-4 font-mono">
                        {horaCurta(a.hora)}
                      </td>
                      <td className="py-3 pr-4 font-medium text-ink">
                        {a.cliente_nome}
                      </td>
                      <td className="py-3 pr-4 text-muted">
                        {a.cliente_contato}
                      </td>
                      <td className="py-3 pr-4">
                        <BadgeStatus status={a.status} />
                      </td>
                      <td className="py-3 text-right">
                        {a.status === 'confirmado' && (
                          <BotaoCancelar
                            onClick={() => void cancelar(a.id)}
                            carregando={cancelandoId === a.id}
                          />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile: cards empilhados */}
            <ul className="flex flex-col gap-3 sm:hidden">
              {filtrados.map((a) => (
                <li
                  key={a.id}
                  className="rounded-field border border-line bg-bg p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-semibold text-ink">
                      {formatarDataCurta(a.data)} · {horaCurta(a.hora)}
                    </span>
                    <BadgeStatus status={a.status} />
                  </div>
                  <p className="mt-2 text-sm font-medium text-ink">
                    {a.cliente_nome}
                  </p>
                  <p className="text-sm text-muted">{a.cliente_contato}</p>
                  {a.status === 'confirmado' && (
                    <div className="mt-3">
                      <BotaoCancelar
                        onClick={() => void cancelar(a.id)}
                        carregando={cancelandoId === a.id}
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </div>
  )
}

function CardResumo({
  rotulo,
  valor,
  destaque = false,
}: {
  rotulo: string
  valor: number
  destaque?: boolean
}) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium text-muted">{rotulo}</p>
      <p
        className={`mt-1 font-mono text-3xl font-semibold ${
          destaque ? 'text-ok' : 'text-ink'
        }`}
      >
        {valor}
      </p>
    </Card>
  )
}

function BotaoCancelar({
  onClick,
  carregando,
}: {
  onClick: () => void
  carregando: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={carregando}
      className="rounded-field border border-line px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-off hover:text-ink disabled:opacity-60"
    >
      {carregando ? 'Cancelando…' : 'Cancelar'}
    </button>
  )
}

/* ------------------------------ Disponibilidade ----------------------------- */

function AbaDisponibilidade({ userId }: { userId: string }) {
  const [linhas, setLinhas] = useState<Disponibilidade[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [dias, setDias] = useState<Set<number>>(new Set([1, 2, 3, 4, 5]))
  const [inicio, setInicio] = useState('09:00')
  const [fim, setFim] = useState('18:00')
  const [duracao, setDuracao] = useState(30)
  const [salvando, setSalvando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    setErro(null)
    const { data, error } = await supabase
      .from('disponibilidade')
      .select('*')
      .eq('user_id', userId)
      .order('dia_semana')
    if (error) {
      setErro('Não foi possível carregar a disponibilidade.')
      return
    }
    setLinhas(data ?? [])
    if (data && data.length > 0) {
      setDias(new Set(data.map((d) => d.dia_semana)))
      setInicio(data[0].hora_inicio.slice(0, 5))
      setFim(data[0].hora_fim.slice(0, 5))
      setDuracao(data[0].duracao_slot_min)
    }
  }, [userId])

  useEffect(() => {
    void carregar()
  }, [carregar])

  function alternarDia(dia: number) {
    setDias((atual) => {
      const novo = new Set(atual)
      if (novo.has(dia)) novo.delete(dia)
      else novo.add(dia)
      return novo
    })
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    setAviso(null)
    if (dias.size === 0) {
      setAviso('Selecione pelo menos um dia da semana.')
      return
    }
    if (fim <= inicio) {
      setAviso('O horário de fim deve ser depois do início.')
      return
    }
    setSalvando(true)
    const { error: erroDelete } = await supabase
      .from('disponibilidade')
      .delete()
      .eq('user_id', userId)
    if (erroDelete) {
      setSalvando(false)
      setAviso('Não foi possível salvar. Tente novamente.')
      return
    }
    const novas = [...dias].sort().map((dia) => ({
      user_id: userId,
      dia_semana: dia,
      hora_inicio: inicio,
      hora_fim: fim,
      duracao_slot_min: duracao,
    }))
    const { error: erroInsert } = await supabase
      .from('disponibilidade')
      .insert(novas)
    setSalvando(false)
    if (erroInsert) {
      setAviso('Não foi possível salvar. Tente novamente.')
      return
    }
    setAviso('Disponibilidade salva com sucesso.')
    await carregar()
  }

  if (erro) {
    return (
      <Card>
        <EstadoErro mensagem={erro} onTentarNovamente={() => void carregar()} />
      </Card>
    )
  }

  if (linhas === null) {
    return <Skeleton className="h-80" />
  }

  return (
    <Card className="p-4 sm:p-6">
      <h2 className="font-display text-base font-semibold text-ink">
        Horários de atendimento
      </h2>
      <p className="mt-1 text-sm text-muted">
        Defina os dias e o expediente. Os horários livres da página pública são
        calculados a partir daqui.
      </p>

      {linhas.length === 0 && (
        <div className="mt-4 rounded-field border border-line bg-bg px-3 py-2 text-sm text-muted">
          Você ainda não configurou sua disponibilidade — a página pública fica
          sem horários até salvar.
        </div>
      )}

      <form onSubmit={salvar} className="mt-6 flex flex-col gap-6">
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">
            Dias da semana
          </legend>
          <div className="flex flex-wrap gap-2">
            {NOMES_DIAS.map((nome, dia) => {
              const ativo = dias.has(dia)
              return (
                <button
                  key={dia}
                  type="button"
                  aria-pressed={ativo}
                  onClick={() => alternarDia(dia)}
                  className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
                    ativo
                      ? 'border-accent bg-accent text-white'
                      : 'border-line bg-surface text-muted hover:border-accent hover:text-accent'
                  }`}
                >
                  {nome}
                </button>
              )
            })}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="inicio"
              className="mb-1 block text-sm font-medium text-ink"
            >
              Início
            </label>
            <input
              id="inicio"
              type="time"
              required
              value={inicio}
              onChange={(e) => setInicio(e.target.value)}
              className="w-full rounded-field border border-line bg-surface px-3 py-2 font-mono text-sm text-ink"
            />
          </div>
          <div>
            <label
              htmlFor="fim"
              className="mb-1 block text-sm font-medium text-ink"
            >
              Fim
            </label>
            <input
              id="fim"
              type="time"
              required
              value={fim}
              onChange={(e) => setFim(e.target.value)}
              className="w-full rounded-field border border-line bg-surface px-3 py-2 font-mono text-sm text-ink"
            />
          </div>
          <div>
            <label
              htmlFor="duracao"
              className="mb-1 block text-sm font-medium text-ink"
            >
              Duração do slot
            </label>
            <select
              id="duracao"
              value={duracao}
              onChange={(e) => setDuracao(Number(e.target.value))}
              className="w-full rounded-field border border-line bg-surface px-3 py-2 font-mono text-sm text-ink"
            >
              <option value={15}>15 min</option>
              <option value={30}>30 min</option>
              <option value={45}>45 min</option>
              <option value={60}>60 min</option>
            </select>
          </div>
        </div>

        {aviso && (
          <div
            role="status"
            className="rounded-field border border-line bg-bg px-3 py-2 text-sm text-ink"
          >
            {aviso}
          </div>
        )}

        <button
          type="submit"
          disabled={salvando}
          className="self-start rounded-field bg-accent px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent/90 disabled:opacity-60"
        >
          {salvando ? 'Salvando…' : 'Salvar disponibilidade'}
        </button>
      </form>
    </Card>
  )
}
