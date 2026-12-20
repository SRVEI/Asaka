export type Status = 'todo' | 'doing' | 'review' | 'done'
export type Priority = 'low' | 'medium' | 'high' | 'urgent'
export type Repeat = 'none' | 'daily' | 'weekly' | 'monthly'

export interface Subtask {
  id: string
  title: string
  done: boolean
}

export interface Task {
  id: string
  projectId: string
  title: string
  /** Emoji ikon halaman, opsional (data lama tidak punya) */
  icon?: string
  notes: string
  status: Status
  priority: Priority
  /** Tanggal tenggat format yyyy-MM-dd, atau null */
  due: string | null
  tags: string[]
  subtasks: Subtask[]
  /** ID tugas yang harus selesai lebih dulu */
  deps: string[]
  createdAt: number
  completedAt: number | null
  /** Disematkan di atas daftar */
  pinned?: boolean
  /** Diarsipkan (disembunyikan dari daftar utama) */
  archived?: boolean
  /** Pengulangan saat tugas diselesaikan */
  repeat?: Repeat
  /** Perkiraan waktu (menit) */
  estimateMin?: number | null
  /** Waktu tercatat (menit) */
  spentMin?: number
  updatedAt?: number
}

export interface Project {
  id: string
  name: string
  emoji: string
}

export interface State {
  projects: Project[]
  tasks: Task[]
}

export type ViewId = 'summary' | 'calendar' | 'table' | 'board' | 'flow'
