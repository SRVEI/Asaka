import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { id as idLocale } from 'date-fns/locale'
import type { Priority, Status } from './types'

export const STATUSES: { id: Status; label: string; dot: string; chip: string; color: string }[] = [
  {
    id: 'todo',
    label: 'Belum mulai',
    dot: 'bg-stone-400',
    chip: 'bg-stone-200/80 text-stone-700 dark:bg-stone-700/50 dark:text-stone-200',
    color: '#a8a29e',
  },
  {
    id: 'doing',
    label: 'Dikerjakan',
    dot: 'bg-blue-500',
    chip: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200',
    color: '#3b82f6',
  },
  {
    id: 'review',
    label: 'Ditinjau',
    dot: 'bg-amber-500',
    chip: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
    color: '#f59e0b',
  },
  {
    id: 'done',
    label: 'Selesai',
    dot: 'bg-emerald-500',
    chip: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
    color: '#10b981',
  },
]

export const PRIORITIES: { id: Priority; label: string; rank: number; chip: string }[] = [
  { id: 'urgent', label: 'Mendesak', rank: 0, chip: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200' },
  { id: 'high', label: 'Tinggi', rank: 1, chip: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-200' },
  { id: 'medium', label: 'Sedang', rank: 2, chip: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200' },
  { id: 'low', label: 'Rendah', rank: 3, chip: 'bg-stone-200/80 text-stone-700 dark:bg-stone-700/50 dark:text-stone-200' },
]

export const statusMeta = (s: Status) => STATUSES.find((x) => x.id === s)!
export const priorityMeta = (p: Priority) => PRIORITIES.find((x) => x.id === p)!

export type DueTone = 'none' | 'overdue' | 'soon' | 'ok'

export function dueInfo(due: string | null, done: boolean): { label: string; tone: DueTone } {
  if (!due) return { label: '', tone: 'none' }
  const date = parseISO(due)
  const short = format(date, 'd MMM', { locale: idLocale })
  if (done) return { label: short, tone: 'ok' }
  const diff = differenceInCalendarDays(date, new Date())
  if (diff < 0) return { label: `Terlambat ${-diff} hr`, tone: 'overdue' }
  if (diff === 0) return { label: 'Hari ini', tone: 'soon' }
  if (diff === 1) return { label: 'Besok', tone: 'soon' }
  return { label: short, tone: diff <= 3 ? 'soon' : 'ok' }
}

export const DUE_CLASS: Record<DueTone, string> = {
  none: 'text-muted-foreground',
  overdue: 'text-red-600 dark:text-red-400',
  soon: 'text-amber-600 dark:text-amber-400',
  ok: 'text-muted-foreground',
}
