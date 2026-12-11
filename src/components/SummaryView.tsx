import { useMemo } from 'react'
import { format, subDays } from 'date-fns'
import { id as idLocale } from 'date-fns/locale'
import { isBlocked, useStore } from '@/lib/store'
import { STATUSES, priorityMeta } from '@/lib/meta'
import { layoutFlow } from '@/lib/flow'
import { DueLabel, PriorityPill, TaskIcon } from '@/components/ui-bits'
import type { Task } from '@/lib/types'

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className='rounded-lg border bg-card p-4'>
      <p className='text-xs text-muted-foreground'>{label}</p>
      <p className='mt-1 text-2xl font-semibold tabular-nums'>{value}</p>
      {hint && <p className='mt-0.5 text-xs text-muted-foreground'>{hint}</p>}
    </div>
  )
}

function Row({ t, onOpen }: { t: Task; onOpen: (id: string) => void }) {
  return (
    <li>
      <button className='flex w-full items-center gap-3 rounded px-2 py-1.5 text-left hover:bg-accent' onClick={() => onOpen(t.id)}>
        <TaskIcon icon={t.icon} />
        <span className='min-w-0 flex-1 truncate'>{t.title}</span>
        <PriorityPill priority={t.priority} />
        <DueLabel task={t} />
      </button>
    </li>
  )
}

export function SummaryView({ tasks, onOpen }: { tasks: Task[]; onOpen: (id: string) => void }) {
  const all = useStore().tasks

  const data = useMemo(() => {
    const today = format(new Date(), 'yyyy-MM-dd')
    const open = tasks.filter((t) => t.status !== 'done')
    const done = tasks.length - open.length
    const overdue = open.filter((t) => t.due && t.due < today)
    const blocked = open.filter((t) => isBlocked(t, all))
    const focus = open
      .filter((t) => !isBlocked(t, all))
      .sort((a, b) => priorityMeta(a.priority).rank - priorityMeta(b.priority).rank || (a.due ?? '9999').localeCompare(b.due ?? '9999'))
      .slice(0, 6)
    const week = Array.from({ length: 7 }, (_, i) => {
      const day = subDays(new Date(), 6 - i)
      const key = format(day, 'yyyy-MM-dd')
      const n = tasks.filter((t) => t.completedAt && format(new Date(t.completedAt), 'yyyy-MM-dd') === key).length
      return { label: format(day, 'EEE', { locale: idLocale }), n }
    })
    const layout = layoutFlow(tasks)
    const critical = layout.nodes.filter((n) => layout.critical.has(n.task.id)).sort((a, b) => a.level - b.level).map((n) => n.task)
    return { done, overdue, blocked, focus, week, critical }
  }, [tasks, all])

  const pct = tasks.length ? Math.round((data.done / tasks.length) * 100) : 0
  const maxWeek = Math.max(1, ...data.week.map((w) => w.n))

  return (
    <div className='mx-auto max-w-5xl space-y-6 p-4 md:p-6'>
      <div className='grid grid-cols-2 gap-3 lg:grid-cols-4'>
        <Stat label='Progres' value={`${pct}%`} hint={`${data.done} dari ${tasks.length} selesai`} />
        <Stat label='Sedang berjalan' value={tasks.filter((t) => t.status === 'doing').length} hint='status Dikerjakan' />
        <Stat label='Terlambat' value={data.overdue.length} hint='lewat tenggat' />
        <Stat label='Terblokir' value={data.blocked.length} hint='menunggu dependensi' />
      </div>

      <div className='rounded-lg border bg-card p-4'>
        <div className='mb-2 flex h-2.5 overflow-hidden rounded-full bg-muted'>
          {STATUSES.map((s) => {
            const n = tasks.filter((t) => t.status === s.id).length
            return n ? <div key={s.id} style={{ width: `${(n / tasks.length) * 100}%`, background: s.color }} title={`${s.label}: ${n}`} /> : null
          })}
        </div>
        <div className='flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground'>
          {STATUSES.map((s) => (
            <span key={s.id} className='flex items-center gap-1.5'>
              <span className='h-2 w-2 rounded-full' style={{ background: s.color }} />
              {s.label} {tasks.filter((t) => t.status === s.id).length}
            </span>
          ))}
        </div>
      </div>

      <div className='grid gap-4 lg:grid-cols-2'>
        <section className='rounded-lg border bg-card p-4'>
          <h2 className='mb-2 text-sm font-semibold'>Fokus sekarang</h2>
          <p className='mb-2 text-xs text-muted-foreground'>Belum selesai, tidak terblokir, urut prioritas lalu tenggat.</p>
          <ul>{data.focus.map((t) => <Row key={t.id} t={t} onOpen={onOpen} />)}</ul>
          {data.focus.length === 0 && <p className='py-4 text-center text-sm text-muted-foreground'>Tidak ada tugas yang menunggu.</p>}
        </section>

        <section className='rounded-lg border bg-card p-4'>
          <h2 className='mb-2 text-sm font-semibold'>Jalur kritis</h2>
          <p className='mb-2 text-xs text-muted-foreground'>Rantai dependensi terpanjang yang belum selesai. Keterlambatan di sini menunda seluruh proyek.</p>
          <ol className='space-y-1'>
            {data.critical.map((t, i) => (
              <li key={t.id} className='flex items-center gap-2'>
                <span className='flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-100 text-[11px] font-medium text-red-700 dark:bg-red-900/40 dark:text-red-200'>{i + 1}</span>
                <button className='min-w-0 flex-1 truncate rounded px-1 py-1 text-left hover:bg-accent' onClick={() => onOpen(t.id)}>
                  {t.icon && <span className='mr-1.5'>{t.icon}</span>}
                  {t.title}
                </button>
                <DueLabel task={t} />
              </li>
            ))}
          </ol>
          {data.critical.length === 0 && <p className='py-4 text-center text-sm text-muted-foreground'>Belum ada rantai dependensi.</p>}
        </section>

        <section className='rounded-lg border bg-card p-4'>
          <h2 className='mb-2 text-sm font-semibold'>Terlambat</h2>
          <ul>{data.overdue.map((t) => <Row key={t.id} t={t} onOpen={onOpen} />)}</ul>
          {data.overdue.length === 0 && <p className='py-4 text-center text-sm text-muted-foreground'>Tidak ada yang terlambat.</p>}
        </section>

        <section className='rounded-lg border bg-card p-4'>
          <h2 className='mb-3 text-sm font-semibold'>Selesai 7 hari terakhir</h2>
          <div className='flex h-28 items-end gap-2'>
            {data.week.map((w, i) => (
              <div key={i} className='flex flex-1 flex-col items-center gap-1'>
                <span className='text-xs tabular-nums text-muted-foreground'>{w.n || ''}</span>
                <div className='w-full rounded-t bg-emerald-500/80' style={{ height: `${(w.n / maxWeek) * 72 + (w.n ? 4 : 2)}px`, opacity: w.n ? 1 : 0.25 }} />
                <span className='text-[11px] text-muted-foreground'>{w.label}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
