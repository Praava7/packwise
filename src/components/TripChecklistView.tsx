import {
  AlertCircle,
  ArrowLeft,
  ArrowLeftRight,
  Backpack,
  Camera,
  Check,
  CheckCircle2,
  Eye,
  Loader2,
  Luggage,
  PlaneTakeoff,
  Plus,
  RotateCcw,
  Shirt,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react'
import { generateGarmentPlaceholderSvg } from '../data/demoCloset'
import {
  createGarmentId,
  deleteTrip,
  getGarmentsByMode,
  getTrip,
  saveGarment,
  saveTrip,
  sendGarmentsToLaundry,
  type BoughtTripItem,
  type EssentialId,
  type Garment,
  type GarmentColor,
  type PackedGarment,
  type Trip,
  type WorkspaceMode,
} from '../db/wardrobeDb'
import {
  compressImageFile,
  detectDominantGarmentColor,
} from '../utils/imageCompress'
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
  const [addBoughtToCloset, setAddBoughtToCloset] = useState(true)
  const [notice, setNotice] = useState<string | null>(null)
  const [busyAction, setBusyAction] = useState(false)

  // Bought on Trip inline drawer state
  const [boughtFormOpen, setBoughtFormOpen] = useState(false)
  const [boughtName, setBoughtName] = useState('')
  const [boughtPhoto, setBoughtPhoto] = useState<string | null>(null)
  const [boughtIsClothing, setBoughtIsClothing] = useState(true)
  const [boughtCompressing, setBoughtCompressing] = useState(false)
  const [boughtError, setBoughtError] = useState<string | null>(null)
  const boughtFileInputRef = useRef<HTMLInputElement | null>(null)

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

  // --- Bought on Trip handlers ---
  function handleOpenBoughtForm() {
    setBoughtError(null)
    setBoughtFormOpen(true)
    if (tab !== 'return') setTab('return')
  }

  function handleResetBoughtForm() {
    setBoughtName('')
    setBoughtPhoto(null)
    setBoughtIsClothing(true)
    setBoughtError(null)
    setBoughtFormOpen(false)
  }

  async function handleBoughtPhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBoughtError(null)
    setBoughtCompressing(true)
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 800,
        quality: 0.8,
      })
      setBoughtPhoto(compressed)
    } catch (err) {
      setBoughtError(
        err instanceof Error ? err.message : 'Could not process selected photo.',
      )
    } finally {
      setBoughtCompressing(false)
    }
  }

  function handleAddBoughtItem(e: FormEvent) {
    e.preventDefault()
    if (!trip) return
    const name = boughtName.trim()
    if (!name) {
      setBoughtError('Enter a name for the item you bought.')
      return
    }
    const newItem: BoughtTripItem = {
      id: `bought-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      ...(boughtPhoto ? { photoData: boughtPhoto } : {}),
      isClothing: boughtIsClothing,
      returnChecked: false,
      addedToCloset: false,
      createdAt: Date.now(),
    }
    const nextBought = [...(trip.boughtOnTrip ?? []), newItem]
    void persistTrip({ ...trip, boughtOnTrip: nextBought })
    handleResetBoughtForm()
    showNotice(`Added "${name}" to Bought on Trip audit.`)
  }

  function handleToggleReturnBought(id: string) {
    if (!trip) return
    const nextBought = (trip.boughtOnTrip ?? []).map((item) =>
      item.id === id ? { ...item, returnChecked: !item.returnChecked } : item,
    )
    void persistTrip({ ...trip, boughtOnTrip: nextBought })
  }

  function handleRemoveBoughtItem(id: string) {
    if (!trip) return
    const nextBought = (trip.boughtOnTrip ?? []).filter((item) => item.id !== id)
    void persistTrip({ ...trip, boughtOnTrip: nextBought })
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
      }

      let addedClosetCount = 0
      let nextBoughtOnTrip = trip.boughtOnTrip
      const pendingClothing = (trip.boughtOnTrip ?? []).filter(
        (item) => item.isClothing && !item.addedToCloset,
      )
      if (addBoughtToCloset && pendingClothing.length > 0) {
        const addedIds = new Set<string>()
        for (const item of pendingClothing) {
          let detectedColor: GarmentColor = 'other'
          if (item.photoData) {
            detectedColor = await detectDominantGarmentColor(item.photoData).catch(
              () => 'other',
            )
          }
          const newGarment: Garment = {
            id: createGarmentId(),
            name: item.name,
            category: 'top',
            primaryColor: detectedColor,
            warmth: 'light',
            formality: 'casual',
            rainSafe: false,
            pattern: 'solid',
            fit: 'regular',
            imageData:
              item.photoData ?? generateGarmentPlaceholderSvg('top', detectedColor),
            isClean: true,
            wearCount: 0,
            isDemo,
            createdAt: Date.now() + addedClosetCount,
          }
          await saveGarment(newGarment)
          addedIds.add(item.id)
          addedClosetCount += 1
        }
        nextBoughtOnTrip = (trip.boughtOnTrip ?? []).map((item) =>
          addedIds.has(item.id) ? { ...item, addedToCloset: true } : item,
        )
      }

      if (sendToLaundry || addedClosetCount > 0) {
        const refreshed = await getGarmentsByMode(isDemo)
        setGarments(refreshed)
      }

      await persistTrip({
        ...trip,
        status: 'completed',
        ...(nextBoughtOnTrip ? { boughtOnTrip: nextBoughtOnTrip } : {}),
      })

      const parts = ['Trip completed!']
      if (sendToLaundry) {
        parts.push(
          `${laundryCount} garment${laundryCount === 1 ? '' : 's'} sent to laundry (+1 wear).`,
        )
      } else {
        parts.push('Closet laundry state unchanged.')
      }
      if (addedClosetCount > 0) {
        parts.push(
          `Added ${addedClosetCount} newly bought item${
            addedClosetCount === 1 ? '' : 's'
          } to your Closet.`,
        )
      }
      showNotice(parts.join(' '))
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
  const boughtItems = trip.boughtOnTrip ?? []
  const pendingBoughtClothingCount = boughtItems.filter(
    (b) => b.isClothing && !b.addedToCloset,
  ).length

  const outboundGarmentReady = trip.packedGarments.filter(
    (g) => g.outboundPacked || g.wearingInTransit,
  ).length
  const outboundEssReady = trip.packedEssentials.filter((e) => e.outboundPacked).length
  const outboundNcReady = trip.travelNonClothing.filter((n) => n.outboundPacked).length
  const outboundTotalItems =
    trip.packedGarments.length +
    trip.packedEssentials.length +
    trip.travelNonClothing.length
  const outboundReadyCount = outboundGarmentReady + outboundEssReady + outboundNcReady
  const outboundPct =
    outboundTotalItems > 0
      ? Math.round((outboundReadyCount / outboundTotalItems) * 100)
      : 0

  const returnGarmentChecked = trip.packedGarments.filter((g) => g.returnChecked).length
  const returnEssChecked = trip.packedEssentials.filter((e) => e.returnChecked).length
  const returnNcChecked = trip.travelNonClothing.filter((n) => n.returnChecked).length
  const returnBoughtChecked = boughtItems.filter((b) => b.returnChecked).length
  const returnTotalItems = outboundTotalItems + boughtItems.length
  const returnCheckedCount =
    returnGarmentChecked + returnEssChecked + returnNcChecked + returnBoughtChecked
  const returnMissingCount = returnTotalItems - returnCheckedCount
  const returnPct =
    returnTotalItems > 0
      ? Math.round((returnCheckedCount / returnTotalItems) * 100)
      : 0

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
  const visibleBoughtOnTrip = missingOnly
    ? boughtItems.filter((b) => !b.returnChecked)
    : boughtItems

  const statusBadge = getStatusBadge(trip.status)

  function renderReturnGarmentRow(item: PackedGarment, isWearingHome: boolean) {
    const garment = garmentsById.get(item.garmentId)
    const missing = !garment
    return (
      <li
        key={item.garmentId}
        className={`flex items-center gap-3 px-3.5 py-2.5 transition-colors ${
          item.returnChecked ? 'bg-emerald-50/45' : 'bg-white'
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
          <div
            className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border transition-colors ${
              item.returnChecked ? 'border-emerald-300' : 'border-slate-200/80'
            }`}
          >
            {missing ? (
              <div className="flex h-full w-full items-center justify-center border border-dashed border-amber-300 bg-amber-50 text-amber-600">
                <AlertCircle className="h-6 w-6" aria-hidden="true" />
              </div>
            ) : (
              <GarmentThumb
                garment={garment}
                className={`h-full w-full transition-opacity ${
                  item.returnChecked ? 'opacity-55' : ''
                }`}
              />
            )}
            {item.returnChecked && (
              <span
                aria-hidden="true"
                className="absolute inset-0 flex items-center justify-center bg-emerald-600/20"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-white shadow-md">
                  <Check className="h-4 w-4" strokeWidth={3} />
                </span>
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <p
              className={`truncate text-[13px] font-semibold transition-colors ${
                item.returnChecked ? 'text-slate-500 line-through' : 'text-slate-900'
              }`}
            >
              {missing ? 'Removed from closet' : garment.name}
            </p>
            <div
              className={`mt-1 flex flex-wrap items-center gap-1.5 transition-opacity ${
                item.returnChecked ? 'opacity-65' : ''
              }`}
            >
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                {item.roleReason}
                {missing ? ' · deleted' : ''}
              </span>
              {item.returnChecked && (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                  Checked
                </span>
              )}
            </div>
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
            <div className="flex shrink-0 items-center gap-1.5">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusBadge.className}`}
              >
                {statusBadge.label}
              </span>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
            <span className="text-[11px] text-slate-500">
              {boughtItems.length > 0
                ? `${boughtItems.length} item${boughtItems.length === 1 ? '' : 's'} bought on trip`
                : 'Picked up something while traveling?'}
            </span>
            <button
              type="button"
              onClick={handleOpenBoughtForm}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-indigo-50 px-3 py-1.5 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-200 transition-colors hover:bg-indigo-100"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bought on Trip</span>
            </button>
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
            {outboundReadyCount}/{outboundTotalItems}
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
            {returnCheckedCount}/{returnTotalItems}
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
                {outboundReadyCount} of {outboundTotalItems} items ready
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
                      <div
                        className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border transition-colors ${
                          item.wearingInTransit
                            ? 'border-sky-300'
                            : item.outboundPacked
                              ? 'border-emerald-300'
                              : 'border-slate-200/80'
                        }`}
                      >
                        {missing ? (
                          <div className="flex h-full w-full items-center justify-center border border-dashed border-amber-300 bg-amber-50 text-amber-600">
                            <AlertCircle className="h-6 w-6" aria-hidden="true" />
                          </div>
                        ) : (
                          <GarmentThumb
                            garment={garment}
                            className={`h-full w-full transition-opacity ${
                              ready ? 'opacity-55' : ''
                            }`}
                          />
                        )}
                        {item.outboundPacked && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-0 flex items-center justify-center bg-emerald-600/20"
                          >
                            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-white shadow-md">
                              <Check className="h-4 w-4" strokeWidth={3} />
                            </span>
                          </span>
                        )}
                        {item.wearingInTransit && !item.outboundPacked && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-0 flex items-center justify-center bg-sky-600/20"
                          >
                            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-sky-600 text-white shadow-md">
                              <Shirt className="h-3.5 w-3.5" />
                            </span>
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p
                          className={`truncate text-[13px] font-semibold transition-colors ${
                            ready ? 'text-slate-500 line-through' : 'text-slate-900'
                          }`}
                        >
                          {missing ? 'Removed from closet' : garment.name}
                        </p>
                        <div
                          className={`mt-1 flex flex-wrap items-center gap-1.5 transition-opacity ${
                            ready ? 'opacity-65' : ''
                          }`}
                        >
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                            {item.roleReason}
                          </span>
                          {item.outboundPacked && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                              In Bag
                            </span>
                          )}
                          {item.wearingInTransit && (
                            <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-800">
                              Wearing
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
                Hotel Checkout Audit: {returnCheckedCount} of {returnTotalItems} accounted for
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

          {/* Innerwear & Basics */}
          {visibleReturnEssentials.length > 0 && (
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 bg-slate-50/80 px-3.5 py-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Innerwear &amp; Basics ({visibleReturnEssentials.length})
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

          {/* Non-Clothing Essentials */}
          {visibleReturnNonClothing.length > 0 && (
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 bg-slate-50/80 px-3.5 py-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Non-Clothing Essentials ({visibleReturnNonClothing.length})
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

          {/* Bought on Trip — Don't Leave Behind */}
          <section className="overflow-hidden rounded-2xl border border-indigo-200 bg-white">
            <div className="flex items-center justify-between gap-2 border-b border-indigo-100 bg-indigo-50/70 px-3.5 py-2.5">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-indigo-900">
                <ShoppingBag className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                <span>
                  Bought on Trip — Don&apos;t Leave Behind ({visibleBoughtOnTrip.length})
                </span>
              </h3>
              <button
                type="button"
                onClick={() =>
                  boughtFormOpen ? handleResetBoughtForm() : setBoughtFormOpen(true)
                }
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-indigo-600 px-2.5 py-1 text-[10px] font-semibold text-white transition-colors hover:bg-indigo-700"
              >
                {boughtFormOpen ? (
                  <>
                    <X className="h-3 w-3" aria-hidden="true" />
                    <span>Close</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    <span>Bought on Trip</span>
                  </>
                )}
              </button>
            </div>

            {boughtFormOpen && (
              <form
                onSubmit={handleAddBoughtItem}
                className="space-y-3 border-b border-indigo-100 bg-indigo-50/30 p-3.5"
              >
                <div className="flex items-start gap-3">
                  <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-dashed border-indigo-300 bg-white">
                    {boughtPhoto ? (
                      <>
                        <img
                          src={boughtPhoto}
                          alt="New trip purchase preview"
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => setBoughtPhoto(null)}
                          aria-label="Remove photo"
                          className="absolute right-0.5 top-0.5 rounded-full bg-slate-900/75 p-0.5 text-white hover:bg-slate-900"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => boughtFileInputRef.current?.click()}
                        disabled={boughtCompressing}
                        className="flex h-full w-full flex-col items-center justify-center gap-0.5 text-indigo-600 hover:bg-indigo-50"
                      >
                        {boughtCompressing ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Camera className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span className="text-[9px] font-semibold">Photo</span>
                      </button>
                    )}
                    <input
                      ref={boughtFileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleBoughtPhotoChange(e)}
                      className="hidden"
                    />
                  </div>

                  <div className="min-w-0 flex-1 space-y-2">
                    <input
                      type="text"
                      value={boughtName}
                      onChange={(e) => {
                        setBoughtName(e.target.value)
                        if (boughtError) setBoughtError(null)
                      }}
                      placeholder="e.g., Linen Souvenir Shirt, Leather Belt"
                      aria-label="Bought item name"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => boughtFileInputRef.current?.click()}
                      disabled={boughtCompressing}
                      className="text-[11px] font-semibold text-indigo-700 hover:underline disabled:opacity-50"
                    >
                      {boughtPhoto ? 'Change photo' : 'Add optional photo (auto-compressed)'}
                    </button>
                  </div>
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={boughtIsClothing}
                    onChange={(e) => setBoughtIsClothing(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                  />
                  <span className="font-medium">
                    This is clothing (add to my Closet after trip)
                  </span>
                </label>

                {boughtError && (
                  <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-700 ring-1 ring-rose-200">
                    {boughtError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleResetBoughtForm}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={boughtCompressing}
                    className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add Item</span>
                  </button>
                </div>
              </form>
            )}

            {visibleBoughtOnTrip.length === 0 ? (
              <p className="px-3.5 py-4 text-center text-xs text-slate-500">
                {boughtItems.length > 0 && missingOnly
                  ? 'All bought items are accounted for!'
                  : 'No mid-trip purchases yet. Tap "+ Bought on Trip" to track shopping & souvenirs.'}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {visibleBoughtOnTrip.map((item) => (
                  <li
                    key={item.id}
                    className={`flex items-center gap-3 px-3.5 py-2.5 transition-colors ${
                      item.returnChecked ? 'bg-emerald-50/45' : 'bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleReturnBought(item.id)}
                      aria-pressed={item.returnChecked}
                      aria-label={`Mark ${item.name} as ${
                        item.returnChecked ? 'not accounted for' : 'accounted for'
                      }`}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <div
                        className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border transition-colors ${
                          item.returnChecked ? 'border-emerald-300' : 'border-indigo-200'
                        }`}
                      >
                        {item.photoData ? (
                          <img
                            src={item.photoData}
                            alt={item.name}
                            loading="lazy"
                            className={`h-full w-full object-cover transition-opacity ${
                              item.returnChecked ? 'opacity-55' : ''
                            }`}
                          />
                        ) : (
                          <div
                            className={`flex h-full w-full items-center justify-center bg-indigo-50 text-indigo-500 transition-opacity ${
                              item.returnChecked ? 'opacity-55' : ''
                            }`}
                          >
                            <ShoppingBag className="h-6 w-6" aria-hidden="true" />
                          </div>
                        )}
                        {item.returnChecked && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-0 flex items-center justify-center bg-emerald-600/20"
                          >
                            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-white shadow-md">
                              <Check className="h-4 w-4" strokeWidth={3} />
                            </span>
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p
                          className={`truncate text-[13px] font-semibold transition-colors ${
                            item.returnChecked
                              ? 'text-slate-500 line-through'
                              : 'text-slate-900'
                          }`}
                        >
                          {item.name}
                        </p>
                        <div
                          className={`mt-1 flex flex-wrap items-center gap-1.5 transition-opacity ${
                            item.returnChecked ? 'opacity-65' : ''
                          }`}
                        >
                          {item.addedToCloset ? (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                              Added to Closet
                            </span>
                          ) : item.isClothing ? (
                            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 ring-1 ring-indigo-200">
                              Clothing · saves to Closet
                            </span>
                          ) : (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                              Souvenir / Other
                            </span>
                          )}
                          {item.returnChecked && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                              Accounted
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRemoveBoughtItem(item.id)}
                      aria-label={`Remove ${item.name}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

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
                {pendingBoughtClothingCount > 0 && (
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/60 p-2.5">
                    <input
                      type="checkbox"
                      checked={addBoughtToCloset}
                      onChange={(e) => setAddBoughtToCloset(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-indigo-300 accent-indigo-600"
                    />
                    <span className="text-xs leading-snug text-indigo-950">
                      <span className="font-semibold">
                        Add {pendingBoughtClothingCount} newly bought clothing item
                        {pendingBoughtClothingCount === 1 ? '' : 's'} to my Closet
                      </span>
                      <span className="mt-0.5 block text-[11px] text-indigo-700">
                        Keeps compressed photo and auto-detects dominant color locally.
                      </span>
                    </span>
                  </label>
                )}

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
