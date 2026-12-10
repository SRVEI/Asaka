import type { Task } from './types'

export const NODE_W = 220
export const NODE_H = 68
const GAP_X = 96
const GAP_Y = 24
const PAD = 40

export interface FlowNode {
  task: Task
  x: number
  y: number
  level: number
}

export interface FlowEdge {
  key: string
  from: FlowNode
  to: FlowNode
  critical: boolean
}

export interface FlowLayout {
  nodes: FlowNode[]
  edges: FlowEdge[]
  width: number
  height: number
  critical: Set<string>
}

/**
 * Tata letak DAG berlapis: kolom = kedalaman dependensi terpanjang,
 * baris dirapikan berdasarkan rata-rata posisi dependensinya.
 * Jalur kritis = rantai terpanjang dari tugas yang belum selesai.
 */
export function layoutFlow(tasks: Task[]): FlowLayout {
  const byId = new Map(tasks.map((t) => [t.id, t]))
  const depsOf = (t: Task) => t.deps.filter((d) => byId.has(d))

  const level = new Map<string, number>()
  const visit = (id: string, trail: Set<string>): number => {
    const known = level.get(id)
    if (known !== undefined) return known
    if (trail.has(id)) return 0
    trail.add(id)
    const ds = depsOf(byId.get(id)!)
    const l = ds.length ? 1 + Math.max(...ds.map((d) => visit(d, trail))) : 0
    trail.delete(id)
    level.set(id, l)
    return l
  }
  tasks.forEach((t) => visit(t.id, new Set()))

  const cols: Task[][] = []
  tasks.forEach((t) => {
    const l = level.get(t.id)!
    ;(cols[l] ||= []).push(t)
  })

  const step = NODE_H + GAP_Y
  const rawY = new Map<string, number>()
  cols.forEach((col) => {
    const want = col.map((t, idx) => {
      const ds = depsOf(t).filter((d) => rawY.has(d))
      const y = ds.length ? ds.reduce((s, d) => s + rawY.get(d)!, 0) / ds.length : idx * step
      return { t, y }
    })
    want.sort((a, b) => a.y - b.y)
    let prev = -Infinity
    want.forEach(({ t, y }) => {
      const yy = Math.max(y, prev + step)
      rawY.set(t.id, yy)
      prev = yy
    })
  })

  const nodeMap = new Map<string, FlowNode>()
  let maxY = 0
  let maxLevel = 0
  tasks.forEach((t) => {
    const l = level.get(t.id)!
    const y = rawY.get(t.id)!
    maxY = Math.max(maxY, y)
    maxLevel = Math.max(maxLevel, l)
    nodeMap.set(t.id, { task: t, level: l, x: PAD + l * (NODE_W + GAP_X), y: PAD + y })
  })

  // jalur kritis di antara tugas yang belum selesai
  const open = tasks
    .filter((t) => t.status !== 'done')
    .sort((a, b) => level.get(a.id)! - level.get(b.id)!)
  const openIds = new Set(open.map((t) => t.id))
  const len = new Map<string, number>()
  const back = new Map<string, string | undefined>()
  open.forEach((t) => {
    let best = 0
    let bp: string | undefined
    for (const d of depsOf(t)) {
      if (openIds.has(d) && (len.get(d) ?? 0) > best) {
        best = len.get(d)!
        bp = d
      }
    }
    len.set(t.id, best + 1)
    back.set(t.id, bp)
  })

  const critical = new Set<string>()
  const criticalEdges = new Set<string>()
  let end: string | undefined
  let endLen = 0
  len.forEach((v, k) => {
    if (v > endLen) {
      endLen = v
      end = k
    }
  })
  if (endLen > 1) {
    let cur = end
    while (cur) {
      critical.add(cur)
      const p = back.get(cur)
      if (p) criticalEdges.add(`${p}>${cur}`)
      cur = p
    }
  }

  const edges: FlowEdge[] = []
  tasks.forEach((t) => {
    depsOf(t).forEach((d) => {
      const key = `${d}>${t.id}`
      edges.push({ key, from: nodeMap.get(d)!, to: nodeMap.get(t.id)!, critical: criticalEdges.has(key) })
    })
  })

  return {
    nodes: [...nodeMap.values()],
    edges,
    width: PAD * 2 + (maxLevel + 1) * NODE_W + maxLevel * GAP_X,
    height: PAD * 2 + maxY + NODE_H,
    critical,
  }
}
