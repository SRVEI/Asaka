import { useState } from 'react'
import { Archive, Pin, Plus, SmilePlus, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { actions, isBlocked, uid, useStore, wouldCycle } from '@/lib/store'
import { PRIORITIES, STATUSES } from '@/lib/meta'
import { fieldCls } from '@/components/ui-bits'
import { IconPicker } from '@/components/IconPicker'
import type { Priority, Repeat, Status } from '@/lib/types'

export function TaskSheet({ taskId, onClose }: { taskId: string | null; onClose: () => void }) {
  const { tasks, projects } = useStore()
  const [sub, setSub] = useState('')
  const task = tasks.find((t) => t.id === taskId) ?? null
  const project = projects.find((p) => p.id === task?.projectId)
  const others = task ? tasks.filter((t) => t.projectId === task.projectId && t.id !== task.id) : []
  const waiting = task ? task.deps.map((d) => tasks.find((t) => t.id === d)).filter((t) => t && t.status !== 'done') : []

  const addSub = () => {
    const title = sub.trim()
    if (!task || !title) return
    actions.updateTask(task.id, { subtasks: [...task.subtasks, { id: uid(), title, done: false }] })
    setSub('')
  }

  return (
    <Sheet open={!!task} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className='w-full overflow-y-auto sm:max-w-md'>
        {task && (
          <div className='space-y-5 pt-2'>
            <div>
              <SheetTitle className='sr-only'>Detail tugas</SheetTitle>
              <SheetDescription className='text-xs'>
                {project?.emoji} {project?.name}
              </SheetDescription>
              <IconPicker value={task.icon} onChange={(icon) => actions.updateTask(task.id, { icon })}>
                {task.icon ? (
                  <button type='button' aria-label='Ganti ikon' title='Ganti ikon' className='mt-4 rounded-md p-1 text-5xl leading-none transition-colors hover:bg-accent'>
                    {task.icon}
                  </button>
                ) : (
                  <button type='button' className='mt-4 flex items-center gap-1.5 rounded px-1.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-accent'>
                    <SmilePlus className='h-3.5 w-3.5' />
                    Tambah ikon
                  </button>
                )}
              </IconPicker>
              <Input
                value={task.title}
                onChange={(e) => actions.updateTask(task.id, { title: e.target.value })}
                placeholder='Judul tugas'
                className='mt-1 h-auto border-0 px-0 text-xl font-semibold shadow-none focus-visible:ring-0'
              />
            </div>

            <div className='grid grid-cols-[96px_1fr] items-center gap-x-3 gap-y-2 text-sm'>
              <span className='text-muted-foreground'>Status</span>
              <select className={fieldCls} value={task.status} onChange={(e) => actions.setStatus(task.id, e.target.value as Status)}>
                {STATUSES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>

              <span className='text-muted-foreground'>Prioritas</span>
              <select className={fieldCls} value={task.priority} onChange={(e) => actions.updateTask(task.id, { priority: e.target.value as Priority })}>
                {PRIORITIES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>

              <span className='text-muted-foreground'>Tenggat</span>
              <div className='flex gap-1'>
                <input
                  type='date'
                  className={`${fieldCls} flex-1`}
                  value={task.due ?? ''}
                  onChange={(e) => actions.updateTask(task.id, { due: e.target.value || null })}
                />
                {task.due && (
                  <Button size='icon' variant='ghost' className='h-8 w-8' aria-label='Hapus tenggat' onClick={() => actions.updateTask(task.id, { due: null })}>
                    <X className='h-4 w-4' />
                  </Button>
                )}
              </div>

              <span className='text-muted-foreground'>Label</span>
              <Input
                key={task.id}
                defaultValue={task.tags.join(', ')}
                placeholder='pisahkan dengan koma'
                className='h-8'
                onBlur={(e) =>
                  actions.updateTask(task.id, {
                    tags: e.target.value
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
              />

              <span className='text-muted-foreground'>Pengulangan</span>
              <select className={fieldCls} value={task.repeat ?? 'none'} onChange={(e) => actions.updateTask(task.id, { repeat: e.target.value as Repeat })}>
                <option value='none'>Tidak ada</option>
                <option value='daily'>Harian</option>
                <option value='weekly'>Mingguan</option>
                <option value='monthly'>Bulanan</option>
              </select>

              <span className='text-muted-foreground'>Perkiraan</span>
              <div className='flex items-center gap-2'>
                <input
                  type='number'
                  min={0}
                  className={`${fieldCls} flex-1`}
                  value={task.estimateMin ?? ''}
                  placeholder='menit'
                  onChange={(e) => actions.updateTask(task.id, { estimateMin: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) })}
                />
                <span className='text-xs text-muted-foreground'>menit</span>
              </div>

              <span className='text-muted-foreground'>Tercatat</span>
              <div className='flex items-center gap-2'>
                <input
                  type='number'
                  min={0}
                  className={`${fieldCls} flex-1`}
                  value={task.spentMin ?? 0}
                  onChange={(e) => actions.updateTask(task.id, { spentMin: Math.max(0, Number(e.target.value) || 0) })}
                />
                <span className='text-xs text-muted-foreground'>menit</span>
              </div>
            </div>

            {isBlocked(task, tasks) && (
              <p className='rounded-md bg-amber-100 px-3 py-2 text-xs text-amber-900 dark:bg-amber-900/30 dark:text-amber-200'>
                Terblokir, menunggu: {waiting.map((t) => t?.title).join(', ')}
              </p>
            )}

            <section>
              <h3 className='mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground'>Sub-tugas</h3>
              <ul className='space-y-1'>
                {task.subtasks.map((s) => (
                  <li key={s.id} className='group flex items-center gap-2'>
                    <Checkbox
                      checked={s.done}
                      onCheckedChange={(c) =>
                        actions.updateTask(task.id, { subtasks: task.subtasks.map((x) => (x.id === s.id ? { ...x, done: c === true } : x)) })
                      }
                    />
                    <span className={s.done ? 'flex-1 text-muted-foreground line-through' : 'flex-1'}>{s.title}</span>
                    <button
                      aria-label='Hapus sub-tugas'
                      className='opacity-0 transition-opacity group-hover:opacity-100'
                      onClick={() => actions.updateTask(task.id, { subtasks: task.subtasks.filter((x) => x.id !== s.id) })}
                    >
                      <X className='h-3.5 w-3.5 text-muted-foreground' />
                    </button>
                  </li>
                ))}
              </ul>
              <div className='mt-2 flex items-center gap-2'>
                <Plus className='h-4 w-4 text-muted-foreground' />
                <Input
                  value={sub}
                  onChange={(e) => setSub(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addSub()}
                  placeholder='Tambah sub-tugas, tekan Enter'
                  className='h-8 border-0 px-0 shadow-none focus-visible:ring-0'
                />
              </div>
            </section>

            <section>
              <h3 className='mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground'>Bergantung pada</h3>
              <p className='mb-2 text-xs text-muted-foreground'>Tugas ini baru bisa dimulai setelah tugas terpilih selesai. Tampil sebagai panah di flowchart.</p>
              {others.length === 0 && <p className='text-xs text-muted-foreground'>Belum ada tugas lain di proyek ini.</p>}
              <ul className='max-h-48 space-y-1 overflow-y-auto'>
                {others.map((o) => {
                  const checked = task.deps.includes(o.id)
                  const cyc = !checked && wouldCycle(tasks, task.id, o.id)
                  return (
                    <li key={o.id} className='flex items-center gap-2'>
                      <Checkbox
                        checked={checked}
                        disabled={cyc}
                        onCheckedChange={(c) => actions.setDeps(task.id, c === true ? [...task.deps, o.id] : task.deps.filter((d) => d !== o.id))}
                      />
                      <span className={cyc ? 'text-muted-foreground/60' : ''} title={cyc ? 'Akan membentuk siklus' : undefined}>
                        {o.title}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </section>

            <section>
              <h3 className='mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground'>Catatan</h3>
              <Textarea
                value={task.notes}
                onChange={(e) => actions.updateTask(task.id, { notes: e.target.value })}
                placeholder='Tulis detail, tautan, atau keputusan di sini'
                className='min-h-[120px]'
              />
            </section>

            <div className='flex flex-wrap gap-1.5'>
              <Button type='button' size='sm' variant={task.pinned ? 'default' : 'outline'} onClick={() => actions.togglePinned(task.id)}>
                <Pin className='mr-1.5 h-3.5 w-3.5' />
                {task.pinned ? 'Disematkan' : 'Sematkan'}
              </Button>
              <Button type='button' size='sm' variant={task.archived ? 'default' : 'outline'} onClick={() => actions.toggleArchived(task.id)}>
                <Archive className='mr-1.5 h-3.5 w-3.5' />
                {task.archived ? 'Diarsipkan' : 'Arsipkan'}
              </Button>
              <Button type='button' size='sm' variant='outline' onClick={() => actions.duplicateTask(task.id)}>
                Duplikat
              </Button>
            </div>

            <Button
              variant='ghost'
              className='text-destructive hover:text-destructive'
              onClick={() => {
                const title = task.title
                actions.removeTask(task.id)
                onClose()
                toast(`"${title}" dihapus`, { action: { label: 'Urungkan', onClick: () => actions.undo() } })
              }}
            >
              <Trash2 className='mr-2 h-4 w-4' />
              Hapus tugas
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
