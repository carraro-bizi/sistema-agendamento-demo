export interface Disponibilidade {
  id: string
  user_id: string
  dia_semana: number // 0 = domingo
  hora_inicio: string // "09:00:00"
  hora_fim: string
  duracao_slot_min: number
}

/** Retorno da RPC `agenda_publica` — expediente sem nenhum dado de cliente. */
export interface BlocoPublico {
  prof_id: string
  dia_semana: number
  hora_inicio: string
  hora_fim: string
  duracao_slot_min: number
}

export type StatusAgendamento = 'confirmado' | 'cancelado'

export interface Agendamento {
  id: string
  user_id: string
  cliente_nome: string
  cliente_contato: string
  data: string // "2026-07-25"
  hora: string // "09:00:00"
  status: StatusAgendamento
  created_at: string
}
