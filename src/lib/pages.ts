import { useSyncExternalStore } from 'react'

export interface WorkspacePage {
  id: string
  parentId: string | null
  title: string
  icon: string
  content: string
  favorite: boolean
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}

const KEY = 'asaka:pages:v1'
const now = Date.now()
const starter: WorkspacePage[] = [
  { id: 'welcome', parentId: null, title: 'Selamat datang di Asaka', icon: '👋', content: '# Ruang kerja Anda\n\nIni adalah halaman pertama. Gunakan ruang ini untuk catatan, ide, rencana, dan dokumentasi.\n\n## Mulai dari sini\n- Buat halaman baru dari panel navigasi\n- Susun halaman menjadi subhalaman\n- Tandai halaman penting sebagai favorit\n\n> Semua perubahan tersimpan otomatis di perangkat ini.', favorite: true, createdAt: now, updatedAt: now, deletedAt: null },
  { id: 'ideas', parentId: null, title: 'Kumpulan ide', icon: '💡', content: '## Kotak ide\n\nTuliskan ide yang ingin dikembangkan di sini.', favorite: false, createdAt: now, updatedAt: now, deletedAt: null },
]

function load(): WorkspacePage[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return starter
    const value: unknown = JSON.parse(raw)
    if (!Array.isArray(value)) return starter
    return value.filter((p): p is WorkspacePage => !!p && typeof p.id === 'string' && typeof p.title === 'string' && typeof p.content === 'string' && (p.parentId === null || typeof p.parentId === 'string'))
  } catch {
    return starter
  }
}

let pages = load()
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((listener) => listener())
function commit(next: WorkspacePage[]) {
  pages = next
  try { localStorage.setItem(KEY, JSON.stringify(pages)) } catch { /* Penyimpanan browser mungkin penuh atau dinonaktifkan. */ }
  notify()
}
const uid = () => `page-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

export function usePages() {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener) }, () => pages, () => starter)
}

export const pageActions = {
  create(parentId: string | null = null): WorkspacePage {
    const time = Date.now()
    const page: WorkspacePage = { id: uid(), parentId, title: 'Halaman baru', icon: '📄', content: '', favorite: false, createdAt: time, updatedAt: time, deletedAt: null }
    commit([...pages, page])
    return page
  },
  update(id: string, patch: Partial<Pick<WorkspacePage, 'title' | 'icon' | 'content' | 'favorite'>>) {
    commit(pages.map((p) => p.id === id ? { ...p, ...patch, updatedAt: Date.now() } : p))
  },
  move(id: string, parentId: string | null) {
    if (id === parentId) return
    let ancestor = parentId
    while (ancestor) {
      if (ancestor === id) return
      ancestor = pages.find((p) => p.id === ancestor)?.parentId ?? null
    }
    commit(pages.map((p) => p.id === id ? { ...p, parentId, updatedAt: Date.now() } : p))
  },
  trash(id: string) {
    const ids = new Set<string>([id])
    let changed = true
    while (changed) {
      changed = false
      pages.forEach((p) => { if (p.parentId && ids.has(p.parentId) && !ids.has(p.id)) { ids.add(p.id); changed = true } })
    }
    commit(pages.map((p) => ids.has(p.id) ? { ...p, deletedAt: Date.now() } : p))
  },
  restore(id: string) {
    const ids = new Set<string>([id])
    let changed = true
    while (changed) {
      changed = false
      pages.forEach((p) => { if (p.parentId && ids.has(p.parentId) && p.deletedAt !== null && !ids.has(p.id)) { ids.add(p.id); changed = true } })
    }
    commit(pages.map((p) => ids.has(p.id) ? { ...p, deletedAt: null } : p))
  },
  removeForever(id: string) {
    const ids = new Set<string>([id])
    let changed = true
    while (changed) {
      changed = false
      pages.forEach((p) => { if (p.parentId && ids.has(p.parentId) && !ids.has(p.id)) { ids.add(p.id); changed = true } })
    }
    commit(pages.filter((p) => !ids.has(p.id)))
  },
  emptyTrash() { commit(pages.filter((p) => p.deletedAt === null)) },
  get(id: string) { return pages.find((p) => p.id === id) },
}
