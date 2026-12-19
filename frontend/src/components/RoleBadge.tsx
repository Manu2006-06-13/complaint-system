import type { PropertyType, UnitType, UserRole } from '../types/api'

const ROLE_STYLES: Record<UserRole, { label: string; className: string }> = {
  admin: {
    label: 'Admin',
    className: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  },
  staff: {
    label: 'Staff',
    className: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  },
  resident: {
    label: 'Resident',
    className: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  },
}

const PROPERTY_TYPE_LABELS: Record<PropertyType, string> = {
  hostel: 'Hostel',
  pg: 'PG',
  apartment: 'Apartment',
}

const UNIT_TYPE_LABELS: Record<UnitType, string> = {
  room: 'Room',
  flat: 'Flat',
  common_area: 'Common Area',
}

export function RoleBadge({ role }: { role: UserRole }) {
  const style = ROLE_STYLES[role]
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${style.className}`}
    >
      {style.label}
    </span>
  )
}

export function PropertyTypeBadge({ type }: { type: PropertyType }) {
  return (
    <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
      {PROPERTY_TYPE_LABELS[type]}
    </span>
  )
}

export function UnitTypeBadge({ type }: { type: UnitType }) {
  return (
    <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
      {UNIT_TYPE_LABELS[type]}
    </span>
  )
}
