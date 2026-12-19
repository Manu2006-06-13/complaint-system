import { AlertCircle, ArrowRight, Building2, CheckCircle2, Wrench } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { PropertyTypeBadge, RoleBadge } from '../components/RoleBadge'
import { useAuth } from '../context/AuthContext'
import { ApiError } from '../lib/api'
import { DEMO_PROPERTIES, getDemoAccounts } from '../lib/demoData'

export function LoginPage() {
  const { login, isAuthenticated, sessionNotice, clearSessionNotice } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from || '/'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (isAuthenticated) {
    return <Navigate to={from} replace />
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    clearSessionNotice()
    setSubmitting(true)
    try {
      const user = await login({ email: email.trim(), password })
      const destination =
        from === '/' && user.role === 'admin' ? '/admin/property-setup' : from
      navigate(destination, { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Unable to sign in. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleQuickFill = (demoEmail: string, demoPassword: string) => {
    setEmail(demoEmail)
    setPassword(demoPassword)
    setError(null)
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6 lg:flex lg:items-center lg:justify-center lg:py-12">
      <div className="mx-auto grid w-full max-w-5xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:grid-cols-[1.05fr_1fr]">
        {/* Left: Login Form */}
        <div className="p-6 sm:p-10">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <Wrench className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-slate-900">MaintainFlow</h1>
              <p className="text-xs text-slate-500">Hostels · PGs · Apartments</p>
            </div>
          </div>

          <div className="mt-8">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Welcome back</h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Sign in with your property account to manage layouts and maintenance requests.
            </p>
          </div>

          {sessionNotice && (
            <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{sessionNotice}</span>
            </div>
          )}

          {error && (
            <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-700">
                Email address
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@oakwood.demo.example"
                className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-xs outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-slate-700">
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-xs outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span>{submitting ? 'Signing in…' : 'Sign in'}</span>
              {!submitting && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-600">
            New resident?{' '}
            <Link to="/register" className="font-semibold text-indigo-600 hover:text-indigo-700">
              Create an account
            </Link>
          </p>
        </div>

        {/* Right: Demo Quick-Fill Panel */}
        <div className="border-t border-slate-200 bg-slate-50/80 p-6 sm:p-10 lg:border-l lg:border-t-0">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-600">
            <Building2 className="h-4 w-4" />
            <span>Demo Quick-Fill</span>
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Select any seeded account below to populate the sign-in form for local testing.
          </p>

          <div className="mt-5 space-y-4">
            {DEMO_PROPERTIES.map((demoProp) => (
              <div
                key={demoProp.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">{demoProp.name}</span>
                  <PropertyTypeBadge type={demoProp.propertyType} />
                </div>
                <div className="grid gap-2">
                  {getDemoAccounts(demoProp).map((account) => {
                    const selected = email === account.email
                    return (
                      <button
                        key={account.email}
                        type="button"
                        onClick={() => handleQuickFill(account.email, account.password)}
                        className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                          selected
                            ? 'border-indigo-300 bg-indigo-50/70 ring-1 ring-indigo-500/20'
                            : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-medium text-slate-800">
                            <span>{account.label}</span>
                            {selected && <CheckCircle2 className="h-3.5 w-3.5 text-indigo-600" />}
                          </div>
                          <div className="mt-0.5 truncate text-slate-500">{account.email}</div>
                        </div>
                        <RoleBadge role={account.role} />
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
