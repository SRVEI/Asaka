import { useMemo, useState } from 'react'
import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, parseISO, startOfMonth, startOfWeek, subMonths } from 'date-fns'
import { id as idLocale } from 'date-fns/locale'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useSettings } from '@/lib/settings'
import { STATUSES, priorityMeta } from '@/lib/meta'
import { useStore } from '@/lib/store'
import { TaskIcon } from '@/components/ui-bits'
import type { Task } from '@/lib/types'

const statusColor = (s: Task['status']) => STATUSES.find((x) => x.id === s)?.color ?? '#888'

export function CalendarView({ tasks, onOpen }: { tasks: Task[]; onOpen: (id: string) => void }) {
  const settings = useSettings()
  const [cursor, setCursor] = useState(() => new Date())
  const [selected, setSelected] = useState<string | null>(() => format(new Date(), 'yyyy-MM-dd'))
  const all = useStore().tasks

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursor), { weekStartsOn: settings.weekStartsOn })
    const end = endOfWeek(endOfMonth(cursor), { weekStartsOn: settings.weekStartsOn })
    return eachDayOfInterval({ start, end })
  }, [cursor, settings.weekStartsOn])

  const byDay = useMemo(() => {
    const map = new Map<string, Task[]>()
    for (const t of tasks) {
      if (!t.due) continue
      const list = map.get(t.due) ?? []
      list.push(t)
      map.set(t.due, list)
    }
    return map
  }, [tasks])

  const selectedTasks = selected ? (byDay.get(selected) ?? []) : []
  const weekLabels = useMemo(() => {
    const base = startOfWeek(new Date(), { weekStartsOn: settings.weekStartsOn })
    return Array.from({ length: 7 }, (_, i) => format(new Date(base.getTime() + i * 86400000), 'EEEEEE', { locale: idLocale }))
  }, [settings.weekStartsOn])

  const todayKey = format(new Date(), 'yyyy-MM-dd')

  return (
    <div className='grid gap-4 p-4 lg:grid-cols-[1fr_320px]'>
      <section className='rounded-lg border bg-card p-4'>
        <header className='mb-3 flex items-center gap-2'>
          <h2 className='text-base font-semibold'>{format(cursor, 'MMMM yyyy', { locale: idLocale })}</h2>
          <div className='ml-auto flex items-center gap-1'>
            <button type='button' aria-label='Bulan sebelumnya' onClick={() => setCursor((c) => subMonths(c, 1))} className='rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground'><ChevronLeft className='h-4 w-4' /></button>
            <button type='button' onClick={() => { setCursor(new Date()); setSelected(todayKey) }} className='rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground'>Hari ini</button>
            <button type='button' aria-label='Bulan berikutnya' onClick={() => setCursor((c) => addMonths(c, 1))} className='rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground'><ChevronRight className='h-4 w-4' /></button>
          </div>
        </header>

        <div className='grid grid-cols-7 gap-1 text-center text-[11px] font-medium uppercase tracking-wide text-muted-foreground'>
          {weekLabels.map((w, i) => <div key={i} className='py-1'>{w}</div>)}
        </div>
        <div className='grid grid-cols-7 gap-1'>
          {days.map((day) => {
            const key = format(day, 'yyyy-MM-dd')
            const list = byDay.get(key) ?? []
            const inMonth = isSameMonth(day, cursor)
            const isToday = isSameDay(day, new Date())
            return (
              <button
                key={key}
                type='button'
                onClick={() => setSelected(key)}
                className={cn(
                  'flex min-h-[76px] flex-col items-stretch rounded-md border border-transparent p-1 text-left transition-colors hover:bg-accent/60',
                  !inMonth && 'opacity-40',
                  selected === key && 'border-primary/60 bg-accent/70',
                  isToday && 'border-primary',
                )}
              >
                <span className={cn('mb-0.5 self-start rounded px-1 text-[11px] tabular-nums text-muted-foreground', isToday && 'bg-primary text-primary-foreground')}>{format(day, 'd')}</span>
                <span className='space-y-0.5'>
                  {list.slice(0, 3).map((t) => (
                    <span key={t.id} className='flex items-center gap-1 truncate rounded bg-muted/80 px-1 py-0.5 text-[10.5px] leading-tight'>
                      <span className='h-1.5 w-1.5 shrink-0 rounded-full' style={{ background: statusColor(t.status) }} />
                      <span className={cn('truncate', t.status === 'done' && 'line-through text-muted-foreground')}>{t.title}</span>
                    </span>
                  ))}
                  {list.length > 3 && <span className='block px-1 text-[10px] text-muted-foreground'>+{list.length - 3} lagi</span>}
                </span>
              </button>
            )
          })}
        </div>
      </section>

      <section className='rounded-lg border bg-card p-4'>
        <h2 className='text-sm font-semibold'>{selected ? format(parseISO(selected), 'EEEE, d MMMM', { locale: idLocale }) : 'Pilih tanggal'}</h2>
        <p className='mb-3 text-xs text-muted-foreground'>{selectedTasks.length} tugas jatuh tempo</p>
        <ul className='space-y-1'>
          {selectedTasks.map((t) => {
            const project = t.projectId
            const full = all.find((x) => x.id === t.id) ?? t
            return (
              <li key={t.id}>
                <button type='button' onClick={() => onOpen(t.id)} className='flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent'>
                  <TaskIcon icon={t.icon} />
                  <span className={cn('min-w-0 flex-1 truncate', t.status === 'done' && 'line-through text-muted-foreground')}>{t.title}</span>
                  <span className='h-2 w-2 rounded-full' style={{ background: statusColor(full.status) }} />
                  <span className='text-[11px] text-muted-foreground'>{priorityMeta(full.priority).label}</span>
                  {project && null}
                </button>
              </li>
            )
          })}
        </ul>
        {selectedTasks.length === 0 && <p className='py-6 text-center text-sm text-muted-foreground'>Tidak ada tugas pada tanggal ini.</p>}
      </section>
    </div>
  )
}
