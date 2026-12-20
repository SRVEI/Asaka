import { useSyncExternalStore } from 'react'
import { addDays, format } from 'date-fns'
import type { Priority, Project, Repeat, State, Status, Task } from './types'

const KEY = 'asaka:v1'

export const uid = () => Math.random().toString(36).slice(2, 10)
const iso = (n: number) => format(addDays(new Date(), n), 'yyyy-MM-dd')

function seed(): State {
  const mk = (
    id: string,
    projectId: string,
    title: string,
    status: Status,
    priority: Priority,
    due: number | null,
    deps: string[] = [],
    tags: string[] = [],
    subs: string[] = [],
    notes = '',
  ): Task => ({
    id,
    projectId,
    title,
    notes,
    status,
    priority,
    due: due === null ? null : iso(due),
    tags,
    subtasks: subs.map((s, i) => ({
      id: `${id}-s${i}`,
      title: s,
      done: status === 'done' || (status === 'doing' && i === 0),
    })),
    deps,
    createdAt: Date.now(),
    completedAt: status === 'done' ? Date.now() : null,
  })

  return {
    projects: [
      { id: 'p1', name: 'Peluncuran Aplikasi', emoji: '🚀' },
      { id: 'p2', name: 'Pribadi', emoji: '🌿' },
    ],
    tasks: [
      { ...mk('t1', 'p1', 'Riset pengguna', 'done', 'high', -12, [], ['riset']), icon: '🔬' },
      mk('t2', 'p1', 'Susun spesifikasi produk', 'done', 'high', -8, ['t1'], ['produk']),
      { ...mk('t3', 'p1', 'Desain UI/UX', 'doing', 'high', 2, ['t2'], ['desain'], ['Wireframe', 'Prototipe', 'Review desain']), icon: '🎨' },
      mk('t4', 'p1', 'Setup backend dan database', 'doing', 'urgent', 1, ['t2'], ['backend'], ['Skema database', 'Autentikasi']),
      mk('t5', 'p1', 'Bangun API', 'todo', 'high', 6, ['t4'], ['backend']),
      mk('t6', 'p1', 'Implementasi frontend', 'todo', 'medium', 10, ['t3', 't5'], ['frontend']),
      mk('t7', 'p1', 'Pengujian dan QA', 'todo', 'medium', 13, ['t6'], ['qa']),
      mk('t8', 'p1', 'Tulis dokumentasi', 'todo', 'low', 12, ['t5'], ['docs']),
      { ...mk('t9', 'p1', 'Peluncuran', 'todo', 'urgent', 16, ['t7', 't8'], ['rilis']), icon: '🚀' },
      mk('a1', 'p2', 'Rapikan jadwal minggu ini', 'doing', 'medium', 0, [], ['rutin']),
      mk('a2', 'p2', 'Baca satu bab buku', 'todo', 'low', 3, []),
    ],
  }
}

function load(): State {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && Array.isArray(parsed.tasks) && Array.isArray(parsed.projects)) return parsed as State
    }
  } catch {
    // abaikan data rusak, pakai data awal
  }
  return seed()
}

let state: State = load()
const listeners = new Set<() => void>()

// Riwayat untuk undo/redo (hanya di memori, hilang saat halaman dimuat ulang)
const HISTORY_LIMIT = 100
const MERGE_WINDOW_MS = 1200
const past: State[] = []
const future: State[] = []
let lastKey = ''
let lastAt = 0

/**
 * Simpan state baru. `key` yang sama dalam jendela waktu singkat digabung jadi
 * satu langkah undo, supaya mengetik judul tidak tercatat per huruf.
 */
function commit(next: State, { record = true, key = '' }: { record?: boolean; key?: string } = {}) {
  if (record) {
    const now = Date.now()
    const merge = key !== '' && key === lastKey && now - lastAt < MERGE_WINDOW_MS
    if (!merge) {
      past.push(state)
      if (past.length > HISTORY_LIMIT) past.shift()
    }
    future.length = 0
    lastKey = key
    lastAt = now
  }
  state = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // penyimpanan penuh atau diblokir
  }
  listeners.forEach((l) => l())
}

