import { useEffect, useState } from 'react'
import { apply, useSettings } from '@/lib/settings'

const KEY = 'asaka:theme'

export function useTheme() {
  const [dark, setDark] = useState(() => {
    try {
      const saved = localStorage.getItem(KEY)
      if (saved) return saved === 'dark'
    } catch {
      // abaikan
    }
    return true
  })
  const settings = useSettings()

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    apply(settings)
    try {
      localStorage.setItem(KEY, dark ? 'dark' : 'light')
    } catch {
      // abaikan
    }
  }, [dark, settings])

  return { dark, toggle: () => setDark((d) => !d), setDark }
}
