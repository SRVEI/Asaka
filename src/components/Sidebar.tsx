import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { format } from 'date-fns'
import { ChevronRight, ChevronsDownUp, Command, Download, FolderPlus, Layers, Moon, Plus, RotateCcw, Settings, SquarePen, Sun, Trash2, Upload, Star, FilePlus2 } from 'lucide-react'
import { pageActions, type WorkspacePage } from '@/lib/pages'
import { toast } from 'sonner'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { actions } from '@/lib/store'
import { TaskIcon } from '@/components/ui-bits'
import { Logo } from '@/components/Logo'
import type { Project, Task } from '@/lib/types'
import { validateImportedState } from '@/lib/validation'

const EMOJIS = ['📁', '🧩', '🎯', '📚', '💡', '🛠️', '🌱', '📣']

interface Props {
  projects: Project[]
  tasks: Task[]
  scope: string
  onScope: (id: string) => void
  openId: string | null
  onOpenTask: (id: string) => void
  onNewTask: () => void
  onPalette: () => void
  dark: boolean
  onToggleTheme: () => void
  pages: WorkspacePage[]
  activePageId: string | null
  onOpenPage: (id: string) => void
  onNewPage: (parentId?: string | null) => void
  onOpenSettings: () => void
  showCompleted: boolean
}

function IconButton({ label, onClick, small, children }: { label: string; onClick: () => void; small?: boolean; children: ReactNode }) {
  return (
    <button
      type='button'
      title={label}
      aria-label={label}
      onClick={onClick}
      className={cn(
        'flex items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground',
        small ? 'h-6 w-6' : 'h-8 w-8',
      )}
    >
      {children}
    </button>
  )
}

