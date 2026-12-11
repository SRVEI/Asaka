export type Status = 'todo' | 'doing' | 'review' | 'done'
export type Priority = 'low' | 'medium' | 'high' | 'urgent'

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

export type ViewId = 'summary' | 'table' | 'board' | 'flow'
