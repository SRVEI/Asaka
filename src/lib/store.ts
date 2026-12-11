import { useSyncExternalStore } from 'react'
import { addDays, format } from 'date-fns'
import type { Priority, Project, State, Status, Task } from './types'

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
      ...init,
    }
    commit({ ...state, tasks: [...state.tasks, task] })
    return task
  },

  updateTask(id: string, patch: Partial<Task>) {
    const keys = Object.keys(patch)
    const typing = keys.length > 0 && keys.every((k) => k === 'title' || k === 'notes')
    commit({
      ...state,
      tasks: state.tasks.map((t) => {
        if (t.id !== id) return t
        const next = { ...t, ...patch }
        if (patch.status && patch.status !== t.status) {
          next.completedAt = patch.status === 'done' ? Date.now() : null
        }
        return next
      }),
    }, { key: typing ? `${id}:${keys.join(',')}` : '' })
  },

  setStatus(id: string, status: Status) {
    actions.updateTask(id, { status })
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