/** Ribbon ikon (ala Obsidian) + penjelajah proyek berbentuk pohon. */
export function Sidebar({ projects, tasks, scope, onScope, openId, onOpenTask, onNewTask, onPalette, dark, onToggleTheme, pages, activePageId, onOpenPage, onNewPage, onOpenSettings, showCompleted }: Props) {
  const [name, setName] = useState('')
  const [adding, setAdding] = useState(false)
  const [showTrash, setShowTrash] = useState(false)
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(projects.slice(0, 1).map((p) => p.id)))
  const [expandedPages, setExpandedPages] = useState<Set<string>>(() => new Set())
  const activePages = pages.filter((p) => p.deletedAt === null)
  const trashedPages = pages.filter((p) => p.deletedAt !== null)
  const renderPage = (page: WorkspacePage, depth = 0): ReactNode => {
    const children = activePages.filter((p) => p.parentId === page.id)
    const expanded = expandedPages.has(page.id)
    return (
      <li key={page.id} className='list-none'>
        <div className='group flex items-center gap-0.5' style={{ paddingLeft: Math.min(depth, 5) * 10 }}>
          <button type='button' aria-label={expanded ? 'Ciutkan subhalaman' : 'Buka subhalaman'} onClick={() => setExpandedPages((old) => { const next = new Set(old); if (next.has(page.id)) next.delete(page.id); else next.add(page.id); return next })} className='flex h-6 w-4 shrink-0 items-center justify-center text-muted-foreground'>
            {children.length > 0 ? <ChevronRight className={cn('h-3 w-3 transition-transform', expanded && 'rotate-90')} /> : <span className='w-3' />}
          </button>
          <button type='button' onClick={() => onOpenPage(page.id)} className={cn(row(activePageId === page.id), 'h-7 text-[12.5px]')}>
            <span className='w-4 shrink-0 text-center'>{page.icon || '📄'}</span><span className='truncate'>{page.title || 'Tanpa judul'}</span>
          </button>
          <button type='button' title='Buat subhalaman' aria-label={`Buat subhalaman di ${page.title}`} onClick={() => { onNewPage(page.id); setExpandedPages((old) => new Set(old).add(page.id)) }} className='hidden rounded p-1 text-muted-foreground hover:bg-accent group-hover:block'><FilePlus2 className='h-3 w-3' /></button>
          {page.favorite && <Star className='mr-1 h-3 w-3 shrink-0 fill-amber-400 text-amber-400' />}
        </div>
        {expanded && children.length > 0 && <ul>{children.map((child) => renderPage(child, depth + 1))}</ul>}
      </li>
    )
  }
  const fileRef = useRef<HTMLInputElement>(null)
  const openCount = (pid?: string) => tasks.filter((t) => t.status !== 'done' && (!pid || t.projectId === pid)).length

  const toggleExpand = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const add = () => {
    const n = name.trim()
    setName('')
    setAdding(false)
    if (!n) return
    const p = actions.addProject(n, EMOJIS[projects.length % EMOJIS.length])
    setExpanded((prev) => new Set(prev).add(p.id))
    onScope(p.id)
  }

  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ projects, tasks }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `asaka-${format(new Date(), 'yyyyMMdd')}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const importJson = async (file: File) => {
    try {
      const data: unknown = JSON.parse(await file.text())
      const result = validateImportedState(data)
      if ('error' in result) {
        toast.error('Impor dibatalkan', { description: result.error })
        return
      }
      actions.importState(result.state)
      onScope('all')
      toast.success('Data berhasil diimpor', { description: `${result.state.projects.length} proyek · ${result.state.tasks.length} tugas` })
    } catch {
      toast.error('Berkas JSON tidak valid atau tidak dapat dibaca.')
    }
  }

  const row = (active: boolean) =>
    cn(
      'flex h-7 w-full min-w-0 flex-1 items-center gap-1.5 rounded-md px-1.5 text-left text-[13px] text-foreground/75 transition-colors hover:bg-accent hover:text-foreground',
      active && 'bg-accent font-medium text-foreground',
    )

  return (
    <aside className='hidden shrink-0 md:flex'>
      {/* Ribbon */}
      <div className='flex w-11 flex-col items-center gap-1 border-r bg-ribbon py-2'>
        <div title='Asaka' className='mb-2 flex h-7 w-7 items-center justify-center'>
          <Logo className='h-7 w-7' />
        </div>
        <IconButton label='Command palette (Ctrl+K)' onClick={onPalette}>
          <Command className='h-4 w-4' />
        </IconButton>
        <IconButton label='Tugas baru (n)' onClick={onNewTask}>
          <SquarePen className='h-4 w-4' />
        </IconButton>

        <div className='mt-auto flex flex-col items-center gap-1'>
          <IconButton label='Pengaturan' onClick={onOpenSettings}>
            <Settings className='h-4 w-4' />
          </IconButton>
          <IconButton label={dark ? 'Mode terang' : 'Mode gelap'} onClick={onToggleTheme}>
            {dark ? <Sun className='h-4 w-4' /> : <Moon className='h-4 w-4' />}
          </IconButton>
          <IconButton label='Ekspor data (JSON)' onClick={exportJson}>
            <Download className='h-4 w-4' />
          </IconButton>
          <IconButton label='Impor data' onClick={() => fileRef.current?.click()}>
            <Upload className='h-4 w-4' />
          </IconButton>
          <IconButton
            label='Reset ke contoh'
            onClick={() => {
              if (window.confirm('Kembalikan ke data contoh? Semua data saat ini akan hilang.')) {
                actions.reset()
                onScope('all')
              }
            }}
          >
            <RotateCcw className='h-4 w-4' />
          </IconButton>
        </div>
        <input
          ref={fileRef}
          type='file'
          accept='application/json'
          className='hidden'
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void importJson(f)
            e.target.value = ''
          }}
        />
      </div>

      {/* Penjelajah */}
      <div className='flex w-60 flex-col border-r bg-sidebar'>
        <div className='flex h-10 shrink-0 items-center gap-0.5 px-3'>
          <span className='flex-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground'>Penjelajah</span>
          <IconButton small label='Proyek baru' onClick={() => setAdding(true)}>
            <FolderPlus className='h-3.5 w-3.5' />
          </IconButton>
          <IconButton small label='Ciutkan semua' onClick={() => setExpanded(new Set())}>
            <ChevronsDownUp className='h-3.5 w-3.5' />
          </IconButton>
        </div>

        <nav className='flex-1 overflow-y-auto px-2 pb-3'>
          <section className='mb-3 border-b pb-3'>
            <div className='flex h-7 items-center px-1'>
              <span className='flex-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground'>Halaman</span>
              <IconButton small label='Halaman baru' onClick={() => onNewPage(null)}><Plus className='h-3.5 w-3.5' /></IconButton>
              <IconButton small label='Tempat sampah' onClick={() => setShowTrash((value) => !value)}><Trash2 className='h-3.5 w-3.5' /></IconButton>
            </div>
            {showTrash ? (
              <div className='mt-1 space-y-1'>
                <div className='flex items-center justify-between px-2 py-1 text-[11px] text-muted-foreground'><span>{trashedPages.length} halaman dihapus</span>{trashedPages.length > 0 && <button type='button' onClick={() => { if (window.confirm('Kosongkan tempat sampah secara permanen?')) pageActions.emptyTrash() }}>Kosongkan</button>}</div>
                {trashedPages.filter((page) => !trashedPages.some((parent) => parent.id === page.parentId)).map((page) => <div key={page.id} className='flex items-center gap-1 px-2 py-1 text-xs'><span className='min-w-0 flex-1 truncate'>{page.icon} {page.title}</span><button type='button' title='Pulihkan' onClick={() => pageActions.restore(page.id)}><RotateCcw className='h-3 w-3' /></button><button type='button' title='Hapus permanen' onClick={() => { if (window.confirm(`Hapus permanen ${page.title} beserta subhalamannya?`)) pageActions.removeForever(page.id) }}><Trash2 className='h-3 w-3 text-destructive' /></button></div>)}
                {trashedPages.length === 0 && <p className='px-2 py-2 text-xs text-muted-foreground'>Tempat sampah kosong.</p>}
              </div>
            ) : (
              <>
                {activePages.some((page) => page.favorite) && <div className='mb-2 mt-1'><div className='px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground'>Favorit</div>{activePages.filter((page) => page.favorite).map((page) => <button key={page.id} type='button' onClick={() => onOpenPage(page.id)} className={cn(row(activePageId === page.id), 'h-7 text-xs')}><Star className='h-3 w-3 fill-amber-400 text-amber-400' /><span className='truncate'>{page.icon} {page.title}</span></button>)}</div>}
                <div className='px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground'>Semua halaman</div>
                <ul className='space-y-0.5'>{activePages.filter((page) => page.parentId === null || !activePages.some((parent) => parent.id === page.parentId)).map((page) => renderPage(page))}</ul>
                {activePages.length === 0 && <p className='px-2 py-2 text-xs text-muted-foreground'>Belum ada halaman. Tekan + untuk membuat.</p>}
              </>
            )}
          </section>
          <button className={row(scope === 'all')} onClick={() => onScope('all')}>
            <Layers className='ml-5 h-4 w-4 shrink-0 text-muted-foreground' />
            <span className='flex-1 truncate'>Semua tugas</span>
            <span className='text-[11px] text-muted-foreground'>{openCount()}</span>
          </button>

          <div className='mt-1 space-y-px'>
            {projects.map((p) => {
              const open = expanded.has(p.id)
              const list = tasks.filter((t) => t.projectId === p.id && (showCompleted || t.status !== 'done')).sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done'))
              return (
                <div key={p.id}>
                  <div className='group flex items-center'>
                    <button
                      type='button'
                      aria-label={open ? `Ciutkan ${p.name}` : `Buka ${p.name}`}
                      aria-expanded={open}
                      onClick={() => toggleExpand(p.id)}
                      className='flex h-7 w-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground'
                    >
                      <ChevronRight className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-90')} />
                    </button>
                    <button
                      className={row(scope === p.id)}
                      onClick={() => {
                        onScope(p.id)
                        setExpanded((prev) => new Set(prev).add(p.id))
                      }}
                    >
                      <span className='w-4 shrink-0 text-center'>{p.emoji}</span>
                      <span className='flex-1 truncate'>{p.name || 'Tanpa judul'}</span>
                      <span className='text-[11px] text-muted-foreground group-hover:hidden'>{openCount(p.id)}</span>
                    </button>
                    <button
                      aria-label={`Hapus proyek ${p.name}`}
                      title='Hapus proyek'
                      className='ml-0.5 hidden rounded p-1 hover:bg-accent group-hover:block'
                      onClick={() => {
                        if (window.confirm(`Hapus proyek ${p.name} beserta semua tugasnya?`)) {
                          actions.removeProject(p.id)
                          if (scope === p.id) onScope('all')
                          toast(`Proyek ${p.name} dihapus`, { action: { label: 'Urungkan', onClick: () => actions.undo() } })
                        }
                      }}
                    >
                      <Trash2 className='h-3.5 w-3.5 text-muted-foreground' />
                    </button>
                  </div>

                  {open && (
                    <ul className='ml-[9px] border-l border-border pl-[10px]'>
                      {list.map((t) => (
                        <li key={t.id}>
                          <button
                            onClick={() => onOpenTask(t.id)}
                            className={cn(row(openId === t.id), 'h-6 text-[12.5px]', t.status === 'done' && 'text-muted-foreground line-through')}
                          >
                            <TaskIcon icon={t.icon} className='text-[12px]' />
                            <span className='truncate'>{t.title || 'Tanpa judul'}</span>
                          </button>
                        </li>
                      ))}
                      {list.length === 0 && <li className='px-1.5 py-1 text-[12px] text-muted-foreground'>Belum ada tugas</li>}
                    </ul>
                  )}
                </div>
              )
            })}
          </div>

          {adding ? (
            <Input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') add()
                if (e.key === 'Escape') {
                  setName('')
                  setAdding(false)
                }
              }}
              onBlur={add}
              placeholder='Nama proyek, Enter'
              className='mt-1 h-7 text-[13px]'
            />
          ) : (
            <button
              type='button'
              onClick={() => setAdding(true)}
              className='mt-1 flex h-7 w-full items-center gap-1.5 rounded-md px-1.5 text-[13px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground'
            >
              <Plus className='ml-5 h-4 w-4' />
              Proyek baru
            </button>
          )}
        </nav>
      </div>
    </aside>
  )
}
