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
        <header className='flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-2.5'>
          <div className='flex min-w-0 items-center gap-1.5'>
            {project ? (
              <IconPicker value={project.emoji} allowRemove={false} onChange={(emoji) => emoji && actions.updateProject(project.id, { emoji })}>
                <button type='button' aria-label='Ganti ikon proyek' title='Ganti ikon proyek' className='rounded px-1 text-lg leading-none transition-colors hover:bg-accent'>
                  {project.emoji}
                </button>
              </IconPicker>
            ) : (
              <Layers className='h-5 w-5 text-muted-foreground' />
            )}
            <h1 className='truncate text-lg font-semibold'>{project ? project.name : 'Semua tugas'}</h1>
          </div>
          <select className={cn(fieldCls, 'md:hidden')} value={effScope} onChange={(e) => setScope(e.target.value)} aria-label='Pilih proyek'>
            <option value='all'>Semua tugas</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.emoji} {p.name}
              </option>
            ))}
          </select>

          <nav className='flex items-center gap-0.5' aria-label='Tampilan'>
            {VIEWS.map((v, i) => (
              <button
                key={v.id}
                onClick={() => setView(v.id)}
                title={`${v.label} (${i + 1})`}
                className={cn(
                  'flex items-center gap-1.5 rounded px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent',
                  view === v.id && 'bg-accent font-medium text-foreground',
                )}
              >
                <v.icon className='h-4 w-4' />
                <span className='hidden sm:inline'>{v.label}</span>
              </button>
            ))}
          </nav>

          <div className='ml-auto flex items-center gap-2'>
            <div className='relative'>
              <Search className='pointer-events-none absolute left-2 top-2 h-4 w-4 text-muted-foreground' />
              <Input ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder='Cari  ( / )' className='h-8 w-40 pl-8 md:w-56' />
            </div>
            <select
              className={cn(fieldCls, 'hidden text-xs sm:block')}
              value={prio}
              onChange={(e) => setPrio(e.target.value as Priority | 'all')}
              aria-label='Filter prioritas'
            >
              <option value='all'>Semua prioritas</option>
              {PRIORITIES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <label className='hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex'>
              <input type='checkbox' checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} />
              Sembunyikan selesai
            </label>
            <Button size='sm' variant='outline' onClick={() => setPaletteOpen(true)} title='Command palette (Ctrl+K)' aria-label='Buka command palette'>
              <CommandIcon className='h-4 w-4' />
              <span className='ml-1 hidden text-xs text-muted-foreground lg:inline'>Ctrl K</span>
            </Button>
            <Button size='sm' onClick={createAndOpen} disabled={!defaultProject} title='Tugas baru (n)'>
              <Plus className='mr-1 h-4 w-4' />
              Baru
            </Button>
          </div>
        </header>

        <div className='min-h-0 flex-1 overflow-auto'>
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
