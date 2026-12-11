import { useRef, useState } from 'react'
import { format } from 'date-fns'
import { Download, Layers, Moon, RotateCcw, Sun, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { actions } from '@/lib/store'
import type { Project, Task } from '@/lib/types'

const EMOJIS = ['📁', '🧩', '🎯', '📚', '💡', '🛠️', '🌱', '📣']

interface Props {
  projects: Project[]
  tasks: Task[]
  scope: string
  onScope: (id: string) => void
  dark: boolean
  onToggleTheme: () => void
}

export function Sidebar({ projects, tasks, scope, onScope, dark, onToggleTheme }: Props) {
  const [name, setName] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const openCount = (pid?: string) => tasks.filter((t) => t.status !== 'done' && (!pid || t.projectId === pid)).length

  const add = () => {
    const n = name.trim()
    if (!n) return
    const p = actions.addProject(n, EMOJIS[projects.length % EMOJIS.length])
    setName('')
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
      const data = JSON.parse(await file.text())
      if (Array.isArray(data.projects) && Array.isArray(data.tasks)) {
        actions.importState({ projects: data.projects, tasks: data.tasks })
        onScope('all')
      } else {
        window.alert('Format berkas tidak dikenali.')
      }
    } catch {
      window.alert('Berkas JSON tidak valid.')
    }
  }

  const item = (active: boolean) =>
    cn(
      'flex h-7 min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-left text-[13px] text-foreground/80 transition-colors hover:bg-accent',
      active && 'bg-accent font-medium text-foreground',
    )

  return (
    <aside className='hidden w-60 shrink-0 flex-col border-r bg-muted/30 md:flex'>
      <div className='flex h-11 items-center gap-2 px-4'>
        <div className='flex h-5 w-5 items-center justify-center rounded bg-primary text-[11px] font-bold text-primary-foreground'>A</div>
        <span className='text-sm font-semibold'>Asaka</span>
      </div>

      <nav className='flex-1 space-y-0.5 overflow-y-auto px-2'>
        <div className='group flex items-center'>
          <button className={item(scope === 'all')} onClick={() => onScope('all')}>
            <Layers className='h-4 w-4 text-muted-foreground' />
            <span className='flex-1 truncate'>Semua tugas</span>
            <span className='text-[11px] text-muted-foreground'>{openCount()}</span>
          </button>
        </div>

        <p className='px-2 pb-1 pt-5 text-[11px] font-medium text-muted-foreground'>Proyek</p>
        {projects.map((p) => (
          <div key={p.id} className='group flex items-center'>
            <button
              className={item(scope === p.id)}
              onClick={() => onScope(p.id)}
              onDoubleClick={() => {
                const n = window.prompt('Ubah nama proyek', p.name)
                if (n && n.trim()) actions.renameProject(p.id, n.trim())
              }}
              title='Klik dua kali untuk mengganti nama'
            >
              <span className='w-4 text-center'>{p.emoji}</span>
              <span className='flex-1 truncate'>{p.name || 'Tanpa judul'}</span>
              <span className='text-[11px] text-muted-foreground'>{openCount(p.id)}</span>
            </button>
            <button
              aria-label={`Hapus proyek ${p.name}`}
              className='ml-1 rounded p-1 opacity-0 transition-opacity hover:bg-accent group-hover:opacity-100'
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
        ))}

        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          placeholder='+ Proyek baru'
          className='mt-1 h-7 border-0 bg-transparent px-2 text-[13px] shadow-none placeholder:text-muted-foreground focus-visible:ring-1'
        />
      </nav>

      <div className='space-y-0.5 border-t p-2 text-[13px] text-muted-foreground [&>button]:h-7 [&>button]:py-0'>
        <button className='flex w-full items-center gap-2 rounded px-2 py-1.5 hover:bg-accent' onClick={onToggleTheme}>
          {dark ? <Sun className='h-4 w-4' /> : <Moon className='h-4 w-4' />}
          {dark ? 'Mode terang' : 'Mode gelap'}
        </button>
        <button className='flex w-full items-center gap-2 rounded px-2 py-1.5 hover:bg-accent' onClick={exportJson}>
          <Download className='h-4 w-4' />
          Ekspor data (JSON)
        </button>
        <button className='flex w-full items-center gap-2 rounded px-2 py-1.5 hover:bg-accent' onClick={() => fileRef.current?.click()}>
          <Upload className='h-4 w-4' />
          Impor data
        </button>
        <button
          className='flex w-full items-center gap-2 rounded px-2 py-1.5 hover:bg-accent'
          onClick={() => {
            if (window.confirm('Kembalikan ke data contoh? Semua data saat ini akan hilang.')) {
              actions.reset()
              onScope('all')
            }
          }}
        >
          <RotateCcw className='h-4 w-4' />
          Reset ke contoh
        </button>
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
    </aside>
  )
}
