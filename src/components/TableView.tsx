import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { actions, isBlocked, useStore } from '@/lib/store'
import { PRIORITIES, STATUSES, priorityMeta } from '@/lib/meta'
import { BlockedBadge, DueLabel, PriorityPill, StatusPill, SubProgress, TagList, TaskIcon } from '@/components/ui-bits'
import type { Priority, Project, Status, Task } from '@/lib/types'

type SortKey = 'title' | 'status' | 'priority' | 'due'

const COLS = 'grid-cols-[32px_minmax(220px,1fr)_130px_110px_120px_70px]'

function PillSelect<T extends string>({
  value,
  options,
  onChange,
  label,
  children,
}: {
  value: T
  options: { id: T; label: string }[]
  onChange: (v: T) => void
  label: string
  children: ReactNode
}) {
  return (
    <span className='relative inline-flex'>
      {children}
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className='absolute inset-0 h-full w-full cursor-pointer opacity-0'
      >
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </span>
  )
}

export function TableView({
  tasks,
  projects,
  showProject,
  onOpen,
  onAdd,
}: {
  tasks: Task[]
  projects: Project[]
  showProject: boolean
  onOpen: (id: string) => void
  onAdd: (title: string) => void
}) {
  const all = useStore().tasks
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 } | null>(null)
  const [draft, setDraft] = useState('')

  const rows = useMemo(() => {
    if (!sort) return tasks
    const val = (t: Task): string => {
      if (sort.key === 'title') return t.title.toLowerCase()
      if (sort.key === 'status') return String(STATUSES.findIndex((s) => s.id === t.status)).padStart(3, '0')
      if (sort.key === 'priority') return String(priorityMeta(t.priority).rank).padStart(3, '0')
      return t.due ?? '9999-99-99'
    }
    return [...tasks].sort((a, b) => {
      const x = val(a)
      const y = val(b)
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir
    })
  }, [tasks, sort])

  const head = (key: SortKey, label: string) => (
    <button
      className='flex items-center gap-1 text-left text-xs font-medium text-muted-foreground hover:text-foreground'
      onClick={() => setSort((s) => (s?.key === key ? (s.dir === 1 ? { key, dir: -1 } : null) : { key, dir: 1 }))}
    >
      {label}
      {sort?.key === key && (sort.dir === 1 ? <ArrowUp className='h-3 w-3' /> : <ArrowDown className='h-3 w-3' />)}
    </button>
  )

  const submit = () => {
    const t = draft.trim()
    if (!t) return
    onAdd(t)
    setDraft('')
  }

  return (
    <div className='overflow-x-auto p-4'>
      <div className='min-w-[720px]'>
        <div className={cn('grid items-center gap-3 border-b px-2 pb-2', COLS)}>
          <span />
          {head('title', 'Tugas')}
          {head('status', 'Status')}
          {head('priority', 'Prioritas')}
          {head('due', 'Tenggat')}
          <span className='text-xs font-medium text-muted-foreground'>Sub</span>
        </div>

        {rows.map((t) => {
          const project = projects.find((p) => p.id === t.projectId)
          return (
            <div key={t.id} className={cn('grid items-center gap-3 border-b border-border/70 px-2 py-2 transition-colors hover:bg-accent/40', COLS)}>
              <Checkbox
                checked={t.status === 'done'}
                onCheckedChange={(c) => actions.setStatus(t.id, c === true ? 'done' : 'todo')}
                aria-label='Tandai selesai'
              />
              <button className='min-w-0 text-left' onClick={() => onOpen(t.id)}>
                <div className='flex items-center gap-2'>
                  <TaskIcon icon={t.icon} />
                  <span className={cn('truncate font-medium', t.status === 'done' && 'text-muted-foreground line-through')}>{t.title}</span>
                  {isBlocked(t, all) && <BlockedBadge />}
                </div>
                {(showProject || t.tags.length > 0) && (
                  <div className='mt-0.5 flex flex-wrap items-center gap-2 pl-6'>
                    {showProject && project && (
                      <span className='text-[11px] text-muted-foreground'>
                        {project.emoji} {project.name}
                      </span>
                    )}
                    <TagList tags={t.tags} />
                  </div>
                )}
              </button>
              <PillSelect<Status> value={t.status} options={STATUSES} onChange={(v) => actions.setStatus(t.id, v)} label='Ubah status'>
                <StatusPill status={t.status} />
              </PillSelect>
              <PillSelect<Priority> value={t.priority} options={PRIORITIES} onChange={(v) => actions.updateTask(t.id, { priority: v })} label='Ubah prioritas'>
                <PriorityPill priority={t.priority} />
              </PillSelect>
              <DueLabel task={t} />
              <SubProgress task={t} />
            </div>
          )
        })}

        {rows.length === 0 && <p className='px-2 py-8 text-center text-sm text-muted-foreground'>Tidak ada tugas yang cocok.</p>}

        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          placeholder='+ Tugas baru, tekan Enter'
          className='mt-2 h-9 border-0 bg-transparent px-2 shadow-none focus-visible:ring-1'
        />
      </div>
    </div>
  )
}
