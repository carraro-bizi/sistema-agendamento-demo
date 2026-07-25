import { supabase } from './supabase'
import { addDias, gerarSlots, horaCurta, isoData } from './datas'

const CLIENTES_EXEMPLO: Array<[string, string]> = [
  ['Mariana Souza', '(11) 98765-4321'],
  ['Carlos Eduardo Lima', 'carlos.lima@gmail.com'],
  ['Fernanda Oliveira', '(21) 99654-1187'],
  ['João Pedro Santos', 'joaopedro.santos@hotmail.com'],
  ['Ana Beatriz Costa', '(31) 98811-2076'],
  ['Rafael Almeida', '(41) 99123-8845'],
  ['Juliana Ferreira', 'juliana.ferreira@outlook.com'],
  ['Bruno Carvalho', '(51) 98234-6690'],
  ['Camila Rodrigues', '(19) 99765-3312'],
  ['Thiago Martins', 'thiago.martins@gmail.com'],
]

/**
 * Cria disponibilidade padrão (seg–sex, 09:00–18:00, slots de 30min) se não
 * existir, e insere 9 agendamentos fictícios nos próximos 14 dias.
 */
export async function popularDadosExemplo(userId: string): Promise<void> {
  const { data: dispExistente, error: erroDisp } = await supabase
    .from('disponibilidade')
    .select('id, dia_semana, hora_inicio, hora_fim, duracao_slot_min')
    .eq('user_id', userId)
  if (erroDisp) throw erroDisp

  let disponibilidade = dispExistente ?? []
  if (disponibilidade.length === 0) {
    const padrao = [1, 2, 3, 4, 5].map((dia) => ({
      user_id: userId,
      dia_semana: dia,
      hora_inicio: '09:00',
      hora_fim: '18:00',
      duracao_slot_min: 30,
    }))
    const { data: inseridos, error } = await supabase
      .from('disponibilidade')
      .insert(padrao)
      .select('id, dia_semana, hora_inicio, hora_fim, duracao_slot_min')
    if (error) throw error
    disponibilidade = inseridos ?? []
  }

  const hoje = new Date()
  const fim = addDias(hoje, 14)

  const { data: existentes, error: erroAgend } = await supabase
    .from('agendamentos')
    .select('data, hora')
    .eq('user_id', userId)
    .gte('data', isoData(hoje))
    .lte('data', isoData(fim))
  if (erroAgend) throw erroAgend

  const ocupados = new Set(
    (existentes ?? []).map((a) => `${a.data} ${horaCurta(a.hora)}`)
  )

  // Todos os pares (dia, hora) válidos nos próximos 14 dias
  const candidatos: Array<{ data: string; hora: string }> = []
  for (let i = 1; i <= 14; i++) {
    const dia = addDias(hoje, i)
    const blocos = disponibilidade.filter((d) => d.dia_semana === dia.getDay())
    for (const bloco of blocos) {
      for (const hora of gerarSlots(
        bloco.hora_inicio,
        bloco.hora_fim,
        bloco.duracao_slot_min
      )) {
        const chave = `${isoData(dia)} ${hora}`
        if (!ocupados.has(chave)) {
          candidatos.push({ data: isoData(dia), hora })
        }
      }
    }
  }

  // Embaralha e pega 9 horários distintos
  for (let i = candidatos.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[candidatos[i], candidatos[j]] = [candidatos[j], candidatos[i]]
  }
  const escolhidos = candidatos.slice(0, 9)
  if (escolhidos.length === 0) return

  const novos = escolhidos.map((slot, i) => {
    const [nome, contato] = CLIENTES_EXEMPLO[i % CLIENTES_EXEMPLO.length]
    return {
      user_id: userId,
      cliente_nome: nome,
      cliente_contato: contato,
      data: slot.data,
      hora: slot.hora,
      status: 'confirmado' as const,
    }
  })

  const { error: erroInsert } = await supabase.from('agendamentos').insert(novos)
  if (erroInsert) throw erroInsert
}
