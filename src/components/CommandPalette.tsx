import type { LucideIcon } from 'lucide-react'
import { Layers, Moon, Plus, Redo2, Settings, Sun, Undo2 } from 'lucide-react'
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator, CommandShortcut } from '@/components/ui/command'
import { DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { StatusPill, TaskIcon } from '@/components/ui-bits'
import type { Project, Task, ViewId } from '@/lib/types'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  views: { id: ViewId; label: string; icon: LucideIcon }[]
  projects: Project[]
  tasks: Task[]
  dark: boolean
  onNewTask: () => void
  onView: (id: ViewId) => void
  onScope: (id: string) => void
  onOpenTask: (id: string) => void
  onToggleTheme: () => void
  onUndo: () => void
  onRedo: () => void
  onOpenSettings: () => void
}

export function CommandPalette(props: Props) {
  const { open, onOpenChange, views, projects, tasks, dark } = props
  const projectOf = new Map(projects.map((p) => [p.id, p]))

  // Tutup palet dulu, baru jalankan aksinya
  const run = (fn: () => void) => () => {
    onOpenChange(false)
    fn()
  }

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <DialogTitle className='sr-only'>Command palette</DialogTitle>
      <DialogDescription className='sr-only'>Cari tugas, pindah tampilan, atau jalankan aksi</DialogDescription>
      <CommandInput placeholder='Cari tugas, proyek, atau aksi...' />
      <CommandList className='max-h-[60vh]'>
        <CommandEmpty>Nggak ketemu apa-apa.</CommandEmpty>

        <CommandGroup heading='Aksi'>
          <CommandItem value='aksi tugas baru new task' onSelect={run(props.onNewTask)}>
            <Plus />
            Tugas baru
            <CommandShortcut>N</CommandShortcut>
          </CommandItem>
          <CommandItem value='aksi urungkan undo' onSelect={run(props.onUndo)}>
            <Undo2 />
            Urungkan
            <CommandShortcut>Ctrl Z</CommandShortcut>
          </CommandItem>
          <CommandItem value='aksi ulangi redo' onSelect={run(props.onRedo)}>
            <Redo2 />
            Ulangi
            <CommandShortcut>Ctrl Shift Z</CommandShortcut>
          </CommandItem>
          <CommandItem value='aksi ganti tema mode gelap terang theme' onSelect={run(props.onToggleTheme)}>
            {dark ? <Sun /> : <Moon />}
            {dark ? 'Mode terang' : 'Mode gelap'}
          </CommandItem>
          <CommandItem value='aksi pengaturan settings preferensi' onSelect={run(props.onOpenSettings)}>
            <Settings />
            Pengaturan
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />
        <CommandGroup heading='Tampilan'>
          {views.map((v, i) => (
            <CommandItem key={v.id} value={`tampilan ${v.label}`} onSelect={run(() => props.onView(v.id))}>
              <v.icon />
              {v.label}
              <CommandShortcut>{i + 1}</CommandShortcut>
            </CommandItem>
          ))}
        </CommandGroup>

        <CommandSeparator />
        <CommandGroup heading='Proyek'>
          <CommandItem value='proyek semua tugas' onSelect={run(() => props.onScope('all'))}>
            <Layers />
            Semua tugas
          </CommandItem>
          {projects.map((p) => (
            <CommandItem key={p.id} value={`proyek ${p.name} ${p.id}`} onSelect={run(() => props.onScope(p.id))}>
              <span className='w-4 text-center'>{p.emoji}</span>
              {p.name}
            </CommandItem>
          ))}
        </CommandGroup>

        {tasks.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading='Tugas'>
              {tasks.map((t) => (
                <CommandItem key={t.id} value={`tugas ${t.title} ${t.notes} ${t.tags.join(' ')} ${projectOf.get(t.projectId)?.name ?? ''} ${t.status} ${t.priority} ${t.id}`} onSelect={run(() => props.onOpenTask(t.id))}>
                  <TaskIcon icon={t.icon} />
                  <span className='flex-1 truncate'>{t.title}</span>
                  <span className='text-xs text-muted-foreground'>{projectOf.get(t.projectId)?.emoji}</span>
                  <StatusPill status={t.status} />
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
      </CommandList>
    </CommandDialog>
  )
}
