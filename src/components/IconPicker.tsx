import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Shuffle, Trash2 } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Input } from '@/components/ui/input'

/** [emoji, kata kunci pencarian] */
type Item = [string, string]

const GROUPS: { label: string; items: Item[] }[] = [
  {
    label: 'Kerja',
    items: [
      ['📁', 'folder map'], ['📂', 'folder buka'], ['📄', 'dokumen halaman page'], ['📝', 'catatan tulis note'],
      ['📌', 'pin penting'], ['📎', 'lampiran klip'], ['🗂️', 'arsip'], ['📊', 'grafik data chart'],
      ['📈', 'naik tren'], ['🗓️', 'kalender jadwal'], ['⏰', 'jam alarm waktu'], ['✅', 'selesai cek done'],
      ['🎯', 'target tujuan'], ['🧩', 'puzzle modul'], ['🛠️', 'alat perbaikan tools'], ['⚙️', 'pengaturan setting'],
    ],
  },
  {
    label: 'Ide & proyek',
    items: [
      ['🚀', 'roket rilis launch'], ['💡', 'ide lampu'], ['🔥', 'api penting'], ['⭐', 'bintang favorit'],
      ['✨', 'baru kilau'], ['🧪', 'eksperimen tes'], ['🔬', 'riset penelitian'], ['🧠', 'otak pikir'],
      ['🎨', 'desain seni'], ['💻', 'kode laptop komputer'], ['🖥️', 'monitor desktop'], ['📱', 'ponsel mobile'],
      ['🔒', 'kunci keamanan'], ['🐛', 'bug galat'], ['🌐', 'web internet'], ['📣', 'pengumuman marketing'],
    ],
  },
  {
    label: 'Pribadi',
    items: [
      ['🌿', 'daun pribadi'], ['🌱', 'tumbuh tanaman'], ['🏠', 'rumah'], ['📚', 'buku belajar baca'],
      ['🎓', 'kuliah sekolah'], ['💪', 'olahraga kuat'], ['🏃', 'lari'], ['🍳', 'masak makan'],
      ['☕', 'kopi'], ['🎵', 'musik'], ['🎮', 'game main'], ['✈️', 'perjalanan travel'],
      ['💰', 'uang keuangan'], ['🛒', 'belanja'], ['❤️', 'hati suka'], ['🕌', 'ibadah masjid'],
    ],
  },
  {
    label: 'Tanda',
    items: [
      ['⚪', 'putih bulat'], ['⚫', 'hitam bulat'], ['🔴', 'merah'], ['🟠', 'oranye'],
      ['🟡', 'kuning'], ['🟢', 'hijau'], ['🔵', 'biru'], ['🟣', 'ungu'],
      ['⚠️', 'peringatan warning'], ['❗', 'seru penting'], ['❓', 'tanya'], ['🔁', 'ulang rutin'],
    ],
  },
]

const ALL = GROUPS.flatMap((g) => g.items)

export function IconPicker({
  value,
  onChange,
  allowRemove = true,
  children,
}: {
  value?: string
  onChange: (icon: string | undefined) => void
  allowRemove?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')

  const groups = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return GROUPS
    return [{ label: 'Hasil', items: ALL.filter(([e, k]) => k.includes(s) || e === s) }]
  }, [q])

  const pick = (icon: string | undefined) => {
    onChange(icon)
    setOpen(false)
    setQ('')
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align='start' className='w-72 p-2'>
        <div className='flex items-center gap-1'>
          <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder='Cari ikon' className='h-8 flex-1' />
          <button
            type='button'
            title='Acak'
            aria-label='Ikon acak'
            className='rounded p-2 text-muted-foreground hover:bg-accent'
            onClick={() => pick(ALL[Math.floor(Math.random() * ALL.length)][0])}
          >
            <Shuffle className='h-4 w-4' />
          </button>
          {allowRemove && value && (
            <button type='button' title='Hapus ikon' aria-label='Hapus ikon' className='rounded p-2 text-muted-foreground hover:bg-accent' onClick={() => pick(undefined)}>
              <Trash2 className='h-4 w-4' />
            </button>
          )}
        </div>
        <div className='mt-2 max-h-64 space-y-2 overflow-y-auto'>
          {groups.map((g) => (
            <div key={g.label}>
              <p className='px-1 pb-1 text-[11px] font-medium text-muted-foreground'>{g.label}</p>
              <div className='grid grid-cols-8 gap-0.5'>
                {g.items.map(([e, k]) => (
                  <button
                    key={e}
                    type='button'
                    title={k.split(' ')[0]}
                    onClick={() => pick(e)}
                    className={`flex h-8 w-8 items-center justify-center rounded text-lg hover:bg-accent ${value === e ? 'bg-accent' : ''}`}
                  >
                    {e}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {groups[0].items.length === 0 && <p className='px-1 py-4 text-center text-xs text-muted-foreground'>Tidak ditemukan</p>}
        </div>
      </PopoverContent>
    </Popover>
  )
}
