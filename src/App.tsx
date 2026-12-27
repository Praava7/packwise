import { CalendarCheck, Luggage, Settings, Shirt, type LucideIcon } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { ClosetView } from './components/ClosetView'
import { PwaUpdateBanner } from './components/PwaUpdateBanner'
import {
  getWorkspaceMode,
  setWorkspaceMode,
  type WorkspaceMode,
} from './db/wardrobeDb'

const PackView = lazy(() =>
  import('./components/PackView').then((m) => ({ default: m.PackView })),
)
const TodayView = lazy(() =>
  import('./components/TodayView').then((m) => ({ default: m.TodayView })),
)
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView })),
)
const TripChecklistView = lazy(() =>
  import('./components/TripChecklistView').then((m) => ({
    default: m.TripChecklistView,
  })),
)

function ViewFallback() {
  return (
    <div className="flex flex-1 items-center justify-center p-10">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-slate-900" aria-label="Loading view" />
    </div>
  )
}

type TabId = 'closet' | 'pack' | 'today' | 'settings'

interface NavTab {
  id: TabId
  label: string
  icon: LucideIcon
  heading: string
  description: string
}

const TABS: readonly NavTab[] = [
  {
    id: 'closet',
    label: 'Closet',
    icon: Shirt,
    heading: 'Your Wardrobe',
    description: 'Local-first garments, SVG demo items, and innerwear counters.',
  },
  {
    id: 'pack',
    label: 'Pack',
    icon: Luggage,
    heading: 'Trip Packing',
    description: 'Weather-aware capsule packing math, outfit combos, and saved trips.',
  },
  {
    id: 'today',
    label: 'Today',
    icon: CalendarCheck,
    heading: 'Today',
    description: 'Weather-aware daily outfits, active trip shortcut, and laundry reset.',
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: Settings,
    heading: 'Settings',
    description: 'Local-first controls, style profile, optional BYOK AI, and .zip backups.',
  },
]

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('closet')
  const [mode, setMode] = useState<WorkspaceMode>(() => getWorkspaceMode())
  const [dataVersion, setDataVersion] = useState(0)
  const [activeChecklistTripId, setActiveChecklistTripId] = useState<string | null>(
    null,
  )
  const isPersonal = mode === 'personal'

  function handleSwitchMode(nextMode: WorkspaceMode) {
    setWorkspaceMode(nextMode)
    setMode(nextMode)
    setActiveChecklistTripId(null)
  }

  function handleDataRestored(nextMode: WorkspaceMode) {
    setWorkspaceMode(nextMode)
    setMode(nextMode)
    setActiveChecklistTripId(null)
    setDataVersion((v) => v + 1)
  }

  function handleSelectTab(nextTab: TabId) {
    setActiveChecklistTripId(null)
    setActiveTab(nextTab)
  }

  return (
    <div className="min-h-dvh bg-slate-100 sm:py-6">
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-white shadow-sm sm:min-h-[calc(100dvh-3rem)] sm:overflow-clip sm:rounded-3xl sm:border sm:border-slate-200 sm:shadow-lg md:max-w-3xl">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200/80 bg-white/95 px-5 py-4 backdrop-blur">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Luggage className="h-4 w-4" aria-hidden="true" />
            </span>
            <h1 className="text-lg font-semibold tracking-tight text-slate-900">PackWise</h1>
          </div>
          <button
            type="button"
            onClick={() => handleSwitchMode(isPersonal ? 'demo' : 'personal')}
            title="Switch workspace mode"
            className={
              isPersonal
                ? 'rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200 transition-colors hover:bg-emerald-100'
                : 'rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 ring-1 ring-indigo-200 transition-colors hover:bg-indigo-100'
            }
          >
            {isPersonal ? 'Personal' : 'Demo'}
          </button>
        </header>

        {activeChecklistTripId ? (
          <main className="flex flex-1 flex-col">
            <Suspense fallback={<ViewFallback />}>
              <TripChecklistView
                key={`${mode}-${dataVersion}-${activeChecklistTripId}`}
                tripId={activeChecklistTripId}
                mode={mode}
                onBack={() => setActiveChecklistTripId(null)}
              />
            </Suspense>
          </main>
        ) : activeTab === 'closet' ? (
          <main className="flex flex-1 flex-col">
            <ClosetView
              key={`${mode}-${dataVersion}`}
              mode={mode}
              onSwitchMode={handleSwitchMode}
              onOpenSettings={() => handleSelectTab('settings')}
            />
          </main>
        ) : activeTab === 'pack' ? (
          <main className="flex flex-1 flex-col">
            <Suspense fallback={<ViewFallback />}>
              <PackView
                key={`${mode}-${dataVersion}`}
                mode={mode}
                onOpenChecklist={(tripId) => setActiveChecklistTripId(tripId)}
              />
            </Suspense>
          </main>
        ) : activeTab === 'today' ? (
          <main className="flex flex-1 flex-col">
            <Suspense fallback={<ViewFallback />}>
              <TodayView
                key={`${mode}-${dataVersion}`}
                mode={mode}
                onOpenChecklist={(tripId) => setActiveChecklistTripId(tripId)}
                onGoToPack={() => handleSelectTab('pack')}
                onGoToCloset={() => handleSelectTab('closet')}
                onOpenSettings={() => handleSelectTab('settings')}
              />
            </Suspense>
          </main>
        ) : (
          <main className="flex flex-1 flex-col">
            <Suspense fallback={<ViewFallback />}>
              <SettingsView
                mode={mode}
                onSwitchMode={handleSwitchMode}
                onDataRestored={handleDataRestored}
              />
            </Suspense>
          </main>
        )}

        <PwaUpdateBanner />

        <nav
          aria-label="Primary navigation"
          className="sticky bottom-0 z-10 border-t border-slate-200/80 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
        >
          <ul className="grid grid-cols-4">
            {TABS.map(({ id, label, icon: Icon }) => {
              const isActive = id === activeTab
              return (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => handleSelectTab(id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex w-full flex-col items-center gap-1 py-3 text-xs font-medium transition-colors ${
                      isActive ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600'
                    }`}
                  >
                    <Icon
                      className="h-5 w-5"
                      strokeWidth={isActive ? 2.25 : 1.75}
                      aria-hidden="true"
                    />
                    <span>{label}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>
      </div>
    </div>
  )
}
