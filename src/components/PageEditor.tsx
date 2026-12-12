import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Clock3, Copy, FilePlus2, Heart, Save, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { pageActions, type WorkspacePage } from '@/lib/pages'
import { IconPicker } from '@/components/IconPicker'

interface Props {
  page: WorkspacePage
  onBack: () => void
  onCreateChild: () => void
}

const tools = [
  { label: 'Judul 1', before: '# ', after: '', sample: 'Judul utama' },
  { label: 'Judul 2', before: '## ', after: '', sample: 'Subjudul' },
  { label: 'Tebal', before: '**', after: '**', sample: 'teks tebal' },
  { label: 'Miring', before: '*', after: '*', sample: 'teks miring' },
  { label: 'Daftar', before: '- ', after: '', sample: 'Item daftar' },
  { label: 'Checklist', before: '- [ ] ', after: '', sample: 'Tugas baru' },
  { label: 'Kutipan', before: '> ', after: '', sample: 'Kutipan' },
  { label: 'Kode', before: '`', after: '`', sample: 'kode' },
]

export function PageEditor({ page, onBack, onCreateChild }: Props) {
  const [title, setTitle] = useState(page.title)
  const [content, setContent] = useState(page.content)
  const [icon, setIcon] = useState(page.icon)
  const [savedAt, setSavedAt] = useState(page.updatedAt)
  const area = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      pageActions.update(page.id, { title, content, icon })
      setSavedAt(Date.now())
    }, 450)
    return () => window.clearTimeout(timer)
  }, [page.id, title, content, icon])

  const insert = (tool: (typeof tools)[number]) => {
    const el = area.current
    if (!el) return
    const start = el.selectionStart
    const end = el.selectionEnd
    const selected = content.slice(start, end) || tool.sample
    const next = content.slice(0, start) + tool.before + selected + tool.after + content.slice(end)
    setContent(next)
    requestAnimationFrame(() => {
      el.focus()
      const cursor = start + tool.before.length + selected.length + tool.after.length
      el.setSelectionRange(cursor, cursor)
    })
  }

  const duplicate = () => {
    const copy = pageActions.create(page.parentId)
    pageActions.update(copy.id, { title: `${title || 'Tanpa judul'} (salinan)`, icon, content })
    toast.success('Halaman berhasil diduplikasi')
  }

  return (
    <section className='flex min-h-0 flex-1 flex-col bg-background'>
      <header className='flex h-11 shrink-0 items-center gap-2 border-b px-4'>
        <button type='button' onClick={onBack} title='Kembali ke workspace' className='rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground'><ArrowLeft className='h-4 w-4' /></button>
        <span className='text-sm'>{icon}</span>
        <span className='max-w-48 truncate text-xs text-muted-foreground'>{title || 'Tanpa judul'}</span>
        <span className='ml-auto flex items-center gap-1 text-[11px] text-muted-foreground'><Save className='h-3 w-3' /> Tersimpan otomatis</span>
        <button type='button' onClick={() => pageActions.update(page.id, { favorite: !page.favorite })} title={page.favorite ? 'Hapus dari favorit' : 'Tambahkan ke favorit'} className='rounded-md p-1.5 text-muted-foreground hover:bg-accent'><Heart className={`h-4 w-4 ${page.favorite ? 'fill-rose-500 text-rose-500' : ''}`} /></button>
        <button type='button' onClick={onCreateChild} title='Buat subhalaman' className='rounded-md p-1.5 text-muted-foreground hover:bg-accent'><FilePlus2 className='h-4 w-4' /></button>
        <button type='button' onClick={duplicate} title='Duplikasi halaman' className='rounded-md p-1.5 text-muted-foreground hover:bg-accent'><Copy className='h-4 w-4' /></button>
        <button type='button' onClick={() => { if (window.confirm(`Pindahkan “${title || 'Tanpa judul'}” ke sampah beserta subhalamannya?`)) { pageActions.trash(page.id); onBack(); toast.success('Halaman dipindahkan ke sampah') } }} title='Pindahkan ke sampah' className='rounded-md p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive'><Trash2 className='h-4 w-4' /></button>
      </header>

      <div className='min-h-0 flex-1 overflow-y-auto'>
        <article className='mx-auto w-full max-w-3xl px-6 pb-24 pt-12 md:px-12 md:pt-16'>
          <IconPicker value={icon} allowRemove={false} onChange={(value) => value && setIcon(value)}>
            <button type='button' title='Ubah ikon halaman' className='mb-4 rounded-xl p-2 text-5xl transition-colors hover:bg-accent'>{icon}</button>
          </IconPicker>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder='Tanpa judul' aria-label='Judul halaman' className='mb-5 w-full bg-transparent text-4xl font-bold tracking-tight outline-none placeholder:text-muted-foreground/35 md:text-5xl' />
          <div className='mb-4 flex flex-wrap items-center gap-1 rounded-lg border bg-card/60 p-1'>
            {tools.map((tool) => <button key={tool.label} type='button' onClick={() => insert(tool)} className='rounded-md px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground'>{tool.label}</button>)}
            <span className='ml-auto hidden items-center gap-1 px-2 text-[11px] text-muted-foreground sm:flex'><Clock3 className='h-3 w-3' /> {new Date(savedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span>
          </div>
          <textarea ref={area} value={content} onChange={(e) => setContent(e.target.value)} placeholder='Mulai menulis…\n\nGunakan Markdown untuk heading, daftar, kutipan, dan kode.' aria-label='Konten halaman' spellCheck className='min-h-[55vh] w-full resize-y bg-transparent text-[15px] leading-8 text-foreground outline-none placeholder:text-muted-foreground/45' />
          <div className='mt-8 border-t pt-4 text-xs text-muted-foreground'>Dibuat {new Date(page.createdAt).toLocaleDateString('id-ID', { dateStyle: 'long' })} · {content.trim() ? content.trim().split(/\s+/).length : 0} kata</div>
        </article>
      </div>
    </section>
  )
}
