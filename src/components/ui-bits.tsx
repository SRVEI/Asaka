import { CalendarDays, FileText, ListChecks, Lock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DUE_CLASS, dueInfo, priorityMeta, statusMeta } from '@/lib/meta'
import type { Priority, Status, Task } from '@/lib/types'

export const fieldCls =
  'h-8 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'

/** Ikon halaman ala Notion: emoji pilihan pengguna, atau ikon dokumen default. */
export function TaskIcon({ icon, className }: { icon?: string; className?: string }) {
  if (icon) return <span className={cn('inline-flex w-4 shrink-0 justify-center leading-none', className)}>{icon}</span>
  return <FileText className={cn('h-4 w-4 shrink-0 text-muted-foreground/70', className)} />
}

export function StatusPill({ status }: { status: Status }) {
  const m = statusMeta(status)
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium', m.chip)}>
      <span className={cn('h-1.5 w-1.5 rounded-full', m.dot)} />
      {m.label}
    </span>
  )
}

export function PriorityPill({ priority }: { priority: Priority }) {
  const m = priorityMeta(priority)
  return <span className={cn('inline-flex whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium', m.chip)}>{m.label}</span>
}

export function DueLabel({ task }: { task: Task }) {
  const d = dueInfo(task.due, task.status === 'done')
  if (!d.label) return null
  return (
    <span className={cn('inline-flex items-center gap-1 whitespace-nowrap text-xs', DUE_CLASS[d.tone])}>
      <CalendarDays className='h-3 w-3' />
      {d.label}
    </span>
  )
}

export function BlockedBadge() {
  return (
    <span title='Menunggu tugas lain selesai' className='inline-flex items-center gap-1 whitespace-nowrap text-xs text-amber-600 dark:text-amber-400'>
      <Lock className='h-3 w-3' />
      Terblokir
    </span>
  )
}

export function TagList({ tags }: { tags: string[] }) {
  if (!tags.length) return null
  return (
    <span className='inline-flex flex-wrap gap-1'>
      {tags.map((t) => (
        <span key={t} className='rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground'>
          {t}
        </span>
      ))}
    </span>
  )
}

export function SubProgress({ task }: { task: Task }) {
  const total = task.subtasks.length
  if (!total) return null
  const done = task.subtasks.filter((s) => s.done).length
  return (
    <span className='inline-flex items-center gap-1 text-xs text-muted-foreground'>
      <ListChecks className='h-3 w-3' />
      {done}/{total}
    </span>
  )
}
