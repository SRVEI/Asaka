import type { Priority, State, Status, Task } from './types'

const STATUSES: Status[] = ['todo', 'doing', 'review', 'done']
const PRIORITIES: Priority[] = ['low', 'medium', 'high', 'urgent']
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isText = (value: unknown): value is string => typeof value === 'string'
const isTextArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(isText)
const isTimestamp = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0
const isDate = (value: unknown): value is string => {
  if (!isText(value) || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function validateImportedState(value: unknown): { state: State } | { error: string } {
  if (!isRecord(value) || !Array.isArray(value.projects) || !Array.isArray(value.tasks)) {
    return { error: 'Struktur JSON harus memiliki daftar projects dan tasks.' }
  }
  if (value.projects.length === 0) return { error: 'Impor harus berisi setidaknya satu proyek.' }

  const projectIds = new Set<string>()
  for (const [index, item] of value.projects.entries()) {
    if (!isRecord(item) || !isText(item.id) || !item.id.trim() || !isText(item.name) || !isText(item.emoji)) {
      return { error: `Data proyek ke-${index + 1} tidak valid.` }
    }
    if (projectIds.has(item.id)) return { error: `ID proyek duplikat: ${item.id}` }
    projectIds.add(item.id)
  }

  const taskIds = new Set<string>()
  const tasks: Task[] = []
  for (const [index, item] of value.tasks.entries()) {
    const label = `Data tugas ke-${index + 1}`
    if (!isRecord(item) || !isText(item.id) || !item.id.trim() || !isText(item.projectId) ||
      !isText(item.title) || !isText(item.notes) || !STATUSES.includes(item.status as Status) ||
      !PRIORITIES.includes(item.priority as Priority) ||
      !(item.due === null || isDate(item.due)) || !isTextArray(item.tags) ||
      !Array.isArray(item.subtasks) || !isTextArray(item.deps) || !isTimestamp(item.createdAt) ||
      !(item.completedAt === null || isTimestamp(item.completedAt)) ||
      (item.icon !== undefined && !isText(item.icon)) ||
      (item.pinned !== undefined && typeof item.pinned !== 'boolean') ||
      (item.archived !== undefined && typeof item.archived !== 'boolean') ||
      (item.estimateMin !== undefined && item.estimateMin !== null && !isTimestamp(item.estimateMin)) ||
      (item.spentMin !== undefined && !isTimestamp(item.spentMin)) ||
      (item.repeat !== undefined && !['none', 'daily', 'weekly', 'monthly'].includes(String(item.repeat)))) {
      return { error: `${label} tidak valid. Periksa judul, status, prioritas, tanggal, label, dan catatannya.` }
    }
    if (taskIds.has(item.id)) return { error: `ID tugas duplikat: ${item.id}` }
    if (!projectIds.has(item.projectId)) return { error: `Proyek untuk tugas “${item.title}” tidak ditemukan.` }
    const subtaskIds = new Set<string>()
    for (const sub of item.subtasks) {
      if (!isRecord(sub) || !isText(sub.id) || !sub.id.trim() || !isText(sub.title) || typeof sub.done !== 'boolean') {
        return { error: `Subtugas pada “${item.title}” tidak valid.` }
      }
      if (subtaskIds.has(sub.id)) return { error: `ID subtugas duplikat pada “${item.title}”.` }
      subtaskIds.add(sub.id)
    }
    taskIds.add(item.id)
    tasks.push(item as unknown as Task)
  }

  const taskMap = new Map(tasks.map((task) => [task.id, task]))
  for (const task of tasks) {
    if (new Set(task.deps).size !== task.deps.length) return { error: `Dependensi duplikat pada “${task.title}”.` }
    for (const dep of task.deps) {
      if (!taskMap.has(dep)) return { error: `Dependensi “${dep}” pada “${task.title}” tidak ditemukan.` }
      if (dep === task.id) return { error: `Tugas “${task.title}” tidak boleh bergantung pada dirinya sendiri.` }
    }
  }

  const visiting = new Set<string>()
  const visited = new Set<string>()
  const hasCycle = (id: string): boolean => {
    if (visiting.has(id)) return true
    if (visited.has(id)) return false
    visiting.add(id)
    for (const dep of taskMap.get(id)?.deps ?? []) if (hasCycle(dep)) return true
    visiting.delete(id)
    visited.add(id)
    return false
  }
  for (const task of tasks) {
    if (hasCycle(task.id)) return { error: 'Dependensi membentuk siklus. Perbaiki hubungan antar tugas sebelum mengimpor.' }
  }

  return { state: { projects: value.projects as State['projects'], tasks } }
}
