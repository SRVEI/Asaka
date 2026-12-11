import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { actions, isBlocked, useStore } from '@/lib/store'
import { STATUSES } from '@/lib/meta'
import { BlockedBadge, DueLabel, PriorityPill, SubProgress, TagList, TaskIcon } from '@/components/ui-bits'
import type { Status, Task } from '@/lib/types'

export function BoardView({
  tasks,
  onOpen,
  onAdd,
}: {
  tasks: Task[]
  onOpen: (id: string) => void
  onAdd: (status: Status, title: string) => void
}) {
  const all = useStore().tasks
  const [over, setOver] = useState<Status | null>(null)
  const [adding, setAdding] = useState<Status | null>(null)
  const [draft, setDraft] = useState('')

  return (
    <div className='flex h-full gap-3 overflow-x-auto p-4'>
      {STATUSES.map((s) => {
        const col = tasks.filter((t) => t.status === s.id)
        return (
          <section
            key={s.id}
            onDragOver={(e) => {
              e.preventDefault()
              setOver(s.id)
            }}
            onDragLeave={() => setOver((o) => (o === s.id ? null : o))}
            onDrop={(e) => {
              e.preventDefault()
              const id = e.dataTransfer.getData('text/plain')
              setOver(null)
              if (id) actions.setStatus(id, s.id)
            }}
            className={cn('flex w-72 shrink-0 flex-col rounded-lg p-1.5 transition-colors', over === s.id && 'bg-accent/70')}
          >
            <header className='flex items-center gap-2 px-1 pb-2'>
              <h2 className={cn('inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 text-xs font-medium', s.chip)}>
                <span className={cn('h-1.5 w-1.5 rounded-full', s.dot)} />
                {s.label}
              </h2>
              <span className='text-xs text-muted-foreground'>{col.length}</span>
            </header>

            <div className='flex-1 space-y-2 overflow-y-auto'>
              {col.map((t) => (
                <article
                  key={t.id}
                  draggable
                  tabIndex={0}
                  onDragStart={(e) => e.dataTransfer.setData('text/plain', t.id)}
                  onClick={() => onOpen(t.id)}
                  onKeyDown={(e) => e.key === 'Enter' && onOpen(t.id)}
                  className='cursor-pointer space-y-2 rounded-md border bg-card p-2.5 shadow-[0_1px_2px_rgba(15,15,15,0.06)] transition-colors hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring'
                >
                  <p className='flex items-start gap-2 text-sm font-medium leading-snug'>
                    <TaskIcon icon={t.icon} className='mt-0.5' />
                    <span className={cn(t.status === 'done' && 'text-muted-foreground line-through')}>{t.title}</span>
                  </p>
                  <TagList tags={t.tags} />
                  <div className='flex flex-wrap items-center gap-2'>
                    <PriorityPill priority={t.priority} />
                    <DueLabel task={t} />
                    <SubProgress task={t} />
                    {isBlocked(t, all) && <BlockedBadge />}
                  </div>
                </article>
              ))}
            </div>

            {adding === s.id ? (
              <Input
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && draft.trim()) {
                    onAdd(s.id, draft.trim())
                    setDraft('')
                  }
                  if (e.key === 'Escape') setAdding(null)
                }}
                onBlur={() => setAdding(null)}
                placeholder='Judul, Enter untuk simpan'
                className='mt-2 h-8'
              />
            ) : (
              <button
                className='mt-2 flex items-center gap-1 rounded px-2 py-1.5 text-sm text-muted-foreground hover:bg-accent'
                onClick={() => {
                  setDraft('')
                  setAdding(s.id)
                }}
              >
                <Plus className='h-4 w-4' />
                Baru
              </button>
            )}
          </section>
        )
      })}
    </div>
  )
}
