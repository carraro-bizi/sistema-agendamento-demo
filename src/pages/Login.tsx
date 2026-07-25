import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { Card } from '../components/ui'

export default function Login() {
  const navigate = useNavigate()
  const [modo, setModo] = useState<'login' | 'cadastro'>('login')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate('/painel', { replace: true })
    })
  }, [navigate])

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    setEnviando(true)
    setErro(null)
    setAviso(null)
    if (modo === 'login') {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password: senha,
      })
      setEnviando(false)
      if (error) {
        setErro('Email ou senha inválidos.')
        return
      }
      navigate('/painel', { replace: true })
    } else {
      const { data, error } = await supabase.auth.signUp({
        email,
        password: senha,
      })
      setEnviando(false)
      if (error) {
        setErro('Não foi possível criar a conta. ' + error.message)
        return
      }
      if (data.session) {
        navigate('/painel', { replace: true })
      } else {
        setAviso(
          'Conta criada! Verifique seu email para confirmar o cadastro antes de entrar.'
        )
        setModo('login')
      }
    }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12">
      <h1 className="mb-6 text-center font-display text-2xl font-bold text-ink">
        {modo === 'login' ? 'Entrar no painel' : 'Criar conta'}
      </h1>
      <Card className="p-6">
        {erro && (
          <div
            role="alert"
            className="mb-4 rounded-field border border-off/40 bg-bg px-3 py-2 text-sm text-ink"
          >
            {erro}
          </div>
        )}
        {aviso && (
          <div
            role="status"
            className="mb-4 rounded-field border border-ok/40 bg-ok/5 px-3 py-2 text-sm text-ink"
          >
            {aviso}
          </div>
        )}
        <form onSubmit={enviar} className="flex flex-col gap-4">
          <div>
            <label
              htmlFor="email"
              className="mb-1 block text-sm font-medium text-ink"
            >
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-field border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-off"
            />
          </div>
          <div>
            <label
              htmlFor="senha"
              className="mb-1 block text-sm font-medium text-ink"
            >
              Senha
            </label>
            <input
              id="senha"
              type="password"
              required
              minLength={6}
              autoComplete={
                modo === 'login' ? 'current-password' : 'new-password'
              }
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              className="w-full rounded-field border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-off"
            />
          </div>
          <button
            type="submit"
            disabled={enviando}
            className="rounded-field bg-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent/90 disabled:opacity-60"
          >
            {enviando
              ? 'Aguarde…'
              : modo === 'login'
                ? 'Entrar'
                : 'Criar conta'}
          </button>
        </form>
        <button
          type="button"
          onClick={() => {
            setModo(modo === 'login' ? 'cadastro' : 'login')
            setErro(null)
            setAviso(null)
          }}
          className="mt-4 w-full text-center text-sm font-medium text-accent hover:underline"
        >
          {modo === 'login'
            ? 'Não tem conta? Cadastre-se'
            : 'Já tem conta? Entrar'}
        </button>
      </Card>
      <Link
        to="/"
        className="mt-6 text-center text-sm text-muted hover:text-ink"
      >
        ← Voltar para a página de agendamento
      </Link>
    </div>
  )
}
