import type { ReactNode } from 'react'

export function Card({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={`rounded-card border border-line bg-surface shadow-[0_1px_3px_rgba(16,24,40,0.06)] ${className}`}
    >
      {children}
    </div>
  )
}

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-field bg-line/70 ${className}`}
    />
  )
}

export function EstadoVazio({
  titulo,
  descricao,
  acao,
}: {
  titulo: string
  descricao: string
  acao?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <p className="font-display text-base font-semibold text-ink">{titulo}</p>
      <p className="max-w-sm text-sm text-muted">{descricao}</p>
      {acao && <div className="mt-3">{acao}</div>}
    </div>
  )
}

export function EstadoErro({
  mensagem,
  onTentarNovamente,
}: {
  mensagem: string
  onTentarNovamente?: () => void
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-2 px-6 py-12 text-center"
    >
      <p className="font-display text-base font-semibold text-ink">
        Algo deu errado
      </p>
      <p className="max-w-sm text-sm text-muted">{mensagem}</p>
      {onTentarNovamente && (
        <button
          type="button"
          onClick={onTentarNovamente}
          className="mt-3 rounded-field bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent/90"
        >
          Tentar novamente
        </button>
      )}
    </div>
  )
}

export function BadgeStatus({ status }: { status: 'confirmado' | 'cancelado' }) {
  const confirmado = status === 'confirmado'
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
        confirmado ? 'bg-ok/10 text-ok' : 'bg-off/15 text-muted'
      }`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full ${confirmado ? 'bg-ok' : 'bg-off'}`}
      />
      {confirmado ? 'Confirmado' : 'Cancelado'}
    </span>
  )
}
