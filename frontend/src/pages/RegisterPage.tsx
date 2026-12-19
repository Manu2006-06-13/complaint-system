import { AlertCircle, ArrowRight, Info, Wrench } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { PropertyTypeBadge } from '../components/RoleBadge'
import { useAuth } from '../context/AuthContext'
import { ApiError } from '../lib/api'
import { DEMO_PROPERTIES } from '../lib/demoData'

export function RegisterPage() {
  const { register, isAuthenticated } = useAuth()
  const navigate = useNavigate()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [useCustomIds, setUseCustomIds] = useState(false)
  const [propertyId, setPropertyId] = useState<string>(String(DEMO_PROPERTIES[0].id))
  const [unitId, setUnitId] = useState<string>(String(DEMO_PROPERTIES[0].units[0].id))
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (isAuthenticated) {
    return <Navigate to="/" replace />
  }

  const selectedProperty =
    DEMO_PROPERTIES.find((p) => String(p.id) === propertyId) ?? DEMO_PROPERTIES[0]

  const handlePropertyChange = (nextPropertyId: string) => {
    setPropertyId(nextPropertyId)
    const nextProp = DEMO_PROPERTIES.find((p) => String(p.id) === nextPropertyId)
    if (nextProp && nextProp.units.length > 0) {
      setUnitId(String(nextProp.units[0].id))
    }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)

    const parsedPropertyId = Number(propertyId)
    const parsedUnitId = Number(unitId)
    if (!Number.isInteger(parsedPropertyId) || parsedPropertyId <= 0) {
      setError('Enter a valid positive Property ID.')
      return
    }
    if (!Number.isInteger(parsedUnitId) || parsedUnitId <= 0) {
      setError('Enter a valid positive Unit ID.')
      return
    }

    setSubmitting(true)
    try {
      await register({
        name: name.trim(),
        email: email.trim(),
        password,
        property_id: parsedPropertyId,
        unit_id: parsedUnitId,
      })
      navigate('/', { replace: true })
    } catch (err) {
      setError(
        err instanceof ApiError ? err.detail : 'Unable to create your account. Please try again.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6 lg:flex lg:items-center lg:justify-center lg:py-12">
      <div className="mx-auto w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <Wrench className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-900">MaintainFlow</h1>
            <p className="text-xs text-slate-500">Resident Onboarding</p>
          </div>
        </div>

        <div className="mt-7">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Create resident account
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">
            Register against your property and assigned room or flat.
          </p>
        </div>

        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-indigo-100 bg-indigo-50/70 px-4 py-3 text-xs text-indigo-800">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
          <span>
            Self-registration creates a <strong>Resident</strong> account. Admin and staff accounts
            can sign in using the demo quick-fill options on the{' '}
            <Link to="/login" className="font-semibold underline">
              login page
            </Link>
            .
          </span>
        </div>

        {error && (
          <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-slate-700">
              Full name
            </label>
            <input
              id="name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Aarav Sharma"
              className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-xs outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reg-email" className="block text-sm font-medium text-slate-700">
                Email address
              </label>
              <input
                id="reg-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="aarav@example.com"
                className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-xs outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label htmlFor="reg-password" className="block text-sm font-medium text-slate-700">
                Password
              </label>
              <input
                id="reg-password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 8 characters"
                className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-xs outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-slate-800">Property &amp; Unit</span>
              <button
                type="button"
                onClick={() => setUseCustomIds((prev) => !prev)}
                className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                {useCustomIds ? 'Use demo list' : 'Enter IDs manually'}
              </button>
            </div>

            {!useCustomIds ? (
              <div className="space-y-3">
                <div>
                  <label htmlFor="property-select" className="block text-xs font-medium text-slate-600">
                    Property
                  </label>
                  <select
                    id="property-select"
                    value={propertyId}
                    onChange={(e) => handlePropertyChange(e.target.value)}
                    className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  >
                    {DEMO_PROPERTIES.map((prop) => (
                      <option key={prop.id} value={prop.id}>
                        {prop.name} ({prop.propertyType.toUpperCase()})
                      </option>
                    ))}
                  </select>
                  <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-500">
                    <PropertyTypeBadge type={selectedProperty.propertyType} />
                    <span>Property ID: {selectedProperty.id}</span>
                  </div>
                </div>

                <div>
                  <label htmlFor="unit-select" className="block text-xs font-medium text-slate-600">
                    Room / Flat
                  </label>
                  <select
                    id="unit-select"
                    value={unitId}
                    onChange={(e) => setUnitId(e.target.value)}
                    className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  >
                    {selectedProperty.units.map((unit) => (
                      <option key={unit.id} value={unit.id}>
                        {unit.label} (ID: {unit.id})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="property-id-input" className="block text-xs font-medium text-slate-600">
                    Property ID
                  </label>
                  <input
                    id="property-id-input"
                    type="number"
                    min={1}
                    required
                    value={propertyId}
                    onChange={(e) => setPropertyId(e.target.value)}
                    className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
                <div>
                  <label htmlFor="unit-id-input" className="block text-xs font-medium text-slate-600">
                    Unit ID
                  </label>
                  <input
                    id="unit-id-input"
                    type="number"
                    min={1}
                    required
                    value={unitId}
                    onChange={(e) => setUnitId(e.target.value)}
                    className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span>{submitting ? 'Creating account…' : 'Create resident account'}</span>
            {!submitting && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-indigo-600 hover:text-indigo-700">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  )
}
