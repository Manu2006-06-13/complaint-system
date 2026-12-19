import {
  AlertCircle,
  Building2,
  CheckCircle2,
  DoorOpen,
  Layers,
  Plus,
  RefreshCw,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { PropertyTypeBadge, RoleBadge, UnitTypeBadge } from '../components/RoleBadge'
import { useAuth } from '../context/AuthContext'
import { ApiError, propertiesApi } from '../lib/api'
import type { PropertyHierarchy, UnitType, User, UserRole } from '../types/api'

type TabKey = 'layout' | 'users'
type RoleFilter = 'all' | UserRole

interface FlatUnitOption {
  id: number
  label: string
}

export function PropertySetupPage() {
  const { user, property: authProperty, refreshProperty } = useAuth()
  const propertyId = user?.property_id ?? null

  const [tab, setTab] = useState<TabKey>('layout')
  const [hierarchy, setHierarchy] = useState<PropertyHierarchy | null>(authProperty)
  const [users, setUsers] = useState<User[]>([])
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  // Block form
  const [blockName, setBlockName] = useState('')
  const [creatingBlock, setCreatingBlock] = useState(false)

  // Floor form
  const [floorBlockId, setFloorBlockId] = useState<string>('')
  const [floorNumber, setFloorNumber] = useState<string>('1')
  const [floorLabel, setFloorLabel] = useState('')
  const [creatingFloor, setCreatingFloor] = useState(false)

  // Unit form
  const [unitFloorId, setUnitFloorId] = useState<string>('')
  const [unitNumber, setUnitNumber] = useState('')
  const [unitType, setUnitType] = useState<UnitType>('room')
  const [creatingUnit, setCreatingUnit] = useState(false)

  // Resident unit assignment state
  const [unitDrafts, setUnitDrafts] = useState<Record<number, string>>({})
  const [savingUserId, setSavingUserId] = useState<number | null>(null)

  const syncDefaultSelections = useCallback((data: PropertyHierarchy) => {
    setFloorBlockId((prev) => {
      if (prev && data.blocks.some((b) => String(b.id) === prev)) return prev
      return data.blocks[0] ? String(data.blocks[0].id) : ''
    })
    const allFloors = data.blocks.flatMap((b) => b.floors)
    setUnitFloorId((prev) => {
      if (prev && allFloors.some((f) => String(f.id) === prev)) return prev
      return allFloors[0] ? String(allFloors[0].id) : ''
    })
  }, [])

  const loadData = useCallback(async () => {
    if (!propertyId) return
    setLoading(true)
    setError(null)
    try {
      const [nextHierarchy, nextUsers] = await Promise.all([
        propertiesApi.getHierarchy(propertyId),
        propertiesApi.listUsers(propertyId),
      ])
      setHierarchy(nextHierarchy)
      syncDefaultSelections(nextHierarchy)
      setUsers(nextUsers)
      setUnitDrafts(
        Object.fromEntries(
          nextUsers
            .filter((u) => u.role === 'resident')
            .map((u) => [u.id, u.unit_id ? String(u.unit_id) : '']),
        ),
      )
      setUnitType(nextHierarchy.property_type === 'apartment' ? 'flat' : 'room')
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to load property setup data.')
    } finally {
      setLoading(false)
    }
  }, [propertyId, syncDefaultSelections])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const allFloors = useMemo(
    () =>
      hierarchy?.blocks.flatMap((block) =>
        block.floors.map((floor) => ({
          ...floor,
          blockName: block.name,
        })),
      ) ?? [],
    [hierarchy],
  )

  const allUnitOptions = useMemo<FlatUnitOption[]>(
    () =>
      hierarchy?.blocks.flatMap((block) =>
        block.floors.flatMap((floor) =>
          floor.units.map((unit) => ({
            id: unit.id,
            label: `${block.name} · ${floor.label} · ${unit.unit_number}`,
          })),
        ),
      ) ?? [],
    [hierarchy],
  )

  const unitLabelMap = useMemo(
    () => new Map(allUnitOptions.map((opt) => [opt.id, opt.label])),
    [allUnitOptions],
  )

  const filteredUsers = useMemo(
    () => (roleFilter === 'all' ? users : users.filter((u) => u.role === roleFilter)),
    [users, roleFilter],
  )

  const blockCount = hierarchy?.blocks.length ?? 0
  const floorCount = allFloors.length
  const unitCount = allUnitOptions.length

  const flashSuccess = (message: string) => {
    setError(null)
    setSuccess(message)
  }

  const reloadHierarchy = async () => {
    if (!propertyId) return
    const nextHierarchy = await propertiesApi.getHierarchy(propertyId)
    setHierarchy(nextHierarchy)
    syncDefaultSelections(nextHierarchy)
    await refreshProperty()
  }

  const handleAddBlock = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!propertyId) return
    setError(null)
    setSuccess(null)
    setCreatingBlock(true)
    try {
      const created = await propertiesApi.createBlock(propertyId, { name: blockName.trim() })
      setBlockName('')
      await reloadHierarchy()
      setFloorBlockId(String(created.id))
      flashSuccess(`Added block "${created.name}".`)
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to create block.')
    } finally {
      setCreatingBlock(false)
    }
  }

  const handleAddFloor = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!propertyId) return
    setError(null)
    setSuccess(null)

    const targetBlockId = Number(floorBlockId)
    const parsedFloorNumber = Number(floorNumber)
    if (!targetBlockId) {
      setError('Select a block first.')
      return
    }
    if (!Number.isInteger(parsedFloorNumber)) {
      setError('Floor number must be a whole number.')
      return
    }

    setCreatingFloor(true)
    try {
      const created = await propertiesApi.createFloor(propertyId, targetBlockId, {
        floor_number: parsedFloorNumber,
        label: floorLabel.trim(),
      })
      setFloorLabel('')
      setFloorNumber(String(parsedFloorNumber + 1))
      await reloadHierarchy()
      setUnitFloorId(String(created.id))
      flashSuccess(`Added floor "${created.label}".`)
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to create floor.')
    } finally {
      setCreatingFloor(false)
    }
  }

  const handleAddUnit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!propertyId) return
    setError(null)
    setSuccess(null)

    const targetFloorId = Number(unitFloorId)
    if (!targetFloorId) {
      setError('Select a floor first.')
      return
    }

    setCreatingUnit(true)
    try {
      const created = await propertiesApi.createUnit(propertyId, targetFloorId, {
        unit_number: unitNumber.trim(),
        unit_type: unitType,
      })
      setUnitNumber('')
      await reloadHierarchy()
      flashSuccess(`Added unit "${created.unit_number}" (ID #${created.id}).`)
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to create unit.')
    } finally {
      setCreatingUnit(false)
    }
  }

  const handleAssignUnit = async (resident: User) => {
    if (!propertyId) return
    const selectedUnitId = Number(unitDrafts[resident.id])
    if (!selectedUnitId) {
      setError('Choose a unit to assign.')
      return
    }

    setError(null)
    setSuccess(null)
    setSavingUserId(resident.id)
    try {
      const updated = await propertiesApi.assignResidentUnit(
        propertyId,
        resident.id,
        selectedUnitId,
      )
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)))
      flashSuccess(
        `Assigned ${updated.name} to ${unitLabelMap.get(selectedUnitId) ?? `Unit #${selectedUnitId}`}.`,
      )
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to assign unit.')
    } finally {
      setSavingUserId(null)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Property Setup
            </h1>
            {hierarchy && <PropertyTypeBadge type={hierarchy.property_type} />}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Configure blocks, floors, and rooms/flats for{' '}
            <span className="font-medium text-slate-800">
              {hierarchy?.name ?? `Property #${propertyId}`}
            </span>
            .
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Blocks</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900">{blockCount}</p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <Building2 className="h-5 w-5" />
          </div>
        </div>
        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Floors</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900">{floorCount}</p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <Layers className="h-5 w-5" />
          </div>
        </div>
        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Rooms / Flats
            </p>
            <p className="mt-1 text-2xl font-semibold text-slate-900">{unitCount}</p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <DoorOpen className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Feedback banners */}
      {error && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-xs font-semibold text-rose-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {success && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>{success}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccess(null)}
            className="text-xs font-semibold text-emerald-800 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1 sm:w-fit">
        <button
          type="button"
          onClick={() => setTab('layout')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
            tab === 'layout'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Building2 className="h-4 w-4" />
          <span>Layout</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('users')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
            tab === 'users'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Residents &amp; Staff ({users.length})</span>
        </button>
      </div>

      {tab === 'layout' ? (
        <div className="space-y-6">
          {/* Creation forms */}
          <div className="grid gap-4 lg:grid-cols-3">
            {/* Add Block */}
            <form
              onSubmit={handleAddBlock}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Building2 className="h-4 w-4 text-indigo-600" />
                  <span>Add Block</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  A wing, tower, or building in this property.
                </p>

                <div className="mt-4">
                  <label htmlFor="block-name" className="block text-xs font-medium text-slate-700">
                    Block name
                  </label>
                  <input
                    id="block-name"
                    type="text"
                    required
                    value={blockName}
                    onChange={(e) => setBlockName(e.target.value)}
                    placeholder="e.g. Block D or East Wing"
                    className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={creatingBlock}
                className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                <span>{creatingBlock ? 'Adding…' : 'Add Block'}</span>
              </button>
            </form>

            {/* Add Floor */}
            <form
              onSubmit={handleAddFloor}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Layers className="h-4 w-4 text-amber-600" />
                  <span>Add Floor</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Use 0 for ground floor or negative for basement.
                </p>

                <div className="mt-4 space-y-3">
                  <div>
                    <label htmlFor="floor-block" className="block text-xs font-medium text-slate-700">
                      Block
                    </label>
                    <select
                      id="floor-block"
                      value={floorBlockId}
                      onChange={(e) => setFloorBlockId(e.target.value)}
                      disabled={blockCount === 0}
                      className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-100"
                    >
                      {blockCount === 0 && <option value="">Add a block first</option>}
                      {hierarchy?.blocks.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-[90px_1fr] gap-2.5">
                    <div>
                      <label
                        htmlFor="floor-number"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Number
                      </label>
                      <input
                        id="floor-number"
                        type="number"
                        required
                        value={floorNumber}
                        onChange={(e) => setFloorNumber(e.target.value)}
                        className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="floor-label"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Label
                      </label>
                      <input
                        id="floor-label"
                        type="text"
                        required
                        value={floorLabel}
                        onChange={(e) => setFloorLabel(e.target.value)}
                        placeholder="e.g. 3rd Floor"
                        className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={creatingFloor || blockCount === 0}
                className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                <span>{creatingFloor ? 'Adding…' : 'Add Floor'}</span>
              </button>
            </form>

            {/* Add Unit */}
            <form
              onSubmit={handleAddUnit}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <DoorOpen className="h-4 w-4 text-emerald-600" />
                  <span>Add Room / Flat</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Add a room, flat, or common area to a floor.
                </p>

                <div className="mt-4 space-y-3">
                  <div>
                    <label htmlFor="unit-floor" className="block text-xs font-medium text-slate-700">
                      Block &amp; Floor
                    </label>
                    <select
                      id="unit-floor"
                      value={unitFloorId}
                      onChange={(e) => setUnitFloorId(e.target.value)}
                      disabled={floorCount === 0}
                      className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-100"
                    >
                      {floorCount === 0 && <option value="">Add a floor first</option>}
                      {allFloors.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.blockName} · {f.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-[1fr_130px] gap-2.5">
                    <div>
                      <label
                        htmlFor="unit-number"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Unit number
                      </label>
                      <input
                        id="unit-number"
                        type="text"
                        required
                        value={unitNumber}
                        onChange={(e) => setUnitNumber(e.target.value)}
                        placeholder="e.g. B-301"
                        className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>
                    <div>
                      <label htmlFor="unit-type" className="block text-xs font-medium text-slate-700">
                        Type
                      </label>
                      <select
                        id="unit-type"
                        value={unitType}
                        onChange={(e) => setUnitType(e.target.value as UnitType)}
                        className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 shadow-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                      >
                        <option value="room">Room</option>
                        <option value="flat">Flat</option>
                        <option value="common_area">Common</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={creatingUnit || floorCount === 0}
                className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                <span>{creatingUnit ? 'Adding…' : 'Add Unit'}</span>
              </button>
            </form>
          </div>

          {/* Hierarchy Tree */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-semibold text-slate-900">Current Property Hierarchy</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Nested blocks → floors → rooms/flats stored in PostgreSQL.
            </p>

            {loading && !hierarchy ? (
              <div className="flex items-center gap-2 py-8 text-sm text-slate-500">
                <RefreshCw className="h-4 w-4 animate-spin" />
                <span>Loading hierarchy…</span>
              </div>
            ) : !hierarchy || hierarchy.blocks.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">
                No blocks configured yet. Use the <strong>Add Block</strong> form above to get
                started.
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                {hierarchy.blocks.map((block) => (
                  <div
                    key={block.id}
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/40"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <Building2 className="h-4 w-4 text-indigo-600" />
                        <span className="font-semibold text-slate-900">{block.name}</span>
                        <span className="text-xs text-slate-400">
                          {block.floors.length} {block.floors.length === 1 ? 'floor' : 'floors'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setFloorBlockId(String(block.id))
                          document.getElementById('floor-label')?.focus()
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Floor</span>
                      </button>
                    </div>

                    {block.floors.length === 0 ? (
                      <p className="px-5 py-4 text-xs text-slate-400">
                        No floors added to this block yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-200/80">
                        {block.floors.map((floor) => (
                          <div key={floor.id} className="px-5 py-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <Layers className="h-4 w-4 text-amber-500" />
                                <span className="text-sm font-medium text-slate-800">
                                  {floor.label}
                                </span>
                                <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                                  Floor {floor.floor_number}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setUnitFloorId(String(floor.id))
                                  document.getElementById('unit-number')?.focus()
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                <span>Add Unit</span>
                              </button>
                            </div>

                            <div className="mt-3 flex flex-wrap gap-2">
                              {floor.units.length === 0 ? (
                                <span className="text-xs text-slate-400">
                                  No rooms/flats on this floor yet.
                                </span>
                              ) : (
                                floor.units.map((unit) => (
                                  <div
                                    key={unit.id}
                                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 shadow-xs"
                                  >
                                    <DoorOpen className="h-3.5 w-3.5 text-emerald-600" />
                                    <span className="text-sm font-medium text-slate-800">
                                      {unit.unit_number}
                                    </span>
                                    <UnitTypeBadge type={unit.unit_type} />
                                    <span className="text-[11px] text-slate-400">#{unit.id}</span>
                                  </div>
                                ))
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Residents & Staff Tab */
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Property Roster</h2>
              <p className="text-xs text-slate-500">
                View residents and staff in this property and reassign resident units.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'resident', 'staff', 'admin'] as RoleFilter[]).map((roleOption) => (
                <button
                  key={roleOption}
                  type="button"
                  onClick={() => setRoleFilter(roleOption)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition ${
                    roleFilter === roleOption
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {roleOption === 'all' ? 'All' : `${roleOption}s`}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">User</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Specialty / Assigned Unit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map((person) => (
                  <tr key={person.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-900">{person.name}</div>
                      <div className="text-xs text-slate-500">{person.email}</div>
                    </td>
                    <td className="px-5 py-3.5">
                      <RoleBadge role={person.role} />
                    </td>
                    <td className="px-5 py-3.5">
                      {person.role === 'resident' ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label={`Unit for ${person.name}`}
                            value={unitDrafts[person.id] ?? ''}
                            onChange={(e) =>
                              setUnitDrafts((prev) => ({
                                ...prev,
                                [person.id]: e.target.value,
                              }))
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                          >
                            {allUnitOptions.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={
                              savingUserId === person.id ||
                              Number(unitDrafts[person.id]) === person.unit_id
                            }
                            onClick={() => void handleAssignUnit(person)}
                            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {savingUserId === person.id ? 'Saving…' : 'Assign'}
                          </button>
                        </div>
                      ) : person.role === 'staff' ? (
                        <span className="text-xs font-medium capitalize text-slate-700">
                          {person.specialty ?? 'General'}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">Property manager</span>
                      )}
                    </td>
                  </tr>
                ))}
                {filteredUsers.length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-5 py-8 text-center text-sm text-slate-400">
                      No users found for this filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
