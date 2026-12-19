import { ArrowRight, Building2, DoorOpen, Layers, MapPin, UserCircle2, Wrench } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PropertyTypeBadge, RoleBadge, UnitTypeBadge } from '../components/RoleBadge'
import { useAuth } from '../context/AuthContext'

export function DashboardPage() {
  const { user, property } = useAuth()

  if (!user) return null

  const blockCount = property?.blocks.length ?? 0
  const floorCount = property?.blocks.reduce((sum, b) => sum + b.floors.length, 0) ?? 0
  const unitCount =
    property?.blocks.reduce(
      (sum, b) => sum + b.floors.reduce((fSum, f) => fSum + f.units.length, 0),
      0,
    ) ?? 0

  const assignedUnit = (() => {
    if (!property || !user.unit_id) return null
    for (const block of property.blocks) {
      for (const floor of block.floors) {
        const unit = floor.units.find((u) => u.id === user.unit_id)
        if (unit) return { block: block.name, floor: floor.label, unit }
      }
    }
    return null
  })()

  return (
    <div className="space-y-6">
      {/* Welcome header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Welcome, {user.name}
            </h1>
            <RoleBadge role={user.role} />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
              <Building2 className="h-4 w-4 text-slate-400" />
              {property?.name ?? `Property #${user.property_id}`}
            </span>
            {property && <PropertyTypeBadge type={property.property_type} />}
            {property?.address && (
              <span className="inline-flex items-center gap-1 text-slate-500">
                <MapPin className="h-3.5 w-3.5" />
                {property.address}
              </span>
            )}
          </div>
        </div>

        {user.role === 'admin' && (
          <Link
            to="/admin/property-setup"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
          >
            <span>Open Property Setup</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>

      {/* Stat cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Blocks</span>
            <Building2 className="h-4 w-4 text-indigo-500" />
          </div>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">{blockCount}</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Floors</span>
            <Layers className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">{floorCount}</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Rooms / Flats</span>
            <DoorOpen className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">{unitCount}</p>
        </div>
      </div>

      {/* Role-specific info card */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900">
            <UserCircle2 className="h-5 w-5 text-indigo-600" />
            <span>Your Account</span>
          </div>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <dt className="text-slate-500">Email</dt>
              <dd className="font-medium text-slate-900">{user.email}</dd>
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <dt className="text-slate-500">Role</dt>
              <dd>
                <RoleBadge role={user.role} />
              </dd>
            </div>
            {user.role === 'resident' && (
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">Assigned Unit</dt>
                <dd className="flex items-center gap-2 font-medium text-slate-900">
                  {assignedUnit ? (
                    <>
                      <span>
                        {assignedUnit.block} · {assignedUnit.floor} · {assignedUnit.unit.unit_number}
                      </span>
                      <UnitTypeBadge type={assignedUnit.unit.unit_type} />
                    </>
                  ) : (
                    <span>Unit #{user.unit_id ?? 'Unassigned'}</span>
                  )}
                </dd>
              </div>
            )}
            {user.role === 'staff' && (
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">Specialty</dt>
                <dd className="inline-flex items-center gap-1.5 font-medium capitalize text-slate-900">
                  <Wrench className="h-3.5 w-3.5 text-amber-500" />
                  {user.specialty ?? 'General Maintenance'}
                </dd>
              </div>
            )}
            {user.role === 'admin' && (
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">Access Level</dt>
                <dd className="font-medium text-slate-900">Full property setup &amp; roster</dd>
              </div>
            )}
          </dl>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Property Layout Snapshot</h2>
            {user.role === 'admin' && (
              <Link
                to="/admin/property-setup"
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                Manage layout →
              </Link>
            )}
          </div>

          {!property || property.blocks.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No blocks configured yet.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {property.blocks.map((block) => (
                <div
                  key={block.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">{block.name}</span>
                    <span className="text-xs text-slate-500">
                      {block.floors.length} {block.floors.length === 1 ? 'floor' : 'floors'}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {block.floors.flatMap((floor) =>
                      floor.units.map((unit) => (
                        <span
                          key={unit.id}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-slate-700"
                        >
                          {unit.unit_number}
                        </span>
                      )),
                    )}
                    {block.floors.every((f) => f.units.length === 0) && (
                      <span className="text-xs text-slate-400">No units added yet</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
