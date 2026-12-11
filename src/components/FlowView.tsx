import { useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { Lock, ZoomIn, ZoomOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { actions, getState, isBlocked } from '@/lib/store'
import { STATUSES, statusMeta } from '@/lib/meta'
import { NODE_H, NODE_W, layoutFlow } from '@/lib/flow'
import type { FlowNode } from '@/lib/flow'
import { DueLabel, fieldCls } from '@/components/ui-bits'
import type { Project, Task } from '@/lib/types'

const edgePath = (x1: number, y1: number, x2: number, y2: number) => {
  const dx = Math.max(40, (x2 - x1) / 2)
  return `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`
}

export function FlowView({
  projects,
  scope,
  tasks,
  onOpen,
}: {
  projects: Project[]
  scope: string
  tasks: Task[]
  onOpen: (id: string) => void
}) {
  const [pick, setPick] = useState('')
  const [zoom, setZoom] = useState(1)
  const [drag, setDrag] = useState<{ from: string; x: number; y: number } | null>(null)
  const canvasRef = useRef<HTMLDivElement>(null)

  const projectId = scope === 'all' ? (projects.some((p) => p.id === pick) ? pick : projects[0]?.id) : scope
  const list = useMemo(() => tasks.filter((t) => t.projectId === projectId), [tasks, projectId])
  const layout = useMemo(() => layoutFlow(list), [list])

  const dragFrom = drag?.from
  useEffect(() => {
    if (!dragFrom) return
    const toCanvas = (e: PointerEvent) => {
      const r = canvasRef.current!.getBoundingClientRect()
      return { x: (e.clientX - r.left) / zoom, y: (e.clientY - r.top) / zoom }
    }
    const move = (e: PointerEvent) => setDrag({ from: dragFrom, ...toCanvas(e) })
    const up = (e: PointerEvent) => {
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-node-id]') as HTMLElement | null
      const to = el?.dataset.nodeId
      if (to && to !== dragFrom) {
        const t = getState().tasks.find((x) => x.id === to)
        if (t && !t.deps.includes(dragFrom)) actions.setDeps(to, [...t.deps, dragFrom])
      }
      setDrag(null)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [dragFrom, zoom])

  const startDrag = (e: ReactPointerEvent, n: FlowNode) => {
    e.preventDefault()
    e.stopPropagation()
    setDrag({ from: n.task.id, x: n.x + NODE_W, y: n.y + NODE_H / 2 })
  }

  const source = drag ? layout.nodes.find((n) => n.task.id === drag.from) : undefined

  return (
    <div className='flex h-full min-h-0 flex-col'>
      <div className='flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-2 text-xs text-muted-foreground'>
        {scope === 'all' && (
          <select className={fieldCls} value={projectId ?? ''} onChange={(e) => setPick(e.target.value)} aria-label='Pilih proyek'>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.emoji} {p.name}
              </option>
            ))}
          </select>
        )}
        <div className='flex items-center gap-3'>
          {STATUSES.map((s) => (
            <span key={s.id} className='flex items-center gap-1'>
              <span className='h-2.5 w-2.5 rounded-sm' style={{ background: s.color }} />
              {s.label}
            </span>
          ))}
          <span className='flex items-center gap-1'>
            <span className='h-0.5 w-4 bg-red-500' />
            Jalur kritis
          </span>
        </div>
        <span className='hidden lg:inline'>Tarik titik di sisi kanan kartu ke kartu lain untuk membuat dependensi. Klik panah untuk menghapusnya.</span>
        <div className='ml-auto flex items-center gap-1'>
          <Button size='icon' variant='ghost' className='h-7 w-7' aria-label='Perkecil' onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.1).toFixed(1)))}>
            <ZoomOut className='h-4 w-4' />
          </Button>
          <button className='w-10 text-center tabular-nums hover:text-foreground' onClick={() => setZoom(1)} title='Reset zoom'>
            {Math.round(zoom * 100)}%
          </button>
          <Button size='icon' variant='ghost' className='h-7 w-7' aria-label='Perbesar' onClick={() => setZoom((z) => Math.min(1.5, +(z + 0.1).toFixed(1)))}>
            <ZoomIn className='h-4 w-4' />
          </Button>
        </div>
      </div>

      {list.length === 0 ? (
        <p className='p-8 text-center text-sm text-muted-foreground'>Belum ada tugas di proyek ini. Tambahkan tugas lalu hubungkan dengan dependensi.</p>
      ) : (
        <div className='min-h-0 flex-1 overflow-auto'>
          <div style={{ width: layout.width * zoom, height: layout.height * zoom }}>
            <div
              ref={canvasRef}
              className='relative'
              style={{
                width: layout.width,
                height: layout.height,
                transform: `scale(${zoom})`,
                transformOrigin: 'top left',
                backgroundImage: 'radial-gradient(hsl(var(--border)) 1px, transparent 1px)',
                backgroundSize: '20px 20px',
              }}
            >
              <svg className='pointer-events-none absolute left-0 top-0' width={layout.width} height={layout.height}>
                <defs>
                  <marker id='arr-n' viewBox='0 0 10 10' refX='9' refY='5' markerWidth='7' markerHeight='7' orient='auto'>
                    <path d='M0 0L10 5L0 10z' fill='#9ca3af' />
                  </marker>
                  <marker id='arr-c' viewBox='0 0 10 10' refX='9' refY='5' markerWidth='7' markerHeight='7' orient='auto'>
                    <path d='M0 0L10 5L0 10z' fill='#ef4444' />
                  </marker>
                </defs>
                {layout.edges.map((e) => {
                  const d = edgePath(e.from.x + NODE_W, e.from.y + NODE_H / 2, e.to.x, e.to.y + NODE_H / 2)
                  const pending = e.from.task.status !== 'done'
                  return (
                    <g key={e.key}>
                      <path
                        d={d}
                        fill='none'
                        stroke={e.critical ? '#ef4444' : '#9ca3af'}
                        strokeWidth={e.critical ? 2.5 : 1.5}
                        className={pending ? 'flow-edge' : undefined}
                        opacity={pending ? 1 : 0.5}
                        markerEnd={e.critical ? 'url(#arr-c)' : 'url(#arr-n)'}
                      />
                      <path
                        d={d}
                        fill='none'
                        stroke='transparent'
                        strokeWidth={14}
                        style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
                        onClick={() => actions.updateTask(e.to.task.id, { deps: e.to.task.deps.filter((x) => x !== e.from.task.id) })}
                      >
                        <title>Klik untuk menghapus dependensi</title>
                      </path>
                    </g>
                  )
                })}
                {drag && source && (
                  <path d={edgePath(source.x + NODE_W, source.y + NODE_H / 2, drag.x, drag.y)} fill='none' stroke='#3b82f6' strokeWidth={2} strokeDasharray='4 4' />
                )}
              </svg>

              {layout.nodes.map((n) => {
                const t = n.task
                const m = statusMeta(t.status)
                const done = t.status === 'done'
                return (
                  <div
                    key={t.id}
                    data-node-id={t.id}
                    onClick={() => onOpen(t.id)}
                    className={cn(
                      'group absolute cursor-pointer select-none rounded-md border bg-card px-3 py-2 shadow-sm transition-shadow hover:shadow-md',
                      done && 'opacity-60',
                      layout.critical.has(t.id) && 'ring-2 ring-red-400/70',
                      drag && drag.from !== t.id && 'hover:ring-2 hover:ring-blue-400',
                    )}
                    style={{ left: n.x, top: n.y, width: NODE_W, height: NODE_H, borderLeft: `4px solid ${m.color}` }}
                  >
                    <div className={cn('line-clamp-2 text-[13px] font-medium leading-snug', done && 'line-through')}>
                      {t.icon && <span className='mr-1'>{t.icon}</span>}
                      {t.title}
                    </div>
                    <div className='mt-1 flex items-center gap-2 text-[11px] text-muted-foreground'>
                      <span>{m.label}</span>
                      <DueLabel task={t} />
                      {isBlocked(t, list) && <Lock className='h-3 w-3 text-amber-600' />}
                    </div>
                    <span className='absolute -left-2 top-1/2 h-3 w-3 -translate-y-1/2 rounded-full border bg-background' />
                    <span
                      role='presentation'
                      title='Tarik ke tugas lain untuk membuat dependensi'
                      onPointerDown={(e) => startDrag(e, n)}
                      onClick={(e) => e.stopPropagation()}
                      className='absolute -right-2 top-1/2 h-4 w-4 -translate-y-1/2 cursor-crosshair rounded-full border-2 bg-background opacity-40 transition-opacity group-hover:opacity-100'
                      style={{ touchAction: 'none', borderColor: m.color }}
                    />
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