export function useStore(): State {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}

/** Menambah dependensi `taskId -> depId` membuat siklus jika depId (secara transitif) bergantung pada taskId. */
export function wouldCycle(tasks: Task[], taskId: string, depId: string): boolean {
  if (taskId === depId) return true
  const map = new Map(tasks.map((t) => [t.id, t]))
  const seen = new Set<string>()
  const stack = [depId]
  while (stack.length) {
    const cur = stack.pop()!
    if (cur === taskId) return true
    if (seen.has(cur)) continue
    seen.add(cur)
    for (const d of map.get(cur)?.deps ?? []) stack.push(d)
  }
  return false
}

export const isBlocked = (task: Task, tasks: Task[]) =>
  task.status !== 'done' && task.deps.some((d) => tasks.find((t) => t.id === d)?.status !== 'done')

const REPEAT_DAYS: Record<Repeat, number> = { none: 0, daily: 1, weekly: 7, monthly: 30 }

/** Membuat salinan tugas berikutnya saat tugas berulang diselesaikan. */
function nextOccurrence(task: Task): Task | null {
  const repeat = task.repeat ?? 'none'
  if (repeat === 'none') return null
  const step = REPEAT_DAYS[repeat]
  const due = task.due ? iso(step) : null
  return {
    ...task,
    id: uid(),
    title: task.title,
    status: 'todo',
    due,
    subtasks: task.subtasks.map((s) => ({ ...s, id: uid(), done: false })),
    deps: [],
    createdAt: Date.now(),
    completedAt: null,
    pinned: false,
    archived: false,
    spentMin: 0,
    updatedAt: Date.now(),
  }
}

