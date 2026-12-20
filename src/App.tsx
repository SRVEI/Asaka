import { useEffect, useMemo, useRef, useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import { format } from 'date-fns'
import { CalendarDays, Columns3, Layers, LayoutDashboard, Plus, Search, Table2, Workflow, CircleHelp, Pin } from 'lucide-react'
import { Toaster, toast } from 'sonner'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { actions, isBlocked, useStore } from '@/lib/store'
import { useTheme } from '@/hooks/useTheme'
import { Sidebar } from '@/components/Sidebar'
import { SummaryView } from '@/components/SummaryView'
import { CalendarView } from '@/components/CalendarView'
import { TableView } from '@/components/TableView'
import { BoardView } from '@/components/BoardView'
import { FlowView } from '@/components/FlowView'
import { TaskSheet } from '@/components/TaskSheet'
import { CommandPalette } from '@/components/CommandPalette'
import { IconPicker } from '@/components/IconPicker'
import { SettingsDialog } from '@/components/SettingsDialog'
import { fieldCls } from '@/components/ui-bits'
import { PRIORITIES } from '@/lib/meta'
import type { Priority, Status, ViewId } from '@/lib/types'
import { pageActions, usePages } from '@/lib/pages'
import { PageEditor } from '@/components/PageEditor'
import { useSettings } from '@/lib/settings'

const VIEWS: { id: ViewId; label: string; icon: LucideIcon }[] = [
  { id: 'summary', label: 'Ringkasan', icon: LayoutDashboard },
  { id: 'calendar', label: 'Kalender', icon: CalendarDays },
  { id: 'table', label: 'Tabel', icon: Table2 },
  { id: 'board', label: 'Papan', icon: Columns3 },
  { id: 'flow', label: 'Flowchart', icon: Workflow },
]

type Quick = 'all' | 'overdue' | 'today' | 'pinned' | 'blocked' | 'archived'

const QUICKS: { id: Quick; label: string }[] = [
  { id: 'all', label: 'Semua' },
  { id: 'overdue', label: 'Terlambat' },
  { id: 'today', label: 'Hari ini' },
  { id: 'pinned', label: 'Disematkan' },
  { id: 'blocked', label: 'Terblokir' },
  { id: 'archived', label: 'Arsip' },
]

const ghostCtl = 'h-7 rounded px-2 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground'

export default function App() {
  const { projects, tasks } = useStore()
  const settings = useSettings()
  const pages = usePages()
  const [activePageId, setActivePageId] = useState<string | null>(null)
  const activePage = pages.find((page) => page.id === activePageId && page.deletedAt === null) ?? null
  const { dark, toggle } = useTheme()
  const [scope, setScope] = useState('all')
  const [view, setView] = useState<ViewId>(() => settings.defaultView)
  const [query, setQuery] = useState('')
  const [hideDone, setHideDone] = useState(false)
  const [prio, setPrio] = useState<Priority | 'all'>('all')
  const [quick, setQuick] = useState<Quick>('all')
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const effScope = scope === 'all' || projects.some((p) => p.id === scope) ? scope : 'all'
  const project = projects.find((p) => p.id === effScope)
  const scoped = useMemo(() => (effScope === 'all' ? tasks : tasks.filter((t) => t.projectId === effScope)), [tasks, effScope])
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    const today = format(new Date(), 'yyyy-MM-dd')
    return scoped.filter((t) => {
      const archived = t.archived === true
      if (quick === 'archived' ? !archived : archived) return false
      if (quick === 'overdue' && !(t.status !== 'done' && t.due && t.due < today)) return false
      if (quick === 'today' && t.due !== today) return false
      if (quick === 'pinned' && !t.pinned) return false
      if (quick === 'blocked' && !isBlocked(t, tasks)) return false
      if (hideDone && t.status === 'done') return false
      if (prio !== 'all' && t.priority !== prio) return false
      if (!q) return true
      const projectName = projects.find((p) => p.id === t.projectId)?.name ?? ''
      return t.title.toLowerCase().includes(q) ||
        t.notes.toLowerCase().includes(q) ||
        t.tags.some((x) => x.toLowerCase().includes(q)) ||
        projectName.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q)
    })
  }, [scoped, query, hideDone, prio, quick, projects, tasks])
  const openCount = scoped.filter((t) => t.status !== 'done' && !t.archived).length
  const stats = useMemo(() => {
    const today = format(new Date(), 'yyyy-MM-dd')
    const open = scoped.filter((t) => t.status !== 'done' && !t.archived)
    return {
      done: scoped.length - open.length,
      overdue: open.filter((t) => t.due && t.due < today).length,
      blocked: open.filter((t) => isBlocked(t, tasks)).length,
    }
  }, [scoped, tasks])

  const defaultProject = effScope === 'all' ? projects[0]?.id : effScope

  const create = (status: Status = 'todo', title = 'Tugas baru') => {
    if (!defaultProject) return null
    return actions.addTask({ projectId: defaultProject, title, status })
  }
  const createAndOpen = () => {
    const t = create()
    if (t) setOpenId(t.id)
  }

  const undo = () => {
    if (actions.undo()) toast('Perubahan diurungkan', { action: { label: 'Ulangi', onClick: () => actions.redo() } })
    else toast('Belum ada yang bisa diurungkan')
  }
  const redo = () => {
    if (actions.redo()) toast('Perubahan diulang')
    else toast('Belum ada yang bisa diulang')
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      const mod = e.metaKey || e.ctrlKey
      const key = e.key.toLowerCase()
      if (mod && !e.altKey && key === 'k') {
        e.preventDefault()
        setPaletteOpen((o) => !o)
        return
      }
      const typing = !!el.closest('input, textarea, select, [contenteditable=true]')
      // Di kolom teks biarkan undo bawaan browser yang bekerja
      if (mod && !e.altKey && !typing && (key === 'z' || key === 'y')) {
        e.preventDefault()
        if (key === 'y' || e.shiftKey) redo()
        else undo()
        return
      }
      if (typing || el.closest('[role=dialog]') || mod || e.altKey) return
      if (e.key === '/') {
        e.preventDefault()
        searchRef.current?.focus()
      } else if (e.key === 'n') {
        e.preventDefault()
        createAndOpen()
      } else if (e.key === '?') {
        setHelpOpen(true)
      } else if (e.key >= '1' && e.key <= '5') {
        setView(VIEWS[Number(e.key) - 1].id)
      } else if (e.key === 'Escape' && quick !== 'all') {
        setQuick('all')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className='flex h-full'>
      <Sidebar
        projects={projects}
        tasks={tasks}
        scope={effScope}
        onScope={setScope}
        openId={openId}
        onOpenTask={setOpenId}
        onNewTask={createAndOpen}
        onPalette={() => setPaletteOpen(true)}
        dark={dark}
        onToggleTheme={toggle}
        pages={pages}
        activePageId={activePageId}
        onOpenPage={setActivePageId}
        onNewPage={(parentId = null) => { const page = pageActions.create(parentId); setActivePageId(page.id) }}
        onOpenSettings={() => setSettingsOpen(true)}
        showCompleted={settings.showCompletedInSidebar}
      />

      <main className='flex min-w-0 flex-1 flex-col'>
        {activePage ? (
          <PageEditor key={activePage.id} page={activePage} onBack={() => setActivePageId(null)} onCreateChild={() => { const page = pageActions.create(activePage.id); setActivePageId(page.id) }} />
        ) : (
          <>
            {/* Bar tab ala Obsidian: tab halaman aktif di kiri, pencarian kanan */}
            <header className='flex h-10 shrink-0 items-end gap-2 border-b bg-sidebar px-2'>
              <select className={cn(fieldCls, 'mb-1.5 h-7 md:hidden')} value={effScope} onChange={(e) => setScope(e.target.value)} aria-label='Pilih proyek'>
                <option value='all'>Semua tugas</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.emoji} {p.name}
                  </option>
                ))}
              </select>
              <div className='-mb-px hidden h-8 min-w-0 max-w-xs items-center gap-2 rounded-t-md border border-b-0 bg-background px-3 text-[13px] md:flex'>
                {project ? <span>{project.emoji}</span> : <Layers className='h-4 w-4 text-muted-foreground' />}
                <span className='truncate'>{project ? project.name || 'Tanpa judul' : 'Semua tugas'}</span>
              </div>

              <div className='mb-1.5 ml-auto flex items-center gap-1'>
                <div className='relative'>
                  <Search className='pointer-events-none absolute left-2 top-1.5 h-4 w-4 text-muted-foreground' />
                  <Input
                    ref={searchRef}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder='Cari judul, catatan, label…  ( / )'
                    className='h-7 w-36 border-transparent bg-background/60 pl-8 text-[13px] shadow-none focus-visible:bg-background md:w-56'
                  />
                </div>
                <button type='button' title='Bantuan pintasan (?)' aria-label='Bantuan pintasan' onClick={() => setHelpOpen(true)} className={ghostCtl}>
                  <CircleHelp className='h-4 w-4' />
                </button>
              </div>
            </header>

            {/* Header halaman: ikon besar, judul, tab tampilan */}
            <div className='shrink-0 px-6 pt-4 md:px-16'>
              {project ? (
                <IconPicker value={project.emoji} allowRemove={false} onChange={(emoji) => emoji && actions.updateProject(project.id, { emoji })}>
                  <button type='button' aria-label='Ganti ikon proyek' title='Ganti ikon' className='-ml-1 rounded-md p-1 text-5xl leading-none transition-colors hover:bg-accent'>
                    {project.emoji}
                  </button>
                </IconPicker>
              ) : (
                <div className='flex h-14 w-14 items-center'>
                  <Layers className='h-11 w-11 text-muted-foreground/70' strokeWidth={1.5} />
                </div>
              )}
              {project ? (
                <input
                  value={project.name}
                  onChange={(e) => actions.updateProject(project.id, { name: e.target.value })}
                  placeholder='Tanpa judul'
                  aria-label='Nama proyek'
                  className='mt-2 w-full bg-transparent text-3xl font-bold tracking-tight outline-none placeholder:text-muted-foreground/40'
                />
              ) : (
                <h1 className='mt-2 text-3xl font-bold tracking-tight'>Semua tugas</h1>
              )}
              <p className='mt-1 text-sm text-muted-foreground'>
                {openCount} tugas terbuka · {scoped.length} total
              </p>

              <div className='mt-5 flex flex-wrap items-end gap-x-2 border-b'>
                <nav className='-mb-px flex items-center' aria-label='Tampilan'>
                  {VIEWS.map((v, i) => (
                    <button
                      key={v.id}
                      onClick={() => setView(v.id)}
                      title={`${v.label} (${i + 1})`}
                      className={cn(
                        'flex items-center gap-1.5 border-b-2 border-transparent px-2.5 pb-2 pt-1 text-sm text-muted-foreground transition-colors hover:text-foreground',
                        view === v.id && 'border-primary font-medium text-foreground',
                      )}
                    >
                      <v.icon className='h-4 w-4' />
                      <span className='hidden sm:inline'>{v.label}</span>
                    </button>
                  ))}
                </nav>

                <div className='ml-auto flex items-center gap-1 pb-1.5'>
                  <select
                    className={cn(ghostCtl, 'hidden cursor-pointer appearance-none bg-transparent outline-none sm:block', prio !== 'all' && 'bg-accent text-foreground')}
                    value={prio}
                    onChange={(e) => setPrio(e.target.value as Priority | 'all')}
                    aria-label='Filter prioritas'
                  >
                    <option value='all'>Prioritas: semua</option>
                    {PRIORITIES.map((p) => (
                      <option key={p.id} value={p.id}>
                        Prioritas: {p.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type='button'
                    aria-pressed={hideDone}
                    onClick={() => setHideDone((h) => !h)}
                    className={cn(ghostCtl, 'hidden sm:block', hideDone && 'bg-accent text-foreground')}
                  >
                    Sembunyikan selesai
                  </button>
                  <button
                    type='button'
                    onClick={createAndOpen}
                    disabled={!defaultProject}
                    title='Tugas baru (n)'
                    className='ml-1 flex h-7 items-center gap-1 rounded-md bg-primary px-2.5 text-[13px] font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50'
                  >
                    <Plus className='h-4 w-4' />
                    Baru
                  </button>
                </div>
              </div>

              {/* Chip filter cepat */}
              <div className='flex flex-wrap items-center gap-1 py-2'>
                {QUICKS.map((q) => (
                  <button
                    key={q.id}
                    type='button'
                    aria-pressed={quick === q.id}
                    onClick={() => setQuick(q.id)}
                    className={cn(
                      'flex h-6 items-center gap-1 rounded-full px-2 text-[11.5px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground',
                      quick === q.id && 'bg-primary/15 text-foreground ring-1 ring-primary/40',
                    )}
                  >
                    {q.id === 'pinned' && <Pin className='h-3 w-3' />}
                    {q.label}
                  </button>
                ))}
                <span className='ml-auto text-[11px] text-muted-foreground'>Esc untuk reset filter</span>
              </div>
            </div>

            <div className='min-h-0 flex-1 overflow-auto px-2 md:px-12'>
              {projects.length === 0 ? (
                <p className='p-10 text-center text-sm text-muted-foreground'>Belum ada proyek. Buat satu lewat panel samping untuk mulai.</p>
              ) : (
                <>
                  {view === 'summary' && <SummaryView tasks={visible} onOpen={setOpenId} />}
                  {view === 'calendar' && <CalendarView tasks={visible} onOpen={setOpenId} />}
                  {view === 'table' && (
                    <TableView tasks={visible} projects={projects} showProject={effScope === 'all'} onOpen={setOpenId} onAdd={(title) => create('todo', title)} />
                  )}
                  {view === 'board' && <BoardView tasks={visible} onOpen={setOpenId} onAdd={(status, title) => create(status, title)} />}
                  {view === 'flow' && <FlowView projects={projects} scope={effScope} tasks={tasks} onOpen={setOpenId} />}
                </>
              )}
            </div>

            {/* Status bar ala Obsidian */}
            <footer className='flex h-6 shrink-0 items-center gap-4 border-t bg-sidebar px-3 text-[11px] text-muted-foreground'>
              <span>{openCount} terbuka</span>
              <span>{stats.done} selesai</span>
              {stats.overdue > 0 && <span className='text-red-500 dark:text-red-400'>{stats.overdue} terlambat</span>}
              {stats.blocked > 0 && <span className='text-amber-600 dark:text-amber-400'>{stats.blocked} terblokir</span>}
              <span className='ml-auto hidden sm:inline'>{VIEWS.find((v) => v.id === view)?.label}</span>
              <span className='hidden sm:inline'>Ctrl K perintah · n tugas baru · ? bantuan</span>
            </footer>
          </>
        )}
      </main>

      <TaskSheet taskId={openId} onClose={() => setOpenId(null)} />

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        views={VIEWS}
        projects={projects}
        tasks={tasks}
        dark={dark}
        onNewTask={createAndOpen}
        onView={setView}
        onScope={setScope}
        onOpenTask={setOpenId}
        onToggleTheme={toggle}
        onUndo={undo}
        onRedo={redo}
        onOpenSettings={() => setSettingsOpen(true)}
      />
      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />

      <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
        <DialogContent className='max-w-md'>
          <DialogTitle>Pintasan papan ketik</DialogTitle>
          <DialogDescription>Semua pintasan aktif saat Anda tidak sedang mengetik di kolom teks.</DialogDescription>
          <ul className='space-y-1.5 pt-2 text-sm'>
            {[
              ['Ctrl K', 'Palet perintah'],
              ['/', 'Fokus ke pencarian'],
              ['n', 'Tugas baru'],
              ['1 – 5', 'Ganti tampilan'],
              ['?', 'Buka bantuan ini'],
              ['Esc', 'Reset filter cepat'],
              ['Ctrl Z', 'Urungkan'],
              ['Ctrl Shift Z', 'Ulangi'],
            ].map(([k, label]) => (
              <li key={k} className='flex items-center justify-between gap-3'>
                <span className='text-muted-foreground'>{label}</span>
                <kbd className='rounded border bg-muted px-1.5 py-0.5 text-[11px] font-medium'>{k}</kbd>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>

      <Toaster theme={dark ? 'dark' : 'light'} position='bottom-right' closeButton />
    </div>
  )
}
