import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import type { BlocoPublico } from '../lib/types'
import {
  agoraHM,
  formatarDataLonga,
  gerarSlots,
  horaCurta,
  isoData,
  parseIso,
} from '../lib/datas'
import { Card, EstadoErro, EstadoVazio, Skeleton } from '../components/ui'

const DIAS_CABECALHO = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

type Etapa = 'calendario' | 'formulario' | 'confirmado'

export default function Agendar() {
  const [disponibilidade, setDisponibilidade] = useState<
    BlocoPublico[] | null
  >(null)
  const [erro, setErro] = useState<string | null>(null)

  const hoje = useMemo(() => {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    return d
  }, [])

  const [mesCursor, setMesCursor] = useState(
    () => new Date(hoje.getFullYear(), hoje.getMonth(), 1)
  )
  const [diaSelecionado, setDiaSelecionado] = useState<string | null>(null)
  // null = carregando os ocupados do dia via RPC (sem PII: só horários)
  const [ocupadosDia, setOcupadosDia] = useState<Set<string> | null>(null)
  const [horaSelecionada, setHoraSelecionada] = useState<string | null>(null)
  const [etapa, setEtapa] = useState<Etapa>('calendario')

  const [nome, setNome] = useState('')
  const [contato, setContato] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erroEnvio, setErroEnvio] = useState<string | null>(null)

  const ownerId = disponibilidade?.[0]?.prof_id ?? null

  const carregarDisponibilidade = useCallback(async () => {
    setErro(null)
    setDisponibilidade(null)
    const { data, error } = await supabase.rpc('agenda_publica')
    if (error) {
      setErro('Não foi possível carregar a agenda. Verifique sua conexão.')
      return
    }
    setDisponibilidade((data ?? []) as BlocoPublico[])
  }, [])

  const carregarOcupadosDia = useCallback(
    async (iso: string, profId: string) => {
      setOcupadosDia(null)
      const { data, error } = await supabase.rpc('horarios_ocupados', {
        p_prof_id: profId,
        p_dia: iso,
      })
      if (error) {
        setErro('Não foi possível carregar os horários deste dia.')
        return
      }
      setOcupadosDia(
        new Set(
          ((data ?? []) as Array<{ hora: string }>).map((r) =>
            horaCurta(r.hora)
          )
        )
      )
    },
    []
  )

  useEffect(() => {
    void carregarDisponibilidade()
  }, [carregarDisponibilidade])

  useEffect(() => {
    if (diaSelecionado && ownerId) {
      void carregarOcupadosDia(diaSelecionado, ownerId)
    }
  }, [diaSelecionado, ownerId, carregarOcupadosDia])

  /** O dia tem expediente e ainda cabe horário (não considera ocupação — essa vem da RPC ao clicar). */
  const diaTemExpediente = useCallback(
    (iso: string): boolean => {
      if (!disponibilidade) return false
      const dia = parseIso(iso)
      if (dia < hoje) return false
      const blocos = disponibilidade.filter(
        (d) => d.dia_semana === dia.getDay()
      )
      if (blocos.length === 0) return false
      if (iso !== isoData(hoje)) return true
      const agora = agoraHM()
      return blocos.some((b) =>
        gerarSlots(b.hora_inicio, b.hora_fim, b.duracao_slot_min).some(
          (h) => h > agora
        )
      )
    },
    [disponibilidade, hoje]
  )

  /** Horários livres do dia selecionado: expediente menos ocupados (RPC) menos horários já passados. */
  const slotsLivres = useMemo(() => {
    if (!disponibilidade || !diaSelecionado || ocupadosDia === null) return null
    const dia = parseIso(diaSelecionado)
    const blocos = disponibilidade.filter((d) => d.dia_semana === dia.getDay())
    const ehHoje = diaSelecionado === isoData(hoje)
    const agora = agoraHM()
    const todos = blocos.flatMap((b) =>
      gerarSlots(b.hora_inicio, b.hora_fim, b.duracao_slot_min)
    )
    return [...new Set(todos)]
      .sort()
      .filter((h) => !ocupadosDia.has(h) && (!ehHoje || h > agora))
  }, [disponibilidade, diaSelecionado, ocupadosDia, hoje])

  // Células do calendário do mês atual do cursor
  const celulas = useMemo(() => {
    const primeiro = new Date(mesCursor.getFullYear(), mesCursor.getMonth(), 1)
    const totalDias = new Date(
      mesCursor.getFullYear(),
      mesCursor.getMonth() + 1,
      0
    ).getDate()
    const vazias = primeiro.getDay()
    const dias: Array<string | null> = Array(vazias).fill(null)
    for (let d = 1; d <= totalDias; d++) {
      dias.push(isoData(new Date(mesCursor.getFullYear(), mesCursor.getMonth(), d)))
    }
    return dias
  }, [mesCursor])

  const mesAtualEhOMinimo =
    mesCursor.getFullYear() === hoje.getFullYear() &&
    mesCursor.getMonth() === hoje.getMonth()

  const carregando = disponibilidade === null
  const semAgenda = disponibilidade !== null && disponibilidade.length === 0

  async function confirmarAgendamento(e: React.FormEvent) {
    e.preventDefault()
    if (!diaSelecionado || !horaSelecionada || !ownerId) return
    setEnviando(true)
    setErroEnvio(null)
    // Escrita pública só via RPC: o servidor valida a grade de horários e
    // define user_id/status/created_at. O cliente não escolhe nada disso.
    const { error } = await supabase.rpc('criar_agendamento', {
      p_prof_id: ownerId,
      p_nome: nome.trim(),
      p_contato: contato.trim(),
      p_dia: diaSelecionado,
      p_hora: horaSelecionada,
    })
    setEnviando(false)
    if (error) {
      if (error.code === '23505') {
        setErroEnvio(
          'Esse horário acabou de ser reservado por outra pessoa. Escolha outro.'
        )
        setEtapa('calendario')
        setHoraSelecionada(null)
        void carregarOcupadosDia(diaSelecionado, ownerId)
      } else if (error.code === 'P0001') {
        // Mensagens de validação da RPC já vêm prontas para o cliente ler.
        setErroEnvio(error.message)
        void carregarOcupadosDia(diaSelecionado, ownerId)
      } else {
        setErroEnvio('Não foi possível confirmar. Tente novamente.')
      }
      return
    }
    setEtapa('confirmado')
  }

  function novoAgendamento() {
    setEtapa('calendario')
    setDiaSelecionado(null)
    setOcupadosDia(null)
    setHoraSelecionada(null)
    setNome('')
    setContato('')
    setErroEnvio(null)
  }

  return (
    <div className="mx-auto min-h-screen max-w-3xl px-4 py-8 sm:py-12">
      <header className="mb-8 flex items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            Agende seu horário
          </h1>
          <p className="mt-1 text-sm text-muted">
            Escolha um dia e um horário disponível. A confirmação é imediata.
          </p>
        </div>
        <Link
          to="/login"
          className="shrink-0 rounded-field border border-line bg-surface px-3 py-2 text-sm font-medium text-muted transition-colors hover:text-ink"
        >
          Painel
        </Link>
      </header>

      {erro ? (
        <Card>
          <EstadoErro
            mensagem={erro}
            onTentarNovamente={() => {
              void carregarDisponibilidade()
              if (diaSelecionado && ownerId) {
                void carregarOcupadosDia(diaSelecionado, ownerId)
              }
            }}
          />
        </Card>
      ) : carregando ? (
        <Card className="p-6">
          <Skeleton className="mb-4 h-6 w-40" />
          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: 35 }).map((_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        </Card>
      ) : semAgenda ? (
        <Card>
          <EstadoVazio
            titulo="Agenda ainda não configurada"
            descricao="O profissional ainda não definiu os horários de atendimento. Volte em breve."
          />
        </Card>
      ) : etapa === 'confirmado' && diaSelecionado && horaSelecionada ? (
        <Card className="p-8 text-center">
          <div
            aria-hidden="true"
            className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-ok/10"
          >
            <svg
              className="h-6 w-6 text-ok"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M5 13l4 4L19 7"
              />
            </svg>
          </div>
          <h2 className="font-display text-xl font-bold text-ink">
            Agendamento confirmado!
          </h2>
          <p className="mt-2 text-sm text-muted">
            {nome.trim()}, seu horário está reservado para
          </p>
          <p className="mt-3 font-mono text-lg font-semibold text-accent">
            {formatarDataLonga(diaSelecionado)} · {horaSelecionada}
          </p>
          <button
            type="button"
            onClick={novoAgendamento}
            className="mt-6 rounded-field border border-line bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-bg"
          >
            Fazer outro agendamento
          </button>
        </Card>
      ) : (
        <div className="flex flex-col gap-6">
          {erroEnvio && (
            <div
              role="alert"
              className="rounded-field border border-off/40 bg-surface px-4 py-3 text-sm text-ink"
            >
              {erroEnvio}
            </div>
          )}

          <Card className="p-4 sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold capitalize text-ink">
                {mesCursor.toLocaleDateString('pt-BR', {
                  month: 'long',
                  year: 'numeric',
                })}
              </h2>
              <div className="flex gap-1">
                <button
                  type="button"
                  aria-label="Mês anterior"
                  disabled={mesAtualEhOMinimo}
                  onClick={() =>
                    setMesCursor(
                      new Date(mesCursor.getFullYear(), mesCursor.getMonth() - 1, 1)
                    )
                  }
                  className="rounded-field border border-line px-3 py-1.5 text-sm text-muted transition-colors hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ←
                </button>
                <button
                  type="button"
                  aria-label="Próximo mês"
                  onClick={() =>
                    setMesCursor(
                      new Date(mesCursor.getFullYear(), mesCursor.getMonth() + 1, 1)
                    )
                  }
                  className="rounded-field border border-line px-3 py-1.5 text-sm text-muted transition-colors hover:text-ink"
                >
                  →
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-2">
              {DIAS_CABECALHO.map((d, i) => (
                <div
                  key={i}
                  aria-hidden="true"
                  className="py-1 text-center text-xs font-medium text-muted"
                >
                  {d}
                </div>
              ))}
              {celulas.map((iso, i) => {
                if (!iso) return <div key={`v-${i}`} />
                const habilitado = diaTemExpediente(iso)
                const selecionado = iso === diaSelecionado
                return (
                  <button
                    key={iso}
                    type="button"
                    disabled={!habilitado}
                    aria-pressed={selecionado}
                    aria-label={`${formatarDataLonga(iso)}${habilitado ? ', com horários de atendimento' : ', indisponível'}`}
                    onClick={() => {
                      setDiaSelecionado(iso)
                      setHoraSelecionada(null)
                      setEtapa('calendario')
                    }}
                    className={`h-10 rounded-field font-mono text-sm transition-colors sm:h-11 ${
                      selecionado
                        ? 'bg-accent font-semibold text-white'
                        : habilitado
                          ? 'bg-bg text-ink hover:bg-accent/10 hover:text-accent'
                          : 'cursor-not-allowed text-off'
                    }`}
                  >
                    {parseIso(iso).getDate()}
                  </button>
                )
              })}
            </div>
          </Card>

          {diaSelecionado && (
            <Card className="p-4 sm:p-6">
              <h2 className="font-display text-base font-semibold text-ink">
                Horários livres —{' '}
                <span className="capitalize">
                  {formatarDataLonga(diaSelecionado)}
                </span>
              </h2>
              {slotsLivres === null ? (
                <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                  {Array.from({ length: 10 }).map((_, i) => (
                    <Skeleton key={i} className="h-9 rounded-full" />
                  ))}
                </div>
              ) : slotsLivres.length === 0 ? (
                <EstadoVazio
                  titulo="Nenhum horário livre"
                  descricao="Todos os horários deste dia já foram reservados. Escolha outro dia."
                />
              ) : (
                <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                  {slotsLivres.map((h) => {
                    const ativo = h === horaSelecionada
                    return (
                      <button
                        key={h}
                        type="button"
                        aria-pressed={ativo}
                        onClick={() => {
                          setHoraSelecionada(h)
                          setEtapa('formulario')
                        }}
                        className={`rounded-full border px-3 py-2 font-mono text-sm font-medium transition-colors ${
                          ativo
                            ? 'border-accent bg-accent text-white'
                            : 'border-line bg-surface text-ink hover:border-accent hover:text-accent'
                        }`}
                      >
                        {h}
                      </button>
                    )
                  })}
                </div>
              )}
            </Card>
          )}

          {etapa === 'formulario' && diaSelecionado && horaSelecionada && (
            <Card className="p-4 sm:p-6">
              <h2 className="font-display text-base font-semibold text-ink">
                Seus dados
              </h2>
              <p className="mt-1 text-sm text-muted">
                Reservando{' '}
                <span className="font-mono font-medium text-accent">
                  {formatarDataLonga(diaSelecionado)} · {horaSelecionada}
                </span>
              </p>
              <form
                onSubmit={confirmarAgendamento}
                className="mt-4 flex flex-col gap-4"
              >
                <div>
                  <label
                    htmlFor="nome"
                    className="mb-1 block text-sm font-medium text-ink"
                  >
                    Nome completo
                  </label>
                  <input
                    id="nome"
                    type="text"
                    required
                    minLength={3}
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    placeholder="Ex.: Maria da Silva"
                    className="w-full rounded-field border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-off"
                  />
                </div>
                <div>
                  <label
                    htmlFor="contato"
                    className="mb-1 block text-sm font-medium text-ink"
                  >
                    Telefone ou email
                  </label>
                  <input
                    id="contato"
                    type="text"
                    required
                    minLength={5}
                    value={contato}
                    onChange={(e) => setContato(e.target.value)}
                    placeholder="Ex.: (11) 99999-0000"
                    className="w-full rounded-field border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-off"
                  />
                </div>
                <button
                  type="submit"
                  disabled={enviando}
                  className="rounded-field bg-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent/90 disabled:opacity-60"
                >
                  {enviando ? 'Confirmando…' : 'Confirmar agendamento'}
                </button>
              </form>
            </Card>
          )}
        </div>
      )}
    </div>
  )
}
