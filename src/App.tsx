import { useEffect, useMemo, useRef, useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Columns3, Command as CommandIcon, Layers, LayoutDashboard, Plus, Search, Table2, Workflow } from 'lucide-react'
import { Toaster, toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { actions, useStore } from '@/lib/store'
import { useTheme } from '@/hooks/useTheme'
import { Sidebar } from '@/components/Sidebar'
import { SummaryView } from '@/components/SummaryView'
import { TableView } from '@/components/TableView'
import { BoardView } from '@/components/BoardView'
import { FlowView } from '@/components/FlowView'
import { TaskSheet } from '@/components/TaskSheet'
import { CommandPalette } from '@/components/CommandPalette'
import { IconPicker } from '@/components/IconPicker'
import { fieldCls } from '@/components/ui-bits'
import { PRIORITIES } from '@/lib/meta'
import type { Priority, Status, ViewId } from '@/lib/types'

const VIEWS: { id: ViewId; label: string; icon: LucideIcon }[] = [
  { id: 'summary', label: 'Ringkasan', icon: LayoutDashboard },
  { id: 'table', label: 'Tabel', icon: Table2 },
  { id: 'board', label: 'Papan', icon: Columns3 },
  { id: 'flow', label: 'Flowchart', icon: Workflow },
]

const ghostCtl = 'h-7 rounded px-2 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground'

export default function App() {
  const { projects, tasks } = useStore()
  const { dark, toggle } = useTheme()
  const [scope, setScope] = useState('all')
  const [view, setView] = useState<ViewId>('summary')
  const [query, setQuery] = useState('')
  const [hideDone, setHideDone] = useState(false)
  const [prio, setPrio] = useState<Priority | 'all'>('all')
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const effScope = scope === 'all' || projects.some((p) => p.id === scope) ? scope : 'all'
  const project = projects.find((p) => p.id === effScope)
  const scoped = useMemo(() => (effScope === 'all' ? tasks : tasks.filter((t) => t.projectId === effScope)), [tasks, effScope])
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return scoped.filter((t) => {
      if (hideDone && t.status === 'done') return false
      if (prio !== 'all' && t.priority !== prio) return false
      if (!q) return true
      return t.title.toLowerCase().includes(q) || t.tags.some((x) => x.toLowerCase().includes(q))
    })
  }, [scoped, query, hideDone, prio])
  const openCount = scoped.filter((t) => t.status !== 'done').length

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
      } else if (e.key >= '1' && e.key <= '4') {
        setView(VIEWS[Number(e.key) - 1].id)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className='flex h-full'>
      <Sidebar projects={projects} tasks={tasks} scope={effScope} onScope={setScope} dark={dark} onToggleTheme={toggle} />

      <main className='flex min-w-0 flex-1 flex-col'>
        {/* Topbar tipis: breadcrumb kiri, pencarian kanan */}
        <header className='flex h-11 shrink-0 items-center gap-2 px-3'>
          <select className={cn(fieldCls, 'h-7 md:hidden')} value={effScope} onChange={(e) => setScope(e.target.value)} aria-label='Pilih proyek'>
            <option value='all'>Semua tugas</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.emoji} {p.name}
              </option>
            ))}
          </select>
          <div className='hidden min-w-0 items-center gap-1.5 text-sm md:flex'>
            <span className='text-muted-foreground'>Asaka</span>
            <span className='text-muted-foreground/50'>/</span>
            {project ? <span>{project.emoji}</span> : <Layers className='h-4 w-4 text-muted-foreground' />}
            <span className='truncate'>{project ? project.name || 'Tanpa judul' : 'Semua tugas'}</span>
          </div>

          <div className='ml-auto flex items-center gap-1'>
            <div className='relative'>
              <Search className='pointer-events-none absolute left-2 top-1.5 h-4 w-4 text-muted-foreground' />
              <Input
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder='Cari  ( / )'
                className='h-7 w-36 border-transparent bg-muted/70 pl-8 text-[13px] shadow-none focus-visible:bg-background md:w-52'
              />
            </div>
            <Button size='sm' variant='ghost' className='h-7 px-2' onClick={() => setPaletteOpen(true)} title='Command palette (Ctrl+K)' aria-label='Buka command palette'>
              <CommandIcon className='h-4 w-4' />
              <span className='ml-1 hidden text-xs text-muted-foreground lg:inline'>Ctrl K</span>
            </Button>
          </div>
        </header>

        {/* Header halaman ala Notion: ikon besar, judul, tab tampilan */}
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
                    view === v.id && 'border-foreground font-medium text-foreground',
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
                className='ml-1 flex h-7 items-center gap-1 rounded-md bg-[#2383e2] px-2.5 text-[13px] font-medium text-white transition-colors hover:bg-[#0077d4] disabled:opacity-50'
              >
                <Plus className='h-4 w-4' />
                Baru
              </button>
            </div>
          </div>
        </div>

        <div className='min-h-0 flex-1 overflow-auto px-2 md:px-12'>
          {projects.length === 0 ? (
            <p className='p-10 text-center text-sm text-muted-foreground'>Belum ada proyek. Buat satu lewat panel samping untuk mulai.</p>
          ) : (
            <>
              {view === 'summary' && <SummaryView tasks={scoped} onOpen={setOpenId} />}
              {view === 'table' && (
                <TableView tasks={visible} projects={projects} showProject={effScope === 'all'} onOpen={setOpenId} onAdd={(title) => create('todo', title)} />
              )}
              {view === 'board' && <BoardView tasks={visible} onOpen={setOpenId} onAdd={(status, title) => create(status, title)} />}
              {view === 'flow' && <FlowView projects={projects} scope={effScope} tasks={tasks} onOpen={setOpenId} />}
            </>
          )}
        </div>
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
      />
      <Toaster theme={dark ? 'dark' : 'light'} position='bottom-right' closeButton />
    </div>
  )
}
