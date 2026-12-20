import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { ACCENTS, settingsActions, useSettings, type Density, type FontSize } from '@/lib/settings'
import type { ViewId } from '@/lib/types'

const VIEW_OPTIONS: { id: ViewId; label: string }[] = [
  { id: 'summary', label: 'Ringkasan' },
  { id: 'calendar', label: 'Kalender' },
  { id: 'table', label: 'Tabel' },
  { id: 'board', label: 'Papan' },
  { id: 'flow', label: 'Flowchart' },
]

const DENSITIES: { id: Density; label: string }[] = [
  { id: 'comfortable', label: 'Nyaman' },
  { id: 'compact', label: 'Rapat' },
]

const FONT_SIZES: { id: FontSize; label: string }[] = [
  { id: 'sm', label: 'Kecil' },
  { id: 'md', label: 'Sedang' },
  { id: 'lg', label: 'Besar' },
]

function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (id: T) => void }) {
  return (
    <div className='inline-flex rounded-md border bg-muted/40 p-0.5'>
      {options.map((o) => (
        <button
          key={o.id}
          type='button'
          onClick={() => onChange(o.id)}
          className={cn(
            'rounded px-2.5 py-1 text-xs transition-colors',
            value === o.id ? 'bg-background font-medium text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function SettingsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const settings = useSettings()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-w-md'>
        <DialogTitle>Pengaturan</DialogTitle>
        <DialogDescription>Sesuaikan tampilan dan perilaku Asaka. Perubahan langsung tersimpan.</DialogDescription>

        <div className='space-y-5 pt-3 text-sm'>
          <div>
            <p className='mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground'>Warna aksen</p>
            <div className='flex flex-wrap gap-2'>
              {ACCENTS.map((a) => (
                <button
                  key={a.id}
                  type='button'
                  title={a.label}
                  aria-label={`Warna aksen ${a.label}`}
                  aria-pressed={settings.accent === a.id}
                  onClick={() => settingsActions.set('accent', a.id)}
                  className={cn(
                    'h-7 w-7 rounded-full border-2 transition-transform hover:scale-105',
                    settings.accent === a.id ? 'border-foreground' : 'border-transparent',
                  )}
                  style={{ background: `hsl(${a.hue} ${a.sat}% ${a.light}%)` }}
                />
              ))}
            </div>
          </div>

          <div className='flex items-center justify-between gap-3'>
            <span className='text-muted-foreground'>Kepadatan</span>
            <Segmented value={settings.density} options={DENSITIES} onChange={(v) => settingsActions.set('density', v)} />
          </div>

          <div className='flex items-center justify-between gap-3'>
            <span className='text-muted-foreground'>Ukuran teks</span>
            <Segmented value={settings.fontSize} options={FONT_SIZES} onChange={(v) => settingsActions.set('fontSize', v)} />
          </div>

          <div className='flex items-center justify-between gap-3'>
            <span className='text-muted-foreground'>Awal pekan</span>
            <Segmented
              value={settings.weekStartsOn === 1 ? 'mon' : 'sun'}
              options={[
                { id: 'mon', label: 'Senin' },
                { id: 'sun', label: 'Minggu' },
              ]}
              onChange={(v) => settingsActions.set('weekStartsOn', v === 'mon' ? 1 : 0)}
            />
          </div>

          <div className='flex items-center justify-between gap-3'>
            <span className='text-muted-foreground'>Tampilan bawaan</span>
            <select
              className='h-8 rounded-md border bg-background px-2 text-xs outline-none'
              value={settings.defaultView}
              onChange={(e) => settingsActions.set('defaultView', e.target.value as ViewId)}
              aria-label='Tampilan bawaan'
            >
              {VIEW_OPTIONS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          <label className='flex items-center justify-between gap-3'>
            <span className='text-muted-foreground'>Tampilkan tugas selesai di panel samping</span>
            <input
              type='checkbox'
              className='h-4 w-4 accent-[hsl(var(--primary))]'
              checked={settings.showCompletedInSidebar}
              onChange={(e) => settingsActions.set('showCompletedInSidebar', e.target.checked)}
            />
          </label>

          <div className='flex justify-end pt-1'>
            <Button variant='outline' size='sm' onClick={() => settingsActions.reset()}>
              Kembalikan ke bawaan
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
