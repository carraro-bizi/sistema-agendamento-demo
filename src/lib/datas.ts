/** "2026-07-25" no fuso local (nunca UTC, para não deslocar o dia). */
export function isoData(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dia = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${dia}`
}

/** "09:00:00" ou "09:00" -> "09:00" */
export function horaCurta(hora: string): string {
  return hora.slice(0, 5)
}

/** "HH:MM" atual no fuso local. */
export function agoraHM(): string {
  const n = new Date()
  return `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`
}

/** Gera os horários de um bloco de expediente: "09:00","09:30",... (fim exclusivo). */
export function gerarSlots(inicio: string, fim: string, duracaoMin: number): string[] {
  const [hi, mi] = horaCurta(inicio).split(':').map(Number)
  const [hf, mf] = horaCurta(fim).split(':').map(Number)
  const comeco = hi * 60 + mi
  const final = hf * 60 + mf
  if (duracaoMin <= 0 || final <= comeco) return []
  const slots: string[] = []
  for (let t = comeco; t + duracaoMin <= final; t += duracaoMin) {
    const h = String(Math.floor(t / 60)).padStart(2, '0')
    const m = String(t % 60).padStart(2, '0')
    slots.push(`${h}:${m}`)
  }
  return slots
}

export function addDias(d: Date, n: number): Date {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

/** "2026-07-25" -> Date local (meia-noite). */
export function parseIso(iso: string): Date {
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(a, m - 1, d)
}

export function formatarDataLonga(iso: string): string {
  return parseIso(iso).toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}

export function formatarDataCurta(iso: string): string {
  return parseIso(iso).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

export const NOMES_DIAS = [
  'Domingo',
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
]