export const actions = {
  addTask(init: Partial<Task> & { projectId: string; title: string }): Task {
    const task: Task = {
      id: uid(),
      notes: '',
      status: 'todo',
      priority: 'medium',
      due: null,
      tags: [],
      subtasks: [],
      deps: [],
      createdAt: Date.now(),
      completedAt: null,
      updatedAt: Date.now(),
      ...init,
    }
    commit({ ...state, tasks: [...state.tasks, task] })
    return task
  },

  updateTask(id: string, patch: Partial<Task>) {
    const keys = Object.keys(patch)
    const typing = keys.length > 0 && keys.every((k) => k === 'title' || k === 'notes')
    let spawned: Task | null = null
    const tasks = state.tasks.map((t) => {
      if (t.id !== id) return t
      const next = { ...t, ...patch, updatedAt: Date.now() }
      if (patch.status && patch.status !== t.status) {
        next.completedAt = patch.status === 'done' ? Date.now() : null
        if (patch.status === 'done') spawned = nextOccurrence(t)
      }
      return next
    })
    commit({ ...state, tasks: spawned ? [...tasks, spawned] : tasks }, { key: typing ? `${id}:${keys.join(',')}` : '' })
  },

  setStatus(id: string, status: Status) {
    actions.updateTask(id, { status })
  },

  /** Tandai selesai; jika semua subtugas selesai otomatis selesai, dan sebaliknya. */
  toggleDone(id: string) {
    const t = state.tasks.find((x) => x.id === id)
    if (!t) return
    actions.setStatus(id, t.status === 'done' ? 'todo' : 'done')
  },

  togglePinned(id: string) {
    const t = state.tasks.find((x) => x.id === id)
    if (!t) return
    actions.updateTask(id, { pinned: !t.pinned })
  },

  toggleArchived(id: string) {
    const t = state.tasks.find((x) => x.id === id)
    if (!t) return
    actions.updateTask(id, { archived: !t.archived, status: !t.archived ? t.status : 'done' })
  },

  setDeps(id: string, deps: string[]) {
    const clean: string[] = []
    for (const d of deps) {
      const probe = state.tasks.map((t) => (t.id === id ? { ...t, deps: clean } : t))
      if (!wouldCycle(probe, id, d)) clean.push(d)
    }
    actions.updateTask(id, { deps: clean })
  },

  removeTask(id: string) {
    commit({
      ...state,
      tasks: state.tasks.filter((t) => t.id !== id).map((t) => ({ ...t, deps: t.deps.filter((d) => d !== id) })),
    })
  },

  duplicateTask(id: string): Task | null {
    const t = state.tasks.find((x) => x.id === id)
    if (!t) return null
    const copy: Task = {
      ...t,
      id: uid(),
      title: `${t.title} (salinan)`,
      status: 'todo',
      subtasks: t.subtasks.map((s) => ({ ...s, id: uid(), done: false })),
      deps: [],
      createdAt: Date.now(),
      completedAt: null,
      pinned: false,
      archived: false,
      spentMin: 0,
      updatedAt: Date.now(),
    }
    commit({ ...state, tasks: [...state.tasks, copy] })
    return copy
  },

  /** Pindahkan banyak tugas sekaligus ke status atau proyek lain. */
  bulkPatch(ids: string[], patch: Partial<Task>) {
    const set = new Set(ids)
    commit({
      ...state,
      tasks: state.tasks.map((t) => (set.has(t.id) ? { ...t, ...patch, updatedAt: Date.now() } : t)),
    })
  },

  clearCompleted(projectId?: string) {
    const gone = new Set(
      state.tasks.filter((t) => t.status === 'done' && (!projectId || t.projectId === projectId)).map((t) => t.id),
    )
    commit({
      ...state,
      tasks: state.tasks
        .filter((t) => !gone.has(t.id))
        .map((t) => ({ ...t, deps: t.deps.filter((d) => !gone.has(d)) })),
    })
  },

  /** Simpan urutan baru hasil seret-lepas. */
  reorderTasks(orderedIds: string[]) {
    const order = new Map(orderedIds.map((id, i) => [id, i]))
    const rest = state.tasks.filter((t) => !order.has(t.id))
    const sorted = [...state.tasks]
      .filter((t) => order.has(t.id))
      .sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
    commit({ ...state, tasks: [...sorted, ...rest] })
  },

  addProject(name: string, emoji = '📁'): Project {
    const p: Project = { id: uid(), name, emoji }
    commit({ ...state, projects: [...state.projects, p] })
    return p
  },

  renameProject(id: string, name: string) {
    actions.updateProject(id, { name })
  },

  updateProject(id: string, patch: Partial<Omit<Project, 'id'>>) {
    // Mengetik nama proyek digabung jadi satu langkah undo
    const typing = Object.keys(patch).join() === 'name'
    commit({ ...state, projects: state.projects.map((p) => (p.id === id ? { ...p, ...patch } : p)) }, { key: typing ? `project:${id}:name` : '' })
  },

  removeProject(id: string) {
    const gone = new Set(state.tasks.filter((t) => t.projectId === id).map((t) => t.id))
    commit({
      projects: state.projects.filter((p) => p.id !== id),
      tasks: state.tasks.filter((t) => t.projectId !== id).map((t) => ({ ...t, deps: t.deps.filter((d) => !gone.has(d)) })),
    })
  },

  importState(next: State) {
    commit(next)
  },

  reset() {
    commit(seed())
  },

  /** Mengembalikan perubahan terakhir. Mengembalikan false jika tidak ada riwayat. */
  undo(): boolean {
    const prev = past.pop()
    if (!prev) return false
    future.push(state)
    lastKey = ''
    commit(prev, { record: false })
    return true
  },

  /** Mengulang perubahan yang baru saja diurungkan. */
  redo(): boolean {
    const next = future.pop()
    if (!next) return false
    past.push(state)
    lastKey = ''
    commit(next, { record: false })
    return true
  },
}

export const canUndo = () => past.length > 0
export const canRedo = () => future.length > 0

export const getState = () => state
