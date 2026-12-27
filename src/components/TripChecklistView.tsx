import {
  AlertCircle,
  ArrowLeft,
  ArrowLeftRight,
  Backpack,
  Check,
  CheckCircle2,
  Eye,
  Luggage,
  PlaneTakeoff,
  Plus,
  RotateCcw,
  Shirt,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  deleteTrip,
  getGarmentsByMode,
  getTrip,
  saveTrip,
  sendGarmentsToLaundry,
  type EssentialId,
  type Garment,
  type PackedGarment,
  type Trip,
  type WorkspaceMode,
} from '../db/wardrobeDb'
import { GarmentThumb } from './PackView'

type ChecklistTab = 'outbound' | 'return'

interface TripChecklistViewProps {
  tripId: string
  mode: WorkspaceMode
  onBack: () => void
  onTripDeleted?: () => void
  onTripChanged?: () => void
}

function getStatusBadge(status: Trip['status']): { label: string; className: string } {
  switch (status) {
    case 'traveling':
      return {
        label: 'Traveling',
        className: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200',
      }
    case 'returning':
      return {
        label: 'Returning',
        className: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
      }
    case 'completed':
      return {
        label: 'Completed',
        className: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
      }
    case 'packing':
    case 'planned':
    default:
      return {
        label: 'Packing',
        className: 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200',
      }
  }
}

