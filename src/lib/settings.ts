import { useSyncExternalStore } from 'react'

export type Density = 'comfortable' | 'compact'
export type FontSize = 'sm' | 'md' | 'lg'

export interface Settings {
  accent: string
  density: Density
  fontSize: FontSize
  weekStartsOn: 0 | 1
  defaultView: 'summary' | 'calendar' | 'table' | 'board' | 'flow'
  showCompletedInSidebar: boolean
}

export const ACCENTS: { id: string; label: string; hue: number; sat: number; light: number; dark: string; light2: string }[] = [
  { id: 'violet', label: 'Ungu', hue: 255, sat: 62, light: 58, dark: '255 90% 76%', light2: '255 62% 58%' },
  { id: 'blue', label: 'Biru', hue: 217, sat: 70, light: 55, dark: '217 90% 74%', light2: '217 72% 55%' },
  { id: 'teal', label: 'Teal', hue: 173, sat: 65, light: 40, dark: '173 70% 60%', light2: '173 66% 40%' },
  { id: 'rose', label: 'Mawar', hue: 345, sat: 70, light: 56, dark: '345 90% 76%', light2: '345 72% 56%' },
  { id: 'amber', label: 'Amber', hue: 32, sat: 85, light: 50, dark: '32 92% 68%', light2: '32 86% 48%' },
  { id: 'green', label: 'Hijau', hue: 145, sat: 55, light: 42, dark: '145 60% 62%', light2: '145 56% 40%' },
]

const KEY = 'asaka:settings:v1'

const DEFAULTS: Settings = {
  accent: 'violet',
  density: 'comfortable',
  fontSize: 'md',
  weekStartsOn: 1,
  defaultView: 'summary',
  showCompletedInSidebar: true,
}

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const value = JSON.parse(raw) as Partial<Settings>
      return { ...DEFAULTS, ...value }
    }
  } catch {
    // abaikan
  }
  return DEFAULTS
}

let settings: Settings = load()
const listeners = new Set<() => void>()

function persist(next: Settings) {
  settings = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // abaikan
  }
  apply(next)
  listeners.forEach((l) => l())
}

export function apply(s: Settings) {
  const root = document.documentElement
  const a = ACCENTS.find((x) => x.id === s.accent) ?? ACCENTS[0]
  root.style.setProperty('--primary', s.accent === 'violet' ? a.light2 : `${a.hue} ${a.sat}% ${a.light}%`)
  root.style.setProperty('--ring', `hsl(${a.hue} ${a.sat}% ${a.light}%)`)
  if (root.classList.contains('dark')) {
    root.style.setProperty('--primary', a.dark)
    root.style.setProperty('--ring', a.dark)
  }
  root.dataset.density = s.density
  root.dataset.font = s.fontSize
}

// Terapkan segera saat modul dimuat
try {
  apply(settings)
} catch {
  // SSR / tes
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => settings,
  )
}

export const settingsActions = {
  set<K extends keyof Settings>(key: K, value: Settings[K]) {
    persist({ ...settings, [key]: value })
  },
  reset() {
    persist(DEFAULTS)
  },
}

export function accentVars(dark: boolean) {
  const a = ACCENTS.find((x) => x.id === settings.accent) ?? ACCENTS[0]
  return dark ? a.dark : `${a.hue} ${a.sat}% ${a.light}%`
}