export function TripChecklistView({
  tripId,
  mode,
  onBack,
  onTripDeleted,
  onTripChanged,
}: TripChecklistViewProps) {
  const isDemo = mode === 'demo'

  const [trip, setTrip] = useState<Trip | null>(null)
  const [garments, setGarments] = useState<Garment[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<ChecklistTab>('outbound')
  const [missingOnly, setMissingOnly] = useState(false)
  const [newItemLabel, setNewItemLabel] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [sendToLaundry, setSendToLaundry] = useState(!isDemo)
  const [notice, setNotice] = useState<string | null>(null)
  const [busyAction, setBusyAction] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function load() {
      const [loadedTrip, modeGarments] = await Promise.all([
        getTrip(tripId),
        getGarmentsByMode(isDemo),
      ])
      if (cancelled) return
      if (loadedTrip && loadedTrip.isDemo === isDemo) {
        setTrip(loadedTrip)
        setTab(
          loadedTrip.status === 'traveling' || loadedTrip.status === 'returning'
            ? 'return'
            : 'outbound',
        )
      } else {
        setTrip(null)
      }
      setGarments(modeGarments)
      setLoading(false)
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [tripId, isDemo])

  const garmentsById = useMemo(
    () => new Map(garments.map((g) => [g.id, g])),
    [garments],
  )

  async function persistTrip(nextTrip: Trip) {
    setTrip(nextTrip)
    await saveTrip(nextTrip)
    onTripChanged?.()
  }

  function showNotice(message: string) {
    setNotice(message)
    window.setTimeout(() => {
      setNotice((curr) => (curr === message ? null : curr))
    }, 3500)
  }

  // --- Outbound handlers ---
  function handleToggleOutboundGarment(garmentId: string) {
    if (!trip) return
    const nextGarments = trip.packedGarments.map((item) => {
      if (item.garmentId !== garmentId) return item
      const nextPacked = !item.outboundPacked
      return {
        ...item,
        outboundPacked: nextPacked,
        wearingInTransit: nextPacked ? false : item.wearingInTransit,
      }
    })
    void persistTrip({ ...trip, packedGarments: nextGarments })
  }

  function handleToggleWearingTransit(garmentId: string) {
    if (!trip) return
    const nextGarments = trip.packedGarments.map((item) => {
      if (item.garmentId !== garmentId) return item
      const nextWearing = !item.wearingInTransit
      return {
        ...item,
        wearingInTransit: nextWearing,
        outboundPacked: nextWearing ? false : item.outboundPacked,
      }
    })
    void persistTrip({ ...trip, packedGarments: nextGarments })
  }

  function handleToggleOutboundEssential(essentialId: EssentialId) {
    if (!trip) return
    const nextEssentials = trip.packedEssentials.map((item) =>
      item.essentialId === essentialId
        ? { ...item, outboundPacked: !item.outboundPacked }
        : item,
    )
    void persistTrip({ ...trip, packedEssentials: nextEssentials })
  }

  function handleToggleOutboundNonClothing(id: string) {
    if (!trip) return
    const nextItems = trip.travelNonClothing.map((item) =>
      item.id === id ? { ...item, outboundPacked: !item.outboundPacked } : item,
    )
    void persistTrip({ ...trip, travelNonClothing: nextItems })
  }

  function handleAddNonClothing(e: FormEvent) {
    e.preventDefault()
    if (!trip) return
    const label = newItemLabel.trim()
    if (!label) return
    const newItem = {
      id: `nc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label,
      outboundPacked: false,
      returnChecked: false,
    }
    setNewItemLabel('')
    void persistTrip({
      ...trip,
      travelNonClothing: [...trip.travelNonClothing, newItem],
    })
  }

  function handleRemoveNonClothing(id: string) {
    if (!trip) return
    const nextItems = trip.travelNonClothing.filter((item) => item.id !== id)
    void persistTrip({ ...trip, travelNonClothing: nextItems })
  }

  // --- Return Audit handlers ---
  function handleToggleReturnGarment(garmentId: string) {
    if (!trip) return
    const nextGarments = trip.packedGarments.map((item) =>
      item.garmentId === garmentId
        ? { ...item, returnChecked: !item.returnChecked }
        : item,
    )
    void persistTrip({ ...trip, packedGarments: nextGarments })
  }

  function handleToggleWearingHome(garmentId: string) {
    if (!trip) return
    const nextGarments = trip.packedGarments.map((item) => {
      if (item.garmentId !== garmentId) return item
      const current = item.wearingHome ?? item.wearingInTransit
      return { ...item, wearingHome: !current }
    })
    void persistTrip({ ...trip, packedGarments: nextGarments })
  }

  function handleToggleReturnEssential(essentialId: EssentialId) {
    if (!trip) return
    const nextEssentials = trip.packedEssentials.map((item) =>
      item.essentialId === essentialId
        ? { ...item, returnChecked: !item.returnChecked }
        : item,
    )
    void persistTrip({ ...trip, packedEssentials: nextEssentials })
  }

  function handleToggleReturnNonClothing(id: string) {
    if (!trip) return
    const nextItems = trip.travelNonClothing.map((item) =>
      item.id === id ? { ...item, returnChecked: !item.returnChecked } : item,
    )
    void persistTrip({ ...trip, travelNonClothing: nextItems })
  }

  // --- Trip lifecycle handlers ---
  async function handleStartTrip() {
    if (!trip || busyAction) return
    setBusyAction(true)
    try {
      await persistTrip({ ...trip, status: 'traveling' })
      showNotice('Trip started! Return Audit is ready for hotel checkout.')
      setTab('return')
    } finally {
      setBusyAction(false)
    }
  }

  async function handleCompleteTrip() {
    if (!trip || busyAction) return
    setBusyAction(true)
    try {
      let laundryCount = 0
      if (sendToLaundry) {
        const garmentIds = trip.packedGarments.map((g) => g.garmentId)
        laundryCount = await sendGarmentsToLaundry(garmentIds)
        const refreshed = await getGarmentsByMode(isDemo)
        setGarments(refreshed)
      }
      await persistTrip({ ...trip, status: 'completed' })
      if (sendToLaundry) {
        showNotice(
          `Trip completed! ${laundryCount} garment${laundryCount === 1 ? '' : 's'} sent to laundry (+1 wear).`,
        )
      } else {
        showNotice('Trip completed! Closet laundry state unchanged.')
      }
    } finally {
      setBusyAction(false)
    }
  }

  async function handleReopenTrip() {
    if (!trip || busyAction) return
    setBusyAction(true)
    try {
      await persistTrip({ ...trip, status: 'packing' })
      setTab('outbound')
      showNotice('Trip reopened for packing.')
    } finally {
      setBusyAction(false)
    }
  }

  async function handleDeleteTrip() {
    if (!trip || busyAction) return
    setBusyAction(true)
    try {
      await deleteTrip(trip.id)
      onTripChanged?.()
      onTripDeleted?.()
      onBack()
    } finally {
      setBusyAction(false)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center py-20 text-sm text-slate-500">
        Loading checklist...
      </div>
    )
  }

  if (!trip) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
        <AlertCircle className="mb-3 h-10 w-10 text-slate-400" aria-hidden="true" />
        <h2 className="text-base font-semibold text-slate-900">Trip not found</h2>
        <p className="mt-1 max-w-xs text-xs text-slate-500">
          This trip may have been deleted or belongs to the other workspace mode.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back</span>
        </button>
      </div>
    )
  }

  // --- Derived progress ---
  const outboundGarmentReady = trip.packedGarments.filter(
    (g) => g.outboundPacked || g.wearingInTransit,
  ).length
  const outboundEssReady = trip.packedEssentials.filter((e) => e.outboundPacked).length
  const outboundNcReady = trip.travelNonClothing.filter((n) => n.outboundPacked).length
  const totalItems =
    trip.packedGarments.length +
    trip.packedEssentials.length +
    trip.travelNonClothing.length
  const outboundReadyCount = outboundGarmentReady + outboundEssReady + outboundNcReady
  const outboundPct =
    totalItems > 0 ? Math.round((outboundReadyCount / totalItems) * 100) : 0

  const returnGarmentChecked = trip.packedGarments.filter((g) => g.returnChecked).length
  const returnEssChecked = trip.packedEssentials.filter((e) => e.returnChecked).length
  const returnNcChecked = trip.travelNonClothing.filter((n) => n.returnChecked).length
  const returnCheckedCount = returnGarmentChecked + returnEssChecked + returnNcChecked
  const returnMissingCount = totalItems - returnCheckedCount
  const returnPct =
    totalItems > 0 ? Math.round((returnCheckedCount / totalItems) * 100) : 0

  const wearingHomeGarments = trip.packedGarments.filter(
    (g) => (g.wearingHome ?? g.wearingInTransit),
  )
  const bagHomeGarments = trip.packedGarments.filter(
    (g) => !(g.wearingHome ?? g.wearingInTransit),
  )

  const visibleBagHome = missingOnly
    ? bagHomeGarments.filter((g) => !g.returnChecked)
    : bagHomeGarments
  const visibleWearingHome = missingOnly
    ? wearingHomeGarments.filter((g) => !g.returnChecked)
    : wearingHomeGarments
  const visibleReturnEssentials = missingOnly
    ? trip.packedEssentials.filter((e) => !e.returnChecked)
    : trip.packedEssentials
  const visibleReturnNonClothing = missingOnly
    ? trip.travelNonClothing.filter((n) => !n.returnChecked)
    : trip.travelNonClothing

  const statusBadge = getStatusBadge(trip.status)

  function renderReturnGarmentRow(item: PackedGarment, isWearingHome: boolean) {
    const garment = garmentsById.get(item.garmentId)
    const missing = !garment
    return (
      <li
        key={item.garmentId}
        className={`flex items-center gap-3 px-3.5 py-2.5 transition-colors ${
          item.returnChecked ? 'bg-emerald-50/40' : 'bg-white'
        }`}
      >
        <button
          type="button"
          onClick={() => handleToggleReturnGarment(item.garmentId)}
          aria-pressed={item.returnChecked}
          aria-label={`Mark ${garment?.name ?? 'removed item'} as ${
            item.returnChecked ? 'not accounted for' : 'accounted for'
          }`}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <span
            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
              item.returnChecked
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-slate-300 bg-white text-transparent'
            }`}
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
          </span>

          {missing ? (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-dashed border-amber-300 bg-amber-50 text-amber-600">
              <AlertCircle className="h-5 w-5" aria-hidden="true" />
            </div>
          ) : (
            <GarmentThumb
              garment={garment}
              className={`h-12 w-12 shrink-0 rounded-xl border border-slate-200/80 ${
                item.returnChecked ? 'opacity-65' : ''
              }`}
            />
          )}

          <div className="min-w-0 flex-1">
            <p
              className={`truncate text-[13px] font-semibold ${
                item.returnChecked ? 'text-slate-500 line-through' : 'text-slate-900'
              }`}
            >
              {missing ? 'Removed from closet' : garment.name}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-slate-500">
              {item.roleReason}
              {missing ? ' · deleted garment' : ''}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleToggleWearingHome(item.garmentId)}
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 text-[10px] font-semibold transition-colors ${
            isWearingHome
              ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
          }`}
        >
          <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
          <span>{isWearingHome ? 'Put in Bag' : 'Wear Home'}</span>
        </button>
      </li>
    )
  }

  return (
    <div className="flex flex-1 flex-col space-y-4 px-4 pb-10 pt-3">
      {/* Top Bar */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back</span>
          </button>

          <div className="flex items-center gap-1.5">
            {trip.status === 'completed' && (
              <button
                type="button"
                onClick={() => void handleReopenTrip()}
                disabled={busyAction}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Reopen</span>
              </button>
            )}
            {confirmDelete ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleDeleteTrip()}
                  disabled={busyAction}
                  className="rounded-full bg-rose-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded-full border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label="Delete trip"
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Delete</span>
              </button>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-slate-900">
                {trip.name}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {trip.destinationCity} · {trip.days}d · starts {trip.startDate}
              </p>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusBadge.className}`}
            >
              {statusBadge.label}
            </span>
          </div>
        </div>

        {notice && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{notice}</span>
          </div>
        )}
      </div>

      {/* 2-Tab Switch */}
      <div
        role="tablist"
        aria-label="Checklist phase"
        className="grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'outbound'}
          onClick={() => setTab('outbound')}
          className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-all ${
            tab === 'outbound'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Backpack className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Going Out</span>
          <span
            className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
              tab === 'outbound'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-200 text-slate-600'
            }`}
          >
            {outboundReadyCount}/{totalItems}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'return'}
          onClick={() => setTab('return')}
          className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-all ${
            tab === 'return'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Luggage className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Coming Home</span>
          <span
            className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
              trip.status === 'traveling' || trip.status === 'returning'
                ? 'bg-amber-500 text-white'
                : tab === 'return'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-200 text-slate-600'
            }`}
          >
            {returnCheckedCount}/{totalItems}
          </span>
        </button>
      </div>

      {/* TAB A: OUTBOUND PACKING */}
      {tab === 'outbound' && (
        <div className="space-y-4">
          {/* Progress Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900">
                {outboundReadyCount} of {totalItems} items ready
              </span>
              <span className="font-bold tabular-nums text-indigo-700">
                {outboundPct}%
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                style={{ width: `${outboundPct}%` }}
              />
            </div>
            {outboundGarmentReady > 0 && (
              <p className="mt-2 text-[11px] text-slate-500">
                {trip.packedGarments.filter((g) => g.outboundPacked).length} in bag ·{' '}
                {trip.packedGarments.filter((g) => g.wearingInTransit).length} wearing in
                transit
              </p>
            )}
          </section>

          {/* Garments */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-3.5 py-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Garments ({trip.packedGarments.length})
              </h3>
              <span className="text-[10px] text-slate-500">Tap item or Wearing</span>
            </div>
            <ul className="divide-y divide-slate-100">
              {trip.packedGarments.map((item) => {
                const garment = garmentsById.get(item.garmentId)
                const missing = !garment
                const ready = item.outboundPacked || item.wearingInTransit
                return (
                  <li
                    key={item.garmentId}
                    className={`flex items-center gap-3 px-3.5 py-2.5 transition-colors ${
                      item.wearingInTransit
                        ? 'bg-sky-50/50'
                        : item.outboundPacked
                          ? 'bg-emerald-50/40'
                          : 'bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleOutboundGarment(item.garmentId)}
                      aria-pressed={item.outboundPacked}
                      aria-label={`Mark ${garment?.name ?? 'removed item'} ${
                        item.outboundPacked ? 'not packed' : 'in bag'
                      }`}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                          ready
                            ? item.wearingInTransit
                              ? 'border-sky-600 bg-sky-600 text-white'
                              : 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-300 bg-white text-transparent'
                        }`}
                      >
                        {item.wearingInTransit ? (
                          <Shirt className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </span>

                      {missing ? (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-dashed border-amber-300 bg-amber-50 text-amber-600">
                          <AlertCircle className="h-5 w-5" aria-hidden="true" />
                        </div>
                      ) : (
                        <GarmentThumb
                          garment={garment}
                          className={`h-12 w-12 shrink-0 rounded-xl border border-slate-200/80 ${
                            ready ? 'opacity-70' : ''
                          }`}
                        />
                      )}

                      <div className="min-w-0 flex-1">
                        <p
                          className={`truncate text-[13px] font-semibold ${
                            ready ? 'text-slate-600' : 'text-slate-900'
                          }`}
                        >
                          {missing ? 'Removed from closet' : garment.name}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                            {item.roleReason}
                          </span>
                          {item.outboundPacked && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                              In Bag
                            </span>
                          )}
                          {missing && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                              Deleted
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleWearingTransit(item.garmentId)}
                      aria-pressed={item.wearingInTransit}
                      className={`shrink-0 rounded-full px-2.5 py-1.5 text-[10px] font-semibold transition-colors ${
                        item.wearingInTransit
                          ? 'bg-sky-600 text-white shadow-sm'
                          : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      Wearing
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>

          {/* Essentials */}
          {trip.packedEssentials.length > 0 && (
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 bg-slate-50/80 px-3.5 py-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Essentials
                </h3>
              </div>
              <ul className="divide-y divide-slate-100">
                {trip.packedEssentials.map((item) => (
                  <li key={item.essentialId}>
                    <button
                      type="button"
                      onClick={() => handleToggleOutboundEssential(item.essentialId)}
                      aria-pressed={item.outboundPacked}
                      className={`flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors ${
                        item.outboundPacked ? 'bg-emerald-50/40' : 'bg-white hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                          item.outboundPacked
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-300 bg-white text-transparent'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <span
                        className={`flex-1 text-xs font-semibold ${
                          item.outboundPacked ? 'text-slate-500 line-through' : 'text-slate-900'
                        }`}
                      >
                        {item.label} ×{item.requiredQty}
                      </span>
                      <span className="text-[10px] font-medium text-slate-400">
                        {item.outboundPacked ? 'Packed' : 'Tap to check'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Non-Clothing Essentials */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="border-b border-slate-100 bg-slate-50/80 px-3.5 py-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Non-Clothing Essentials
              </h3>
            </div>
            <ul className="divide-y divide-slate-100">
              {trip.travelNonClothing.map((item) => (
                <li
                  key={item.id}
                  className={`flex items-center gap-2 pr-2 transition-colors ${
                    item.outboundPacked ? 'bg-emerald-50/40' : 'bg-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleToggleOutboundNonClothing(item.id)}
                    aria-pressed={item.outboundPacked}
                    className="flex min-w-0 flex-1 items-center gap-3 px-3.5 py-3 text-left"
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                        item.outboundPacked
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-300 bg-white text-transparent'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span
                      className={`truncate text-xs font-semibold ${
                        item.outboundPacked ? 'text-slate-500 line-through' : 'text-slate-900'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveNonClothing(item.id)}
                    aria-label={`Remove ${item.label}`}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>

            <form
              onSubmit={handleAddNonClothing}
              className="flex items-center gap-2 border-t border-slate-100 bg-slate-50/50 p-3"
            >
              <input
                type="text"
                value={newItemLabel}
                onChange={(e) => setNewItemLabel(e.target.value)}
                placeholder="Add item (e.g., Passport, Sunglasses)"
                aria-label="Add non-clothing item"
                className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newItemLabel.trim()}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add item</span>
              </button>
            </form>
          </section>

          {/* Outbound CTA */}
          <div className="pt-1">
            {trip.status === 'traveling' || trip.status === 'returning' ? (
              <button
                type="button"
                onClick={() => setTab('return')}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-amber-600"
              >
                <Luggage className="h-4 w-4" aria-hidden="true" />
                <span>Open Hotel Return Audit</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleStartTrip()}
                disabled={busyAction}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-slate-800 disabled:opacity-60"
              >
                <PlaneTakeoff className="h-4 w-4" aria-hidden="true" />
                <span>All Packed — Start Trip</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* TAB B: HOTEL RETURN AUDIT */}
      {tab === 'return' && (
        <div className="space-y-4">
          {/* Progress + Filter Card */}
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-900">
                Hotel Checkout Audit: {returnCheckedCount} of {totalItems} accounted for
              </span>
              <span className="font-bold tabular-nums text-emerald-700">
                {returnPct}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                style={{ width: `${returnPct}%` }}
              />
            </div>

            <button
              type="button"
              onClick={() => setMissingOnly((v) => !v)}
              aria-pressed={missingOnly}
              className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                missingOnly
                  ? 'border-amber-500 bg-amber-500 text-white shadow-sm'
                  : returnMissingCount > 0
                    ? 'border-amber-200 bg-amber-50 text-amber-900 hover:border-amber-300'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              <span className="flex items-center gap-2">
                <Eye className="h-4 w-4" aria-hidden="true" />
                <span>Still Missing Only</span>
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                  missingOnly
                    ? 'bg-white/25 text-white'
                    : returnMissingCount > 0
                      ? 'bg-amber-200/80 text-amber-900'
                      : 'bg-emerald-200/80 text-emerald-900'
                }`}
              >
                {returnMissingCount === 0
                  ? 'All found!'
                  : `${returnMissingCount} left`}
              </span>
            </button>
          </section>

          {missingOnly && returnMissingCount === 0 && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-8 text-center">
              <Sparkles className="mx-auto mb-2 h-6 w-6 text-emerald-600" aria-hidden="true" />
              <p className="text-sm font-semibold text-emerald-900">
                Nothing left behind!
              </p>
              <p className="mt-1 text-xs text-emerald-700">
                Every garment, essential, and charger is accounted for.
              </p>
            </div>
          )}

          {/* Pack Back in Bag */}
          {visibleBagHome.length > 0 && (
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-3.5 py-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Pack Back in Bag ({visibleBagHome.length})
                </h3>
                <span className="text-[10px] text-slate-400">Suitcase check</span>
              </div>
              <ul className="divide-y divide-slate-100">
                {visibleBagHome.map((item) => renderReturnGarmentRow(item, false))}
              </ul>
            </section>
          )}

          {/* Wearing Home */}
          {visibleWearingHome.length > 0 && (
            <section className="overflow-hidden rounded-2xl border border-sky-200 bg-white">
              <div className="flex items-center justify-between border-b border-sky-100 bg-sky-50/70 px-3.5 py-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-sky-900">
                  Wearing Home ({visibleWearingHome.length})
                </h3>
                <span className="text-[10px] text-sky-700">On your body</span>
              </div>
              <ul className="divide-y divide-slate-100">
                {visibleWearingHome.map((item) => renderReturnGarmentRow(item, true))}
              </ul>
            </section>
          )}

          {/* Essentials */}
          {visibleReturnEssentials.length > 0 && (
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 bg-slate-50/80 px-3.5 py-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Essentials ({visibleReturnEssentials.length})
                </h3>
              </div>
              <ul className="divide-y divide-slate-100">
                {visibleReturnEssentials.map((item) => (
                  <li key={item.essentialId}>
                    <button
                      type="button"
                      onClick={() => handleToggleReturnEssential(item.essentialId)}
                      aria-pressed={item.returnChecked}
                      className={`flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors ${
                        item.returnChecked ? 'bg-emerald-50/40' : 'bg-white hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                          item.returnChecked
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-300 bg-white text-transparent'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <span
                        className={`flex-1 text-xs font-semibold ${
                          item.returnChecked ? 'text-slate-500 line-through' : 'text-slate-900'
                        }`}
                      >
                        {item.label} ×{item.requiredQty}
                      </span>
                      <span className="text-[10px] font-medium text-slate-400">
                        {item.returnChecked ? 'Accounted' : 'Check bag'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Non-Clothing Return Check */}
          {visibleReturnNonClothing.length > 0 && (
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 bg-slate-50/80 px-3.5 py-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Chargers, Docs &amp; Extras ({visibleReturnNonClothing.length})
                </h3>
              </div>
              <ul className="divide-y divide-slate-100">
                {visibleReturnNonClothing.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleToggleReturnNonClothing(item.id)}
                      aria-pressed={item.returnChecked}
                      className={`flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors ${
                        item.returnChecked ? 'bg-emerald-50/40' : 'bg-white hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                          item.returnChecked
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-300 bg-white text-transparent'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <span
                        className={`flex-1 text-xs font-semibold ${
                          item.returnChecked ? 'text-slate-500 line-through' : 'text-slate-900'
                        }`}
                      >
                        {item.label}
                      </span>
                      <span className="text-[10px] font-medium text-slate-400">
                        {item.returnChecked ? 'Accounted' : 'Check outlets!'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Complete Trip Card */}
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            {trip.status === 'completed' ? (
              <div className="space-y-2 text-center">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Trip Completed</span>
                </div>
                <p className="text-xs text-slate-600">
                  All done! You can reopen this trip anytime from the top bar.
                </p>
              </div>
            ) : (
              <>
                <label className="flex cursor-pointer items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={sendToLaundry}
                    onChange={(e) => setSendToLaundry(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-slate-900"
                  />
                  <span className="text-xs leading-snug text-slate-700">
                    <span className="font-semibold text-slate-900">
                      Mark packed clothes as dirty (send to laundry) &amp; +1 wear count?
                    </span>
                    <span className="mt-0.5 block text-[11px] text-slate-500">
                      {isDemo
                        ? 'Optional in Demo Mode — check to test the laundry hamper.'
                        : 'Updates your closet laundry hamper and wear counts automatically.'}
                    </span>
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() => void handleCompleteTrip()}
                  disabled={busyAction}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Complete Trip</span>
                </button>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
